"""
Генерация еженедельного брифинга для директора по HSE.
Claude формирует профессиональный отчёт на русском языке на основе актуальных данных.
"""
from __future__ import annotations

from datetime import datetime, timedelta

import pandas as pd
from fastapi import APIRouter, HTTPException, Query

from ml.alerts import get_alerts
from ml.risk_scorer import org_ratings
import config_store
import data_loader
import ai_guard
import ai_journal
from ai_text import MODEL_SMART, STYLE_RULES, fmt_counts, lang_rule, level_word, norm_lang
from insights import signal_sentence
from anthropic_client import get_client

router = APIRouter(prefix="/api/briefing", tags=["briefing"])


def _build_briefing_context() -> dict:
    inc = data_loader.load_incidents(with_simulated=False)
    korgau = data_loader.load_korgau()

    ref_date = inc["date"].max()
    week_ago = ref_date - timedelta(days=7)
    prev_week_start = week_ago - timedelta(days=7)

    # Инциденты за последнюю неделю
    this_week = inc[inc["date"] >= week_ago]
    prev_week = inc[(inc["date"] >= prev_week_start) & (inc["date"] < week_ago)]
    delta = len(this_week) - len(prev_week)

    # Нарушения за неделю
    viol_week = korgau[
        (korgau["date"] >= week_ago) & (korgau["obs_type"] == "Нарушение")
    ]
    viol_prev = korgau[
        (korgau["date"] >= prev_week_start) &
        (korgau["date"] < week_ago) &
        (korgau["obs_type"] == "Нарушение")
    ]
    viol_delta = len(viol_week) - len(viol_prev)

    # Топ типов инцидентов этой недели
    inc_types = this_week["type"].value_counts().head(3).to_dict() if len(this_week) > 0 else {}

    # Топ категорий нарушений
    viol_cats = viol_week["category"].value_counts().head(3).to_dict() if len(viol_week) > 0 else {}

    # CRITICAL и HIGH алерты
    alerts = get_alerts()
    critical = [a for a in alerts if a["level"] == "CRITICAL"]
    high = [a for a in alerts if a["level"] == "HIGH"]

    # Топ-3 организации по риску
    ratings = org_ratings()[:3]
    top_orgs = [{"org": r["org_name"], "risk": r["risk_index"], "level": level_word(r["level"])} for r in ratings]

    return {
        "report_date": ref_date.strftime("%d.%m.%Y"),
        "period": f"{week_ago.strftime('%d.%m')}–{ref_date.strftime('%d.%m.%Y')}",
        "incidents_this_week": len(this_week),
        "incidents_prev_week": len(prev_week),
        "incidents_delta": delta,
        "incident_types": inc_types,
        "violations_this_week": len(viol_week),
        "violations_prev_week": len(viol_prev),
        "violations_delta": viol_delta,
        "violation_categories": viol_cats,
        "critical_alerts": [{"org": a["org_name"], "msg": signal_sentence(a)} for a in critical],
        "high_alerts": [{"org": a["org_name"], "msg": signal_sentence(a)} for a in high[:5]],
        "top_risk_orgs": top_orgs,
    }


def _generate_with_claude(ctx: dict, lang: str = "ru") -> str:
    delta_str = f"+{ctx['incidents_delta']}" if ctx['incidents_delta'] > 0 else str(ctx['incidents_delta'])
    viol_delta_str = f"+{ctx['violations_delta']}" if ctx['violations_delta'] > 0 else str(ctx['violations_delta'])

    guard = ai_guard.GuardLog()
    data = f"""Данные за период {ctx['period']}:

ПРОИСШЕСТВИЯ:
- Зафиксировано за неделю: {ctx['incidents_this_week']} (прошлая неделя: {ctx['incidents_prev_week']}, изменение: {delta_str})
- Типы: {fmt_counts(ctx['incident_types'], lang, is_type=True) if ctx['incident_types'] else 'за период нет'}

ЗАМЕЧАНИЯ НА ПРОВЕРКАХ НА ОБЪЕКТАХ:
- Зафиксировано за неделю: {ctx['violations_this_week']} (прошлая неделя: {ctx['violations_prev_week']}, изменение: {viol_delta_str})
- Категории: {fmt_counts(ctx['violation_categories']) if ctx['violation_categories'] else 'за период нет'}

ЧТО ТРЕБУЕТ ВНИМАНИЯ СЕГОДНЯ (организация — суть):
{chr(10).join(f"- {a['org']} — {a['msg']}" for a in ctx['critical_alerts'] + ctx['high_alerts']) or '- нет'}

ТРИ САМЫЕ ОПАСНЫЕ ОРГАНИЗАЦИИ (уровень опасности):
{chr(10).join(f"  {i+1}. {o['org']} — «{o['level']}»" for i, o in enumerate(ctx['top_risk_orgs']))}"""

    prompt = f"""Ты — ИИ-аналитик системы охраны труда предприятия «{guard.clean(config_store.company_name(), "profile")}».
Составь краткий еженедельный брифинг для директора по охране труда и промышленной безопасности. {lang_rule(lang)}

{ai_guard.DATA_RULE}

{ai_guard.wrap_data(data, "briefing", guard)}

Требования к брифингу:
1. Без обращения и приветствия — сразу к сути.
2. Абзац 1: итог недели (2-3 предложения с конкретными цифрами).
3. Абзац 2: главные риски — конкретные организации и что происходит.
4. Затем 2-3 действия на следующую неделю списком (Markdown «- »), у каждого — организация и срок.
5. Без подписи, без заголовков.

{STYLE_RULES}

Тон: деловой, конкретный, без воды. Максимум 180 слов."""

    with ai_journal.track("briefing", model=MODEL_SMART, lang=norm_lang(lang)) as rec:
        rec.set(model_reason="брифинг — всегда умная модель")
        try:
            message = get_client().messages.create(
                model=MODEL_SMART,
                max_tokens=2048,
                messages=[{"role": "user", "content": prompt}],
            )
        except Exception as e:
            raise HTTPException(status_code=502, detail=f"ИИ временно недоступен: {e}")
        finally:
            rec.set_injection(guard.as_dict())
        rec.add_usage(message)
    return message.content[0].text.strip()


@router.post("/generate")
def generate_briefing(lang: str = Query("ru")):
    ctx = _build_briefing_context()
    text = _generate_with_claude(ctx, lang)
    return {
        "briefing": text,
        "period": ctx["period"],
        "stats": {
            "incidents": ctx["incidents_this_week"],
            "violations": ctx["violations_this_week"],
            "critical_alerts": len(ctx["critical_alerts"]),
        },
    }

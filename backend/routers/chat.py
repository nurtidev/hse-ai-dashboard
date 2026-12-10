"""
AI-чат аналитик HSE — отвечает на вопросы по данным инцидентов и нарушений.
Контекст данных строится динамически и передаётся Claude при каждом запросе.
"""
from __future__ import annotations

import pandas as pd
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from ml.alerts import get_alerts
from ml.risk_scorer import org_ratings, top_risk_zones
import config_store
import data_loader
from ai_text import MODEL_SMART, STYLE_RULES, fmt_counts, lang_rule
from anthropic_client import get_client

router = APIRouter(prefix="/api/chat", tags=["chat"])

SYSTEM_PROMPT = """Ты — ИИ-аналитик по охране труда и промышленной безопасности системы HSE предприятия «{company}» (отрасль: {industry}, Казахстан).

Тебе предоставлены актуальные данные из HSE-системы: статистика происшествий, результаты поведенческих аудитов (карты наблюдений), рейтинги организаций и зоны риска.

Правила:
- Отвечай строго на основе предоставленных данных. Если данных недостаточно — скажи об этом.
- Давай конкретные, практичные ответы с цифрами из данных.
- Если вопрос о причинах или рекомендациях — опирайся на паттерны в данных.
- Язык: {lang_rule} Если вопрос задан на другом языке (русском или казахском), отвечай на языке вопроса.
- Будь лаконичен: 3-5 предложений, если не просят подробнее. Можно Markdown: **жирный** для названий и цифр, короткие списки. Без заголовков и таблиц.
- Без приветствий и вступлений — сразу к сути.

{style_rules}

{data_context}"""


def _build_data_context(lang: str = "ru") -> str:
    inc = data_loader.load_incidents(with_simulated=False)
    korgau = data_loader.load_korgau()

    total_inc = len(inc)
    date_min = inc["date"].min().strftime("%d.%m.%Y")
    date_max = inc["date"].max().strftime("%d.%m.%Y")

    by_type = inc["type"].value_counts().to_dict()
    by_org = inc["org_name"].value_counts().to_dict()
    by_location = inc["location"].value_counts().head(7).to_dict()
    by_cause = inc["cause"].value_counts().head(5).to_dict()

    inc["month"] = inc["date"].dt.to_period("M")
    monthly = inc.groupby("month").size().tail(12).to_dict()
    last_day = inc["date"].max()
    partial = last_day.to_period("M") if last_day.day < last_day.days_in_month else None
    monthly_str = ", ".join(
        f"{k.strftime('%m.%Y')} — {v}" + (" (месяц не завершён)" if k == partial else "")
        for k, v in monthly.items()
    )

    violations = korgau[korgau["obs_type"] == "Нарушение"]
    good = korgau[korgau["obs_type"] == "Хорошая практика"]
    overdue = violations[violations["resolved"] == "Просрочено"]

    ratings_str = "\n".join(
        f"  - {r['org_name']}: индекс риска {r['risk_index']} из 100, уровень {r['risk_level'].lower()}; "
        f"за 12 мес. происшествий {r['total_incidents']}, нарушений {r['total_violations']}, "
        f"просрочено устранений {r['overdue_count']}, нарушения за 3 мес. "
        f"{'+' if r['violations_trend_pct'] > 0 else ''}{r['violations_trend_pct']}% к предыдущим 3 мес."
        for r in org_ratings()
    )
    zones_str = "\n".join(
        f"  - {z['org_name']} / {z['location']}: {z['incident_count']} происшествий за год"
        for z in top_risk_zones(5)
    )
    alerts_str = "\n".join(
        f"  - {a['label'].lower()}: {a['org_name']} — {a['message']}. Рекомендация: {a['recommended_action']}"
        for a in get_alerts()
    ) or "  нет"

    try:
        from routers.korgau import leading_indicator
        li = leading_indicator(6)
        if li.get("available"):
            ep = li.get("episode") or {}
            lead_str = (f"рост нарушений на аудитах опережает рост происшествий на {li['lag_months']} мес. "
                        f"(корреляция {li['correlation']}, связь {li['strength']}, проанализировано {li['months_analyzed']} мес.)")
            if ep:
                lead_str += (f". Пример: в {ep['violations_period']} нарушения выросли на {ep['violations_growth_pct']}%, "
                             f"в {ep['incidents_period']} происшествий стало больше на {ep['incidents_delta']}")
        else:
            lead_str = "недостаточно данных"
    except Exception:
        lead_str = "недостаточно данных"

    return f"""=== ДАННЫЕ HSE-СИСТЕМЫ ===

ПЕРИОД ДАННЫХ: {date_min} — {date_max}

ПРОИСШЕСТВИЯ (всего {total_inc}):
По типам: {fmt_counts(by_type, lang, is_type=True)}
По организациям: {fmt_counts(by_org)}
По местам: {fmt_counts(by_location)}
Главные причины: {fmt_counts(by_cause)}
По месяцам (последние 12): {monthly_str}

ПОВЕДЕНЧЕСКИЕ АУДИТЫ (КАРТЫ НАБЛЮДЕНИЙ):
Всего наблюдений: {len(korgau)} (нарушений: {len(violations)}, хороших практик: {len(good)})
Нарушения по категориям: {fmt_counts(violations["category"].value_counts().to_dict())}
Нарушения по организациям: {fmt_counts(violations["org_name"].value_counts().to_dict())}
Просрочено устранений: {len(overdue)}

ОПЕРЕЖАЮЩИЙ ИНДИКАТОР: {lead_str}

ИНДЕКС РИСКА ОРГАНИЗАЦИЙ (0–100, выше = хуже; 50 — уровень медианной организации; считается за 12 мес. по тяжести происшествий, нарушениям, просрочкам и росту нарушений):
{ratings_str}

АКТИВНЫЕ СИГНАЛЫ (приоритет — организация — суть):
{alerts_str}

МЕСТА С НАИБОЛЬШЕЙ ТЯЖЕСТЬЮ ПРОИСШЕСТВИЙ (организация / место):
{zones_str}
"""


class ChatMessage(BaseModel):
    role: str  # "user" или "assistant"
    content: str


class ChatRequest(BaseModel):
    message: str
    history: list[ChatMessage] = []
    lang: str = "ru"


@router.post("/")
def chat(req: ChatRequest):
    data_context = _build_data_context(req.lang)
    profile = config_store.get_profile()
    system = SYSTEM_PROMPT.format(
        data_context=data_context, company=profile["company_name"], industry=profile["industry"],
        lang_rule=lang_rule(req.lang), style_rules=STYLE_RULES,
    )

    messages = [{"role": m.role, "content": m.content} for m in req.history]
    messages.append({"role": "user", "content": req.message})

    try:
        response = get_client().messages.create(
            model=MODEL_SMART,
            max_tokens=1024,
            system=system,
            messages=messages,
        )
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"ИИ временно недоступен: {e}")

    return {"reply": response.content[0].text}

"""
AI-чат аналитик HSE — отвечает на вопросы по данным происшествий и замечаний на проверках.
Контекст данных строится динамически и передаётся модели при каждом запросе.

context — какую страницу пользователь сейчас смотрит (организация, происшествие, меры):
бэкенд добавляет в промпт блок «ПОЛЬЗОВАТЕЛЬ СЕЙЧАС СМОТРИТ» с данными этой страницы.
Если в ответе есть конкретное действие, модель дописывает строку `MEASURE: {json}` —
бэкенд вырезает её из текста и отдаёт как suggested_measure.
"""
from __future__ import annotations

import json
import logging
import re
from typing import List, Optional

import pandas as pd
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from ml.alerts import get_alerts
from ml.risk_scorer import org_ratings, top_risk_zones
import config_store
import data_loader
import measures_store
from ai_text import (MODEL_SMART, OWNER_ROLES, STYLE_RULES, fmt_counts, lang_rule, level_word, norm_lang,
                     type_label, urgency_word)
from anthropic_client import get_client
from insights import match_org, plain_action, rating_line, signal_sentence, urgency

log = logging.getLogger(__name__)

router = APIRouter(prefix="/api/chat", tags=["chat"])

SYSTEM_PROMPT = """Ты — ИИ-аналитик по охране труда и промышленной безопасности системы HSE предприятия «{company}» (отрасль: {industry}, Казахстан).

Тебе предоставлены актуальные данные из HSE-системы: статистика происшествий, замечания на проверках на объектах, уровни опасности организаций, места с самыми тяжёлыми происшествиями и меры, которые уже назначены.

Правила:
- Отвечай строго на основе предоставленных данных. Если данных недостаточно — скажи об этом.
- Давай конкретные, практичные ответы с цифрами из данных.
- Если вопрос о причинах или о том, что делать, — опирайся на закономерности в данных.
- Если вопрос без уточнения («почему так», «что делать»), отвечай про то, что пользователь сейчас смотрит.
- Язык: {lang_rule} Если вопрос задан на другом языке (русском или казахском), отвечай на языке вопроса.
- Будь лаконичен: 3-5 предложений, если не просят подробнее. Можно Markdown: **жирный** для названий и цифр, короткие списки. Без заголовков и таблиц.
- Без приветствий и вступлений — сразу к сути.

{style_rules}

{measure_rule}

{data_context}{page_context}"""

MEASURE_RULE = """Предложение меры: если в ответе ты советуешь одно конкретное действие, которое можно поручить человеку (проверка, инструктаж, обучение, ремонт, разбор), добавь в самом конце ответа отдельную строку ровно в таком виде, без Markdown вокруг:
MEASURE: {{"title": "<действие, до 120 знаков, на языке ответа>", "org_name": "<организация точно как в данных или null>", "owner": "<одна из должностей: {owners}>", "due_days": <срок в днях от сегодня, от 1 до 30>}}
Если конкретного действия нет или такая мера уже назначена (см. меры в данных) — эту строку не добавляй. В тексте ответа эту строку не упоминай."""

PAGE_NAMES = {
    "summary": "Сводка (главная страница)",
    "orgs": "Список организаций по уровню опасности",
    "org": "Страница организации",
    "incidents": "Лента происшествий",
    "incident": "Разбор происшествия",
    "measures": "Меры (что назначено и что сделано)",
    "reports": "Отчёты для руководства",
}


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

    ratings_str = "\n".join(f"  - {rating_line(r)}" for r in org_ratings())
    zones_str = "\n".join(
        f"  - {z['org_name']} / {z['location']}: {z['incident_count']} происшествий за год"
        for z in top_risk_zones(5)
    )
    alerts_str = "\n".join(
        f"  - {urgency_word(urgency(a))}: {a['org_name']} — {signal_sentence(a)}. Что сделать: {plain_action(a)}"
        for a in get_alerts()
    ) or "  нет"

    try:
        from routers.korgau import leading_indicator
        li = leading_indicator(6)
        if li.get("available"):
            ep = li.get("episode") or {}
            lead_str = (f"рост замечаний на проверках опережает рост происшествий на {li['lag_months']} мес. "
                        f"(связь {li['strength']}, проанализировано {li['months_analyzed']} мес.)")
            if ep:
                lead_str += (f". Пример: в {ep['violations_period']} замечаний стало больше на {ep['violations_growth_pct']} %, "
                             f"в {ep['incidents_period']} происшествий стало больше на {ep['incidents_delta']}")
        else:
            lead_str = "недостаточно данных"
    except Exception:
        lead_str = "недостаточно данных"

    m_sum = measures_store.summarize(measures_store.all_measures())

    return f"""=== ДАННЫЕ HSE-СИСТЕМЫ ===

ПЕРИОД ДАННЫХ: {date_min} — {date_max}

ПРОИСШЕСТВИЯ (всего {total_inc}):
По видам: {fmt_counts(by_type, lang, is_type=True)}
По организациям: {fmt_counts(by_org)}
По местам: {fmt_counts(by_location)}
Главные причины: {fmt_counts(by_cause)}
По месяцам (последние 12): {monthly_str}

ПРОВЕРКИ НА ОБЪЕКТАХ:
Всего наблюдений: {len(korgau)} (замечаний: {len(violations)}, хороших практик: {len(good)})
Замечания по категориям: {fmt_counts(violations["category"].value_counts().to_dict())}
Замечания по организациям: {fmt_counts(violations["org_name"].value_counts().to_dict())}
Не исправлено в срок: {len(overdue)}

РАННИЙ СИГНАЛ: {lead_str}

УРОВЕНЬ ОПАСНОСТИ ОРГАНИЗАЦИЙ (за 12 мес., от опасных к спокойным; сравнение — с типичной организацией предприятия):
{ratings_str}

ЧТО ТРЕБУЕТ ВНИМАНИЯ (срочность — организация — суть):
{alerts_str}

МЕСТА С НАИБОЛЬШЕЙ ТЯЖЕСТЬЮ ПРОИСШЕСТВИЙ (организация / место):
{zones_str}

МЕРЫ: открыто {m_sum['open']}, из них не выполнено в срок {m_sum['overdue']}; выполнено за 30 дней {m_sum['done_30d']}
"""


# ─── Контекст страницы ────────────────────────────────────────────────────────

_STATUS_WORDS = {"new": "новая", "in_progress": "в работе", "done": "выполнена"}


def _measure_line(m: dict) -> str:
    s = f"«{m['title']}» — {m['owner']}, срок {pd.Timestamp(m['due']):%d.%m.%Y}, {_STATUS_WORDS.get(m['status'], m['status'])}"
    if m.get("overdue"):
        s += ", не выполнена в срок"
    if m.get("result"):
        s += f"; результат: {m['result']}"
    return s


def _org_block(org_id: str) -> tuple[str, Optional[dict]]:
    ratings = org_ratings()
    rating = next((r for r in ratings if r["org_id"] == org_id), None)
    if rating is None:
        return "организация не найдена в данных", None
    inc = data_loader.load_incidents()
    aud = data_loader.load_korgau()
    end = data_loader.data_end(inc, aud)
    o_inc = inc[(inc["org_id"] == org_id) & (inc["date"] > end - pd.Timedelta(days=90))].sort_values("date", ascending=False)
    o_viol = aud[(aud["org_id"] == org_id) & (aud["obs_type"] == "Нарушение")
                 & (aud["date"] > end - pd.DateOffset(months=12))]
    signals = [a for a in get_alerts() if a["org_id"] == org_id]
    measures = [m for m in measures_store.all_measures() if m.get("org_id") == org_id]

    lines = [
        f"Организация «{rating['org_name']}», место в рейтинге опасности: {ratings.index(rating) + 1} из {len(ratings)}.",
        rating_line(rating),
        "Частые замечания за 12 мес.: " + (fmt_counts(o_viol["category"].value_counts().head(5).to_dict()) if len(o_viol) else "нет"),
        "Что требует внимания: " + ("; ".join(f"{urgency_word(urgency(a))} — {signal_sentence(a)}" for a in signals) or "ничего"),
        f"Происшествия за 90 дней: {len(o_inc)}" + (": " + "; ".join(
            f"{r['date']:%d.%m.%Y} {type_label(r['type'])}, {r['location']}" for _, r in o_inc.head(5).iterrows())
            if len(o_inc) else ""),
        "Меры этой организации: " + ("; ".join(_measure_line(m) for m in measures) or "пока нет"),
    ]
    return "\n".join(lines), {"org_id": rating["org_id"], "org_name": rating["org_name"]}


def _incident_block(incident_id: str) -> tuple[str, Optional[dict]]:
    from routers.incidents import investigate_incident
    try:
        d = investigate_incident(incident_id, lang="ru", ai=False)
    except HTTPException:
        return "происшествие не найдено в данных", None
    i, st = d["incident"], d["stats"]
    org = next((r for r in org_ratings() if r["org_name"] == i["org_name"]), None)
    lines = [
        f"Происшествие {pd.Timestamp(i['date']):%d.%m.%Y}: {type_label(i['type'])}, организация «{i['org_name']}», место «{i['location']}».",
        f"Описание: {i['description']}",
        f"Причина: {i['cause']}",
        f"За 90 дней до него замечаний на проверках в этой организации: {st['violations_90d']}, из них не исправлено: {st['unresolved']}.",
        "Повторялись: " + (fmt_counts(st["repeat_categories"]) if st["repeat_categories"] else "нет"),
    ]
    if org:
        lines.append(f"Уровень опасности организации сейчас: «{level_word(org['level'])}».")
    measures = [m for m in measures_store.all_measures()
                if (m.get("source") or {}).get("kind") == "incident" and m["source"].get("ref") == incident_id]
    lines.append("Меры по этому происшествию: " + ("; ".join(_measure_line(m) for m in measures) or "пока нет"))
    found = {"org_id": org["org_id"], "org_name": org["org_name"]} if org else None
    return "\n".join(lines), found


def _measures_block() -> str:
    items = measures_store.all_measures()
    s = measures_store.summarize(items)
    open_items = [m for m in items if m["status"] != "done"][:10]
    return (f"Мер открыто {s['open']} (новых {s['new']}, в работе {s['in_progress']}), не выполнено в срок {s['overdue']}, "
            f"выполнено за 30 дней {s['done_30d']}.\nОткрытые меры:\n"
            + ("\n".join(f"  - {m['org_name'] or 'без организации'}: {_measure_line(m)}" for m in open_items) or "  нет"))


def _page_context(ctx: Optional["ChatContext"]) -> tuple[str, Optional[dict]]:
    """Блок «ПОЛЬЗОВАТЕЛЬ СЕЙЧАС СМОТРИТ» и организация по умолчанию для предложенной меры."""
    if ctx is None or not ctx.page:
        return "", None
    head = f"\n\nПОЛЬЗОВАТЕЛЬ СЕЙЧАС СМОТРИТ: {PAGE_NAMES.get(ctx.page, ctx.page)}"
    body, org = "", None
    try:
        if ctx.incident_id and ctx.page in ("incident", "incidents"):
            body, org = _incident_block(ctx.incident_id)
        elif ctx.org_id:
            body, org = _org_block(ctx.org_id)
        elif ctx.page == "measures":
            body = _measures_block()
    except Exception as e:  # контекст страницы — подсказка, ответ без него всё равно возможен
        log.warning("chat page context failed: page=%s err=%s", ctx.page, e)
    return head + ("\n" + body if body else ""), org


# ─── Предложенная мера ────────────────────────────────────────────────────────

_MEASURE_LINE = re.compile(r"^[ \t>*_`]*MEASURE\s*:\s*(.*?)[ \t`]*$", re.MULTILINE)
_EMPTY_FENCE = re.compile(r"```[a-zA-Z]*\s*```")
_FENCE_ONLY = re.compile(r"\n?^[ \t]*```[a-z]*[ \t]*$", re.MULTILINE)


def split_measure(text: str, default_org: Optional[dict], orgs: list[dict], lang: str = "ru") -> tuple[str, Optional[dict]]:
    """Вырезает строки `MEASURE: {...}` из ответа. Возвращает (текст, мера|None).
    Ошибка разбора не ломает ответ: строка всё равно вырезается, мера — None."""
    matches = list(_MEASURE_LINE.finditer(text))
    if not matches:
        return text, None
    raw = matches[-1].group(1).strip()
    reply = _EMPTY_FENCE.sub("", _MEASURE_LINE.sub("", text))  # обёртка ```json вокруг строки
    if reply.count("```") % 2:  # от обёртки ```json вокруг строки осталась одна непарная ограда
        reply = _FENCE_ONLY.sub("", reply)
    reply = reply.strip()
    try:
        data = json.loads(raw)
    except json.JSONDecodeError:
        log.info("chat suggested_measure unparsable: %r", raw[:200])
        return reply, None
    if not isinstance(data, dict):
        return reply, None
    title = str(data.get("title") or "").strip()
    if len(title) < 3:
        return reply, None
    owner = str(data.get("owner") or "").strip() or OWNER_ROLES[norm_lang(lang)][1]
    try:
        due_days = int(data.get("due_days"))
    except (TypeError, ValueError):
        due_days = 7
    due_days = min(max(due_days, 1), 90)

    org = default_org
    name = data.get("org_name")
    if isinstance(name, str) and name.strip() and name.strip().lower() not in ("null", "none"):
        exact = next((o for o in orgs if o["org_name"].lower() == name.strip().lower()), None)
        org = exact or match_org([name], orgs) or default_org
    return reply, {
        "title": title[:300],
        "org_id": org["org_id"] if org else None,
        "org_name": org["org_name"] if org else None,
        "owner": owner[:120],
        "due_days": due_days,
    }


# ─── API ──────────────────────────────────────────────────────────────────────

class ChatMessage(BaseModel):
    role: str  # "user" или "assistant"
    content: str


class ChatContext(BaseModel):
    page: Optional[str] = Field(None, description="summary|orgs|org|incidents|incident|measures|reports")
    org_id: Optional[str] = None
    incident_id: Optional[str] = None


class ChatRequest(BaseModel):
    message: str
    history: List[ChatMessage] = []
    lang: str = "ru"
    context: Optional[ChatContext] = None


@router.post("/")
def chat(req: ChatRequest):
    lang = norm_lang(req.lang)
    data_context = _build_data_context(lang)
    page_context, default_org = _page_context(req.context)
    profile = config_store.get_profile()
    system = SYSTEM_PROMPT.format(
        data_context=data_context, page_context=page_context,
        company=profile["company_name"], industry=profile["industry"],
        lang_rule=lang_rule(lang), style_rules=STYLE_RULES,
        measure_rule=MEASURE_RULE.format(owners=", ".join(OWNER_ROLES[lang])),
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

    orgs = [{"org_id": k, "org_name": v} for k, v in data_loader.org_names().items()]
    reply, measure = split_measure(response.content[0].text, default_org, orgs, lang)
    return {"reply": reply, "suggested_measure": measure}

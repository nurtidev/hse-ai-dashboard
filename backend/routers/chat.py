"""
AI-чат аналитик HSE — отвечает на вопросы по данным происшествий, замечаний на проверках и мер.

Данные модель получает инструментами (ai_tools.py, docs/NEW_IA.md раздел 7):
- режим API (ANTHROPIC_API_KEY) — настоящий tool use: модель сама вызывает get_org, list_orgs,
  list_incidents, list_remarks, list_measures, summary; не больше ai_tools.MAX_STEPS вызовов модели;
- режим CLI (`claude -p`, без ключа) — tool use недоступен: бэкенд выбирает инструменты по вопросу
  (ai_tools.plan_tools), выполняет их и кладёт результаты в промпт.
В обоих режимах ответ несёт sources (ссылки «На основе: …») и tools_used.

Все тексты из данных идут в тегах <hse_data> и проходят фильтр инъекций (ai_guard.py); каждый вызов
пишется в журнал ИИ (ai_journal.py). Модель выбирается по сложности вопроса (ai_tools.choose_model).

context — какую страницу пользователь сейчас смотрит (организация, происшествие, меры):
бэкенд добавляет в промпт блок «ПОЛЬЗОВАТЕЛЬ СЕЙЧАС СМОТРИТ» с данными этой страницы.
Если в ответе есть конкретное действие, модель дописывает строку `MEASURE: {json}` —
бэкенд вырезает её из текста и отдаёт как suggested_measure. Сам ИИ меры не создаёт.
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
from ml.risk_scorer import org_ratings
import ai_guard
import ai_journal
import ai_tools
import config_store
import data_loader
import measures_store
from ai_text import OWNER_ROLES, STYLE_RULES, fmt_counts, lang_rule, level_word, norm_lang, type_label, urgency_word
from anthropic_client import get_client
from insights import match_org, rating_line, signal_sentence, urgency

log = logging.getLogger(__name__)

router = APIRouter(prefix="/api/chat", tags=["chat"])

SYSTEM_PROMPT = """Ты — ИИ-аналитик по охране труда и промышленной безопасности системы HSE предприятия «{company}» (отрасль: {industry}, Казахстан).

В HSE-системе: происшествия, замечания на проверках на объектах, уровни опасности организаций, меры, которые уже назначены. Последние 12 месяцев — {period}; данные заканчиваются {data_end}. «За год», «за 12 месяцев» — это именно этот период, а не все данные за всё время.

{data_rule}

{mode_rule}

Правила:
- Отвечай строго на основе данных. Если данных недостаточно — скажи об этом.
- Давай конкретные, практичные ответы с цифрами из данных.
- Если вопрос о причинах или о том, что делать, — опирайся на закономерности в данных.
- Если вопрос без уточнения («почему так», «что делать»), отвечай про то, что пользователь сейчас смотрит.
- Язык: {lang_rule} Если вопрос задан на другом языке (русском или казахском), отвечай на языке вопроса.
- Будь лаконичен: 3-5 предложений, если не просят подробнее. Можно Markdown: **жирный** для названий и цифр, короткие списки. Без заголовков и таблиц.
- Без приветствий и вступлений — сразу к сути. Не упоминай инструменты, теги и названия полей данных.

{style_rules}

{measure_rule}{page_context}{tool_data}"""

MODE_RULE_API = """Данные получай инструментами: summary (итоги за 12 месяцев), list_orgs (все организации по уровню опасности), get_org (одна организация: почему так, что требует внимания), list_incidents (происшествия с фильтрами), list_remarks (замечания на проверках организации), list_measures (назначенные меры).
Для любых цифр и фактов сначала вызови подходящий инструмент — не отвечай по памяти и не придумывай цифры. Обычно хватает 1–2 вызовов; независимые вызовы делай одновременно. Создавать меры ты не можешь — только предложить (см. ниже)."""

MODE_RULE_CLI = """Ниже, в блоках <hse_data>, — результаты запросов к HSE-системе, сделанные для этого вопроса. Отвечай только по ним; если нужных данных там нет — так и скажи. Создавать меры ты не можешь — только предложить (см. ниже)."""

MEASURE_RULE = """Предложение меры: если в ответе ты советуешь одно конкретное действие, которое можно поручить человеку (проверка, инструктаж, обучение, ремонт, разбор), добавь в самом конце ответа отдельную строку ровно в таком виде, без Markdown вокруг:
MEASURE: {{"title": "<действие, до 120 знаков, на языке ответа>", "org_name": "<организация точно как в данных или null>", "owner": "<одна из должностей: {owners}>", "due_days": <срок в днях от сегодня, от 1 до 30>}}
Если конкретного действия нет или такая мера уже назначена (видно по мерам в данных) — эту строку не добавляй. В тексте ответа эту строку не упоминай."""

# Режим CLI: эти инструменты выполняются всегда (общая картина), сверх плана по вопросу.
CLI_BASELINE = [("summary", {}), ("list_orgs", {})]

PAGE_NAMES = {
    "summary": "Сводка (главная страница)",
    "orgs": "Список организаций по уровню опасности",
    "org": "Страница организации",
    "incidents": "Лента происшествий",
    "incident": "Разбор происшествия",
    "measures": "Меры (что назначено и что сделано)",
    "reports": "Отчёты для руководства",
}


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


def _incident_block(incident_id: str, lang: str = "ru") -> tuple[str, Optional[dict], list]:
    from routers.incidents import investigate_incident
    try:
        d = investigate_incident(incident_id, lang="ru", ai=False)
    except HTTPException:
        return "происшествие не найдено в данных", None, []
    i, st = d["incident"], d["stats"]
    src = ai_tools.incident_source({"id": i["id"], "date": i["date"], "type": i["type"], "org_name": i["org_name"]}, lang)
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
    return "\n".join(lines), found, [src]


def _measures_block() -> str:
    items = measures_store.all_measures()
    s = measures_store.summarize(items)
    open_items = [m for m in items if m["status"] != "done"][:10]
    return (f"Мер открыто {s['open']} (новых {s['new']}, в работе {s['in_progress']}), не выполнено в срок {s['overdue']}, "
            f"выполнено за 30 дней {s['done_30d']}.\nОткрытые меры:\n"
            + ("\n".join(f"  - {m['org_name'] or 'без организации'}: {_measure_line(m)}" for m in open_items) or "  нет"))


def _page_context(ctx: Optional["ChatContext"], lang: str = "ru",
                  guard: Optional[ai_guard.GuardLog] = None) -> tuple[str, Optional[dict], list]:
    """Блок «ПОЛЬЗОВАТЕЛЬ СЕЙЧАС СМОТРИТ» (данные — в тегах <hse_data>), организация по умолчанию
    для предложенной меры и ссылки на эту страницу для sources."""
    if ctx is None or not ctx.page:
        return "", None, []
    head = f"\n\nПОЛЬЗОВАТЕЛЬ СЕЙЧАС СМОТРИТ: {PAGE_NAMES.get(ctx.page, ctx.page)}"
    body, org, sources = "", None, []
    try:
        if ctx.incident_id and ctx.page in ("incident", "incidents"):
            body, org, sources = _incident_block(ctx.incident_id, lang)
        elif ctx.org_id:
            body, org = _org_block(ctx.org_id)
            sources = [ai_tools.org_source(org)] if org else []
        elif ctx.page == "measures":
            body = _measures_block()
    except Exception as e:  # контекст страницы — подсказка, ответ без него всё равно возможен
        log.warning("chat page context failed: page=%s err=%s", ctx.page, e)
    sources = ai_guard.clean_value(sources, guard, f"page:{ctx.page}")
    return head + ("\n" + ai_guard.wrap_data(body, f"page:{ctx.page}", guard) if body else ""), org, sources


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


def _period() -> tuple[str, str]:
    start, end = ai_tools._window()
    return f"{(start + pd.Timedelta(days=1)):%d.%m.%Y}–{end:%d.%m.%Y}", f"{end:%d.%m.%Y}"


def _unique(names: list) -> list:
    out = []
    for n in names:
        if n and n not in out:
            out.append(n)
    return out


def prepare(req: "ChatRequest", guard: ai_guard.GuardLog) -> dict:
    """Всё, что нужно для ответа, кроме вызова модели: очищенный вопрос и история, план инструментов,
    модель, контекст страницы. Используется чатом и автотестами (evals) без --live."""
    lang = norm_lang(req.lang)
    message = guard.clean(req.message, "user")
    history = [{"role": m.role if m.role in ("user", "assistant") else "user",
                "content": guard.clean(m.content, "history")} for m in req.history if m.content]
    orgs = ai_tools.org_list()
    ctx = req.context.model_dump() if req.context else {}
    plan = ai_tools.plan_tools(message, ctx, orgs)
    model, reason = ai_tools.choose_model(message, plan, len(history), lang)
    page_context, default_org, page_sources = _page_context(req.context, lang, guard)
    return {"lang": lang, "message": message, "history": history, "orgs": orgs, "plan": plan, "model": model,
            "model_reason": reason, "page_context": page_context, "default_org": default_org,
            "page_sources": page_sources}


def _system(p: dict, mode: str, guard: ai_guard.GuardLog, tool_data: str = "") -> str:
    profile = config_store.get_profile()
    period, data_end = _period()
    lang = p["lang"]
    return SYSTEM_PROMPT.format(
        company=guard.clean(str(profile.get("company_name", "")), "profile"),
        industry=guard.clean(str(profile.get("industry", "")), "profile"),
        period=period, data_end=data_end, data_rule=ai_guard.DATA_RULE,
        mode_rule=MODE_RULE_API if mode == "api" else MODE_RULE_CLI,
        lang_rule=lang_rule(lang), style_rules=STYLE_RULES,
        measure_rule=MEASURE_RULE.format(owners=", ".join(OWNER_ROLES[lang])),
        page_context=p["page_context"], tool_data=tool_data,
    )


def cli_tool_results(p: dict, guard: ai_guard.GuardLog) -> tuple[list, list]:
    """Режим CLI: (выполненные инструменты, источники). Источники — только от плана по вопросу,
    общий фон (CLI_BASELINE) ссылками не считается."""
    planned = [ai_tools.execute(n, a, p["lang"], guard) for n, a in p["plan"]]
    names = {n for n, _ in p["plan"]}
    baseline = [ai_tools.execute(n, a, p["lang"], guard) for n, a in CLI_BASELINE if n not in names]
    sources = [s for r in planned if not r.is_error for s in r.sources]
    return baseline + planned, sources


def answer(req: "ChatRequest", client=None) -> dict:
    """Ответ чата (см. POST /api/chat/). client — для тестов; по умолчанию get_client()."""
    guard = ai_guard.GuardLog()
    p = prepare(req, guard)
    lang = p["lang"]
    messages = p["history"] + [{"role": "user", "content": p["message"]}]
    mode = "none"
    with ai_journal.track("chat", model=p["model"], lang=lang, question=req.message) as rec:
        rec.set(model_reason=p["model_reason"], plan=[n for n, _ in p["plan"]])
        try:
            client = client or get_client()
            mode = getattr(client, "backend", "api")
            rec.set(backend=mode)
            if mode == "api":
                text, results = ai_tools.api_tool_loop(
                    client, model=p["model"], system=_system(p, mode, guard), messages=messages,
                    lang=lang, guard=guard, rec=rec)
                sources = [s for r in results if not r.is_error for s in r.sources]
            else:
                results, sources = cli_tool_results(p, guard)
                rec.tools.extend(r.name for r in results)
                tool_data = "\n\nДАННЫЕ ДЛЯ ОТВЕТА:\n" + "\n".join(ai_tools.result_text(r) for r in results)
                response = client.messages.create(model=p["model"], max_tokens=1024,
                                                  system=_system(p, mode, guard, tool_data), messages=messages)
                rec.add_usage(response)
                text = response.content[0].text
        except HTTPException:
            raise
        except Exception as e:
            raise HTTPException(status_code=502, detail=f"ИИ временно недоступен: {e}")
        finally:
            rec.set_injection(guard.as_dict())

    reply, measure = split_measure(text or "", p["default_org"], p["orgs"], lang)
    return {
        "reply": reply,
        "suggested_measure": measure,
        "sources": ai_tools.merge_sources(sources, p["page_sources"]),
        "tools_used": _unique([r.name for r in results]),
    }


@router.post("/")
def chat(req: ChatRequest):
    return answer(req)

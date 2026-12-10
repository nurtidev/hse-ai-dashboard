"""
Инструменты ИИ-чата (docs/NEW_IA.md, раздел 7.1): ИИ сам запрашивает данные HSE-системы.

Инструменты: get_org, list_orgs, list_incidents, list_remarks, list_measures, summary.
Каждый возвращает ToolResult(data, sources): data — JSON для модели (тексты очищены ai_guard),
sources — ссылки в интерфейс `{kind, id?, label, href}` для подписи «На основе: …».

Два режима (см. routers/chat.py):
- API (ANTHROPIC_API_KEY) — настоящий tool use: модель сама выбирает инструменты, цикл ≤ MAX_STEPS
  вызовов модели (api_tool_loop).
- CLI (`claude -p`, без ключа) — tool use там недоступен: бэкенд сам выбирает инструменты по
  вопросу (plan_tools) и кладёт их результаты в промпт. sources формируются так же.

Создавать меры ИИ не может — инструментов записи нет; мера только предлагается (suggested_measure).
"""
from __future__ import annotations

import json
import logging
import os
import re
from dataclasses import dataclass, field
from typing import Any, Callable, Optional

import pandas as pd

import ai_guard
import data_loader
import insights
import measures_store
from ai_text import (MODEL_FAST, MODEL_SMART, TYPE_LABELS, level_word, norm_lang, type_label, urgency_word)

log = logging.getLogger(__name__)

MAX_STEPS = 5          # вызовов модели в одном ответе чата (включая финальный)
MAX_SOURCES = 8
LIST_LIMIT_MAX = 30

_STATUS_REMARK = {
    "ru": {"Устранено": "исправлено", "В работе": "в работе", "Просрочено": "не исправлено в срок"},
    "kk": {"Устранено": "түзетілді", "В работе": "жұмыста", "Просрочено": "мерзімінде түзетілмеген"},
}
_STATUS_MEASURE = {
    "ru": {"new": "новая", "in_progress": "в работе", "done": "выполнена"},
    "kk": {"new": "жаңа", "in_progress": "жұмыста", "done": "орындалды"},
}
_LABELS = {
    "ru": {
        "summary": "Сводка за 12 месяцев",
        "orgs": "Организации по уровню опасности",
        "remarks": "Замечания на проверках — {org}, {days} дн.",
        "measures": "Меры: открыто {open}, не выполнено в срок {overdue}",
        "measures_org": "Меры — {org}: открыто {open}",
        "incidents": "Происшествия: {n}",
    },
    "kk": {
        "summary": "12 айлық шолу",
        "orgs": "Ұйымдар қауіп деңгейі бойынша",
        "remarks": "Тексерудегі ескертулер — {org}, {days} күн",
        "measures": "Шаралар: ашық {open}, мерзімінде орындалмаған {overdue}",
        "measures_org": "Шаралар — {org}: ашық {open}",
        "incidents": "Оқиғалар: {n}",
    },
}


@dataclass
class ToolResult:
    name: str
    args: dict
    data: Any
    sources: list = field(default_factory=list)
    is_error: bool = False


# ─── Описание инструментов для Claude API ─────────────────────────────────────

TOOL_SPECS: list[dict] = [
    {
        "name": "summary",
        "description": ("Итоги по предприятию за последние 12 месяцев: число происшествий и изменение к прошлым 12 "
                        "месяцам, несчастные случаи, «чуть не случилось», замечания на проверках и не исправленные в "
                        "срок, последние 3 месяца против предыдущих 3, прогноз на 3 месяца, уровни организаций, что "
                        "требует внимания, ранний сигнал, разбивка по видам, местам, причинам и месяцам, меры. "
                        "Вызывай для общих вопросов и любых итоговых цифр по предприятию."),
        "input_schema": {"type": "object", "properties": {}, "additionalProperties": False},
    },
    {
        "name": "list_orgs",
        "description": ("Все организации (подрядчики, подразделения) от самой опасной к самой спокойной: уровень "
                        "опасности словами, место в рейтинге, происшествия и замечания за 12 месяцев, не исправлено "
                        "в срок, изменение замечаний за 3 месяца, открытые меры. Вызывай, когда спрашивают, какая "
                        "организация хуже/лучше, кто требует внимания, или чтобы узнать org_id по названию."),
        "input_schema": {"type": "object", "properties": {}, "additionalProperties": False},
    },
    {
        "name": "get_org",
        "description": ("Одна организация подробно: уровень опасности, «почему так» (4 причины в сравнении с "
                        "типичной организацией), что требует внимания и что сделать, происшествия по видам за 12 "
                        "месяцев и за 90 дней, частые замечания, открытые меры. org_id — из list_orgs; можно "
                        "передать и название организации."),
        "input_schema": {
            "type": "object",
            "properties": {"org_id": {"type": "string", "description": "org_id (например org_03) или название"}},
            "required": ["org_id"], "additionalProperties": False,
        },
    },
    {
        "name": "list_incidents",
        "description": ("Список происшествий (новые сверху) с фильтрами и общим числом total. Типы: "
                        "«НС (несчастный случай)», «Микротравма», «Ухудшение здоровья», «Опасная ситуация», "
                        "«Near-miss» (чуть не случилось), «Авария оборудования», «Экологическое нарушение», «ДТП», "
                        "«Пожар/Возгорание». serious_only — только серьёзные (несчастный случай, авария, пожар, ДТП, "
                        "экология). Даты — YYYY-MM-DD включительно."),
        "input_schema": {
            "type": "object",
            "properties": {
                "org_id": {"type": "string", "description": "org_id или название организации"},
                "date_from": {"type": "string", "description": "YYYY-MM-DD"},
                "date_to": {"type": "string", "description": "YYYY-MM-DD"},
                "type": {"type": "string", "description": "вид происшествия, как в списке выше"},
                "serious_only": {"type": "boolean"},
                "limit": {"type": "integer", "minimum": 1, "maximum": LIST_LIMIT_MAX, "description": "сколько строк вернуть, по умолчанию 10"},
            },
            "additionalProperties": False,
        },
    },
    {
        "name": "list_remarks",
        "description": ("Замечания на проверках на объектах одной организации за последние days дней (по умолчанию "
                        "30): число, по категориям, сколько не исправлено и не исправлено в срок, хорошие практики, "
                        "последние замечания с описанием."),
        "input_schema": {
            "type": "object",
            "properties": {
                "org_id": {"type": "string", "description": "org_id или название организации"},
                "days": {"type": "integer", "minimum": 1, "maximum": 365},
            },
            "required": ["org_id"], "additionalProperties": False,
        },
    },
    {
        "name": "list_measures",
        "description": ("Меры (поручения по охране труда), которые уже назначены: что, кто отвечает (должность), "
                        "срок, статус (новая / в работе / выполнена), не выполнена в срок, результат. Фильтры: "
                        "организация и статус. Создавать меры этот инструмент не умеет."),
        "input_schema": {
            "type": "object",
            "properties": {
                "org_id": {"type": "string", "description": "org_id или название организации"},
                "status": {"type": "string", "enum": ["new", "in_progress", "done"]},
            },
            "additionalProperties": False,
        },
    },
]
TOOL_NAMES = [t["name"] for t in TOOL_SPECS]


# ─── Общие помощники ──────────────────────────────────────────────────────────

def _d(ts) -> str:
    return pd.Timestamp(ts).strftime("%d.%m.%Y")


def _window() -> tuple[pd.Timestamp, pd.Timestamp]:
    from routers.summary import window
    return window(data_loader.load_incidents(), data_loader.load_korgau())


def org_list() -> list[dict]:
    return [{"org_id": k, "org_name": v} for k, v in data_loader.org_names().items()]


def resolve_org(value: Optional[str], orgs: Optional[list] = None) -> Optional[dict]:
    """org_id или название (в любом падеже) → {org_id, org_name}."""
    if not value or not str(value).strip():
        return None
    orgs = orgs if orgs is not None else org_list()
    v = str(value).strip()
    for o in orgs:
        if o["org_id"].lower() == v.lower() or o["org_name"].lower() == v.lower():
            return o
    return insights.match_org([v], orgs)


def find_orgs(text: str, orgs: list) -> list[dict]:
    """Все организации, названные в тексте, по порядку упоминания."""
    hits = []
    for o in orgs:
        m = insights._name_pattern(str(o["org_name"])).search(text or "")
        if m:
            hits.append((m.start(), o))
    hits.sort(key=lambda h: h[0])
    return [o for _, o in hits]


def _type_key(value: Optional[str]) -> Optional[str]:
    """Вид происшествия из ключа данных, русского или казахского названия."""
    if not value:
        return None
    v = str(value).strip().lower()
    keys = set(TYPE_LABELS["kk"].keys())
    for k in keys:
        if v == k.lower():
            return k
    for lang in ("ru", "kk"):
        for k, label in TYPE_LABELS[lang].items():
            if v == label.lower():
                return k
    aliases = {"нс": "НС (несчастный случай)", "несчастный случай": "НС (несчастный случай)",
               "чуть не случилось": "Near-miss", "near miss": "Near-miss", "пожар": "Пожар/Возгорание",
               "возгорание": "Пожар/Возгорание", "авария": "Авария оборудования"}
    if v in aliases:
        return aliases[v]
    for k in keys:  # частичное совпадение: «несчастн» → НС
        if v[:6] and v[:6] in k.lower():
            return k
    return "?"


def _not_found(what: str, value: Any, lang: str) -> ToolResult:
    msg = {"ru": f"{what} «{value}» не найдена в данных", "kk": f"«{value}» деректерде табылмады"}[lang]
    return ToolResult(name="", args={}, data={"error": msg, "known_orgs": [o["org_name"] for o in org_list()]},
                      is_error=True)


def org_source(org: dict) -> dict:
    return {"kind": "org", "id": org["org_id"], "label": org["org_name"], "href": f"/orgs/{org['org_id']}"}


def incident_source(item: dict, lang: str) -> dict:
    return {"kind": "incident", "id": item["id"],
            "label": f"{_d(item['date'])} · {type_label(item['type'], lang)} · {item['org_name']}",
            "href": f"/incidents?id={item['id']}"}


# ─── Инструменты ──────────────────────────────────────────────────────────────

def tool_summary(lang: str = "ru") -> ToolResult:
    from routers.summary import summary as summary_endpoint
    s = summary_endpoint(lang)
    inc = data_loader.load_incidents()
    aud = data_loader.load_korgau()
    start, end = _window()
    cur = inc[(inc["date"] > start) & (inc["date"] <= end)]
    monthly = cur.groupby(cur["date"].dt.to_period("M")).size()
    partial = end.to_period("M") if end.day < end.days_in_month else None

    try:
        from routers.korgau import leading_indicator
        li = leading_indicator(6)
        early = ({"months_ahead": li["lag_months"], "strength": li["strength"], "months_analyzed": li["months_analyzed"],
                  "episode": li.get("episode")} if li.get("available") else None)
    except Exception:
        early = None

    f = s.get("forecast_3m")
    data = {
        "period": f"{_d(start + pd.Timedelta(days=1))}–{_d(end)}",
        "incidents_12m": s["incidents_12m"],
        "incidents_prev_12m": s["incidents_prev_12m"],
        "change_vs_prev_12m_pct": s["change_pct"],
        "accidents_12m (несчастные случаи)": s["accidents_12m"],
        "accidents_prev_12m": s["accidents_prev_12m"],
        "near_miss_12m (чуть не случилось)": s["near_miss_12m"],
        "remarks_on_inspections_12m (замечания на проверках)": s["violations_12m"],
        "remarks_not_fixed_in_time_12m": s["overdue_12m"],
        "last_3_full_months": {**s["last_3m"], "change_pct": s["last_3m_vs_prev_3m_pct"]},
        "forecast_next_3_months": ({"expected": f["expected"], "likely_from": f["low"], "likely_to": f["high"]}
                                   if f else None),
        "orgs_by_level": {level_word(k, lang): v for k, v in s["levels_count"].items()},
        "needs_attention": [
            {"urgency": urgency_word(t["urgency"], lang), "org": t["org_name"], "action": t["recommended_action"]}
            for t in s["todo"][:6]
        ],
        "incidents_by_type_12m": {type_label(k, lang): int(v) for k, v in cur["type"].value_counts().items()},
        "top_places_12m": {str(k): int(v) for k, v in cur["location"].value_counts().head(5).items()},
        "top_causes_12m": {str(k): int(v) for k, v in cur["cause"].value_counts().head(5).items()},
        "incidents_by_month": {(f"{p.strftime('%m.%Y')} (месяц не завершён)" if p == partial else p.strftime("%m.%Y")): int(n)
                               for p, n in monthly.items()},
        "early_signal": early,
        "measures": s["measures"],
        "all_time_incidents": int(len(inc)),
        "all_time_remarks": int((aud["obs_type"] == "Нарушение").sum()) if len(aud) else 0,
    }
    src = {"kind": "summary", "label": _LABELS[lang]["summary"], "href": "/"}
    return ToolResult("summary", {}, data, [src])


def tool_list_orgs(lang: str = "ru") -> ToolResult:
    from ml.risk_scorer import org_ratings
    open_by_org: dict = {}
    for m in measures_store.all_measures():
        if m["status"] != "done" and m.get("org_id"):
            open_by_org[m["org_id"]] = open_by_org.get(m["org_id"], 0) + 1
    ratings = org_ratings()
    items = [{
        "rank": i + 1, "org_id": r["org_id"], "org_name": r["org_name"], "level": level_word(r["level"], lang),
        "incidents_12m": r["total_incidents"], "remarks_12m": r["total_violations"],
        "not_fixed_in_time_12m": r["overdue_count"], "remarks_change_3m_pct": r["violations_trend_pct"],
        "open_measures": open_by_org.get(r["org_id"], 0),
    } for i, r in enumerate(ratings)]
    sources = [{"kind": "org", "label": _LABELS[lang]["orgs"], "href": "/orgs"}]
    sources += [org_source(r) for r in ratings if r["level"] in ("critical", "high")][:3]
    return ToolResult("list_orgs", {}, {"orgs": items, "levels_order": [level_word(c, lang) for c in
                                                                       ("critical", "high", "medium", "low")]}, sources)


def tool_get_org(org_id: str, lang: str = "ru") -> ToolResult:
    from ml.alerts import get_alerts
    from ml.risk_scorer import org_ratings
    org = resolve_org(org_id)
    if org is None:
        return _not_found("Организация", org_id, lang)
    ratings = org_ratings()
    idx = next((i for i, r in enumerate(ratings) if r["org_id"] == org["org_id"]), None)
    if idx is None:
        return _not_found("Организация", org_id, lang)
    r = ratings[idx]
    inc = data_loader.load_incidents()
    aud = data_loader.load_korgau()
    start, end = _window()
    o_inc = inc[inc["org_id"] == r["org_id"]]
    i12 = o_inc[(o_inc["date"] > start) & (o_inc["date"] <= end)]
    i90 = o_inc[o_inc["date"] > end - pd.Timedelta(days=90)]
    v12 = aud[(aud["org_id"] == r["org_id"]) & (aud["obs_type"] == "Нарушение") & (aud["date"] > start) & (aud["date"] <= end)]
    alerts = [a for a in get_alerts() if a["org_id"] == r["org_id"]]
    measures = [m for m in measures_store.all_measures() if m.get("org_id") == r["org_id"]]
    data = {
        "org_id": r["org_id"], "org_name": r["org_name"],
        "level": level_word(r["level"], lang), "rank": idx + 1, "orgs_total": len(ratings),
        "period_12m": f"{_d(start + pd.Timedelta(days=1))}–{_d(end)}",
        "incidents_12m": r["total_incidents"], "remarks_12m": r["total_violations"],
        "not_fixed_in_time_12m": r["overdue_count"], "remarks_change_3m_pct": r["violations_trend_pct"],
        "why (почему так, сравнение с типичной организацией)": insights.why_sentences(r),
        "needs_attention": [{"urgency": urgency_word(insights.urgency(a), lang), "what": insights.signal_sentence(a),
                             "action": insights.plain_action(a, lang)} for a in alerts if a["rule"] != "improvement"],
        "good_news": [insights.signal_sentence(a) for a in alerts if a["rule"] == "improvement"],
        "incidents_by_type_12m": {type_label(k, lang): int(v) for k, v in i12["type"].value_counts().items()},
        "incidents_90d": int(len(i90)),
        "serious_incidents_90d": int(i90["type"].isin(insights.SERIOUS_TYPES).sum()),
        "top_remark_categories_12m": {str(k): int(v) for k, v in v12["category"].value_counts().head(5).items()},
        "measures": {"open": sum(m["status"] != "done" for m in measures),
                     "overdue": sum(bool(m["overdue"]) for m in measures),
                     "done": sum(m["status"] == "done" for m in measures)},
    }
    return ToolResult("get_org", {"org_id": org_id}, data, [org_source(r)])


def tool_list_incidents(org_id: Optional[str] = None, date_from: Optional[str] = None, date_to: Optional[str] = None,
                        type: Optional[str] = None, serious_only: bool = False, limit: int = 10,
                        lang: str = "ru") -> ToolResult:
    from routers.incidents import query_incidents
    org = None
    if org_id:
        org = resolve_org(org_id)
        if org is None:
            return _not_found("Организация", org_id, lang)
    t = _type_key(type)
    if t == "?":
        return ToolResult("list_incidents", {}, {"error": f"неизвестный вид происшествия «{type}»",
                                                 "known_types": sorted(TYPE_LABELS["kk"].keys())}, is_error=True)
    for name, value in (("date_from", date_from), ("date_to", date_to)):
        if value:
            try:
                pd.to_datetime(value, format="%Y-%m-%d")
            except (ValueError, TypeError):
                return ToolResult("list_incidents", {}, {"error": f"{name}: нужна дата YYYY-MM-DD, получено «{value}»"},
                                  is_error=True)
    try:
        limit = max(1, min(int(limit or 10), LIST_LIMIT_MAX))
    except (TypeError, ValueError):
        limit = 10
    res = query_incidents(limit=limit, date_from=date_from, date_to=date_to, org_id=org["org_id"] if org else None,
                          incident_type=t, serious_only=bool(serious_only))
    items = [{
        "id": it["id"], "date": _d(it["date"]), "type": type_label(it["type"], lang), "serious": it["serious"],
        "org_name": it["org_name"], "location": it["location"], "description": it["description"],
        "cause": it["cause"], "status": it["status"],
    } for it in res["items"]]
    data = {"filters": {"org": org["org_name"] if org else None, "date_from": date_from, "date_to": date_to,
                        "type": type_label(t, lang) if t else None, "serious_only": bool(serious_only)},
            "total": res["total"], "shown": len(items), "items": items}
    sources = [incident_source(it, lang) for it in res["items"][:3]]
    return ToolResult("list_incidents", {}, data, sources)


def tool_list_remarks(org_id: str, days: int = 30, lang: str = "ru") -> ToolResult:
    org = resolve_org(org_id)
    if org is None:
        return _not_found("Организация", org_id, lang)
    try:
        days = max(1, min(int(days or 30), 365))
    except (TypeError, ValueError):
        days = 30
    aud = data_loader.load_korgau()
    _, end = _window()
    o = aud[(aud["org_id"] == org["org_id"]) & (aud["date"] > end - pd.Timedelta(days=days)) & (aud["date"] <= end)]
    viol = o[o["obs_type"] == "Нарушение"].sort_values("date", ascending=False)
    words = _STATUS_REMARK[lang]
    data = {
        "org_name": org["org_name"], "period": f"{_d(end - pd.Timedelta(days=days - 1))}–{_d(end)}", "days": days,
        "remarks": int(len(viol)),
        "by_category": {str(k): int(v) for k, v in viol["category"].value_counts().items()},
        "not_fixed": int((viol["resolved"] != "Устранено").sum()),
        "not_fixed_in_time": int((viol["resolved"] == "Просрочено").sum()),
        "good_practices": int((o["obs_type"] == "Хорошая практика").sum()),
        "latest": [{"date": _d(r["date"]), "category": r["category"], "description": str(r.get("description", "") or ""),
                    "status": words.get(str(r["resolved"]), str(r["resolved"]))} for _, r in viol.head(15).iterrows()],
    }
    src = {"kind": "remark", "label": _LABELS[lang]["remarks"].format(org=org["org_name"], days=days),
           "href": f"/orgs/{org['org_id']}"}
    return ToolResult("list_remarks", {}, data, [src])


def tool_list_measures(org_id: Optional[str] = None, status: Optional[str] = None, lang: str = "ru") -> ToolResult:
    org = None
    if org_id:
        org = resolve_org(org_id)
        if org is None:
            return _not_found("Организация", org_id, lang)
    if status and status not in ("new", "in_progress", "done"):
        status = None
    res = measures_store.list_measures(org_id=org["org_id"] if org else None, status=status)
    words = _STATUS_MEASURE[lang]
    items = [{
        "title": m["title"], "org_name": m.get("org_name"), "owner": m["owner"], "due": _d(m["due"]),
        "status": words.get(m["status"], m["status"]), "not_done_in_time": bool(m["overdue"]),
        "result": m.get("result"), "source": (m.get("source") or {}).get("label"),
    } for m in res["items"][:15]]
    s = res["summary"]
    data = {"org": org["org_name"] if org else None, "summary": {
        "open": s["open"], "not_done_in_time": s["overdue"], "new": s["new"], "in_progress": s["in_progress"],
        "done": s["done"], "done_last_30_days": s["done_30d"]}, "items": items}
    label = (_LABELS[lang]["measures_org"].format(org=org["org_name"], open=s["open"]) if org
             else _LABELS[lang]["measures"].format(open=s["open"], overdue=s["overdue"]))
    return ToolResult("list_measures", {}, data, [{"kind": "measure", "label": label, "href": "/measures"}])


_IMPL: dict[str, Callable[..., ToolResult]] = {
    "summary": tool_summary,
    "list_orgs": tool_list_orgs,
    "get_org": tool_get_org,
    "list_incidents": tool_list_incidents,
    "list_remarks": tool_list_remarks,
    "list_measures": tool_list_measures,
}
_ALLOWED_ARGS = {t["name"]: set(t["input_schema"].get("properties", {}).keys()) for t in TOOL_SPECS}


def execute(name: str, args: Optional[dict], lang: str = "ru", guard: Optional[ai_guard.GuardLog] = None) -> ToolResult:
    """Выполнить инструмент. Неизвестное имя, лишние аргументы, сбой — is_error=True, ответ чата не падает.
    Все строки результата проходят ai_guard (инъекции в данных нейтрализуются и пишутся в guard)."""
    lang = norm_lang(lang)
    args = dict(args or {})
    if name not in _IMPL:
        return ToolResult(name, args, {"error": f"нет инструмента {name}", "tools": TOOL_NAMES}, is_error=True)
    clean_args = {k: v for k, v in args.items() if k in _ALLOWED_ARGS[name]}
    try:
        res = _IMPL[name](**clean_args, lang=lang)
    except TypeError as e:
        return ToolResult(name, args, {"error": f"неверные аргументы: {e}"}, is_error=True)
    except Exception as e:  # данные не должны ронять чат
        log.warning("ai tool %s failed: %s", name, e)
        return ToolResult(name, args, {"error": "не удалось получить данные"}, is_error=True)
    res.name, res.args = name, clean_args
    res.data = ai_guard.clean_value(res.data, guard, f"tool:{name}")
    res.sources = ai_guard.clean_value(res.sources, guard, f"tool:{name}")
    return res


def result_text(res: ToolResult) -> str:
    """Результат инструмента для модели: JSON в тегах данных."""
    body = json.dumps(res.data, ensure_ascii=False, default=str)
    return f'<{ai_guard.DATA_TAG} source="tool:{res.name}">\n{body}\n</{ai_guard.DATA_TAG}>'


def merge_sources(*groups: list, limit: int = MAX_SOURCES) -> list[dict]:
    """Дедуп по (kind, id, href) с сохранением порядка, не больше limit."""
    seen, out = set(), []
    for group in groups:
        for s in group or []:
            key = (s.get("kind"), s.get("id"), s.get("href"))
            if key in seen:
                continue
            seen.add(key)
            out.append({k: v for k, v in s.items() if v is not None})
            if len(out) >= limit:
                return out
    return out


# ─── План инструментов без tool use (режим CLI) и выбор модели ────────────────

def _rx(*parts: str) -> re.Pattern:
    return re.compile("|".join(parts), re.IGNORECASE)


COMPLEX = _rx(r"почему", r"отчего", r"зачем", r"разбер", r"разбор", r"сравн", r"\bплан", r"анализ", r"проанализ",
              r"объясн", r"причин", r"что\s+делать", r"что\s+сделать", r"как\s+(?:снизить|уменьшить|исправить|улучшить)",
              r"рекоменд", r"посовет", r"предлож", r"неге\b", r"неліктен", r"не\s+себепті", r"талда", r"салыстыр",
              r"жоспар", r"түсіндір", r"себеб", r"не\s+істеу", r"ұсын", r"\bwhy\b", r"compar", r"\bplan\b", r"analy",
              r"explain")
RANKING = _rx(r"организац", r"подрядчик", r"рейтинг", r"кто\s+(?:хуже|лучше|опасн)", r"хуже\s+всех", r"лучше\s+всех",
              r"требует\s+внимания", r"какая\b", r"какие\s+организац", r"ұйым", r"мердігер", r"назар\s+аудар",
              r"қай\s+", r"\borg")
INCIDENT_LIST = _rx(r"последн\w*\b(?!\s+(?:\d|тр[её]х|двух|месяц|недел|год|квартал|дн|сут))", r"недавн", r"свеж", r"серь[её]зн", r"тяж[её]л", r"какие\s+происшеств",
                    r"что\s+случил", r"что\s+произош", r"соңғы(?!\s+(?:\d|ай|апта|жыл|күн|үш))", r"ауыр", r"қандай\s+оқиға", r"не\s+болды",
                    r"пожар", r"возгоран", r"дтп", r"авари", r"өрт", r"апат", r"жол-көлік")
INCIDENT_WORD = _rx(r"происшеств", r"случа", r"оқиға", r"травм", r"пожар", r"дтп", r"авари", r"өрт", r"апат")
REMARKS = _rx(r"замечан", r"провер", r"ескерту", r"тексеру", r"тексерістер")
MEASURES = _rx(r"(?<!\w)мер(?:а|ы|у|е|ой|ам|ами|ах)?(?!\w)", r"(?<!\w)шара", r"поручен", r"назначен")
TYPE_HINTS = [(_rx(r"несчастн", r"жазатайым"), "НС (несчастный случай)"),
              (_rx(r"пожар", r"возгоран", r"\bөрт"), "Пожар/Возгорание"),
              (_rx(r"дтп", r"жол-көлік"), "ДТП"),
              (_rx(r"авари", r"апат"), "Авария оборудования"),
              (_rx(r"чуть\s+не", r"сәл\s+болмай"), "Near-miss")]
_DAYS = [(_rx(r"за\s+(?:эту\s+)?недел", r"7\s*д", r"апта"), 7),
         (_rx(r"за\s+(?:этот\s+|последний\s+)?месяц", r"30\s*д", r"бір\s+ай", r"\bай\s+ішінде"), 30),
         (_rx(r"90\s*д", r"3\s*месяц", r"три\s+месяц", r"квартал", r"3\s*ай", r"үш\s+ай"), 90),
         (_rx(r"за\s+год", r"12\s*месяц", r"365", r"\bжыл"), 365)]
_DAYS_NUM = re.compile(r"(\d{1,3})\s*(?:дн|день|дней|күн)", re.IGNORECASE)


def plan_tools(message: str, context: Optional[dict] = None, orgs: Optional[list] = None) -> list[tuple[str, dict]]:
    """Какие инструменты нужны вопросу — детерминированно, по ключевым словам (режим CLI и выбор модели).
    Пустой план не возвращается: без конкретики — summary."""
    msg = message or ""
    ctx = context or {}
    orgs = orgs if orgs is not None else org_list()
    found = find_orgs(msg, orgs)[:2]
    if not found and ctx.get("org_id") and ctx.get("page") == "org":
        o = resolve_org(ctx["org_id"], orgs)
        found = [o] if o else []
    m_days = _DAYS_NUM.search(msg)
    days = int(m_days.group(1)) if m_days else next((d for rx, d in _DAYS if rx.search(msg)), 30)
    days = max(1, min(days, 365))
    type_key = next((t for rx, t in TYPE_HINTS if rx.search(msg)), None)
    wants_remarks = bool(REMARKS.search(msg))
    wants_incidents = bool((INCIDENT_LIST.search(msg) and (INCIDENT_WORD.search(msg) or not wants_remarks))
                           or (found and INCIDENT_WORD.search(msg)))
    wants_measures = bool(MEASURES.search(msg))

    plan: list[tuple[str, dict]] = []
    if wants_remarks:
        for o in found:
            plan.append(("list_remarks", {"org_id": o["org_id"], "days": days}))
    if wants_incidents:
        args: dict = {"limit": 10}
        if found:
            args["org_id"] = found[0]["org_id"]
        if type_key:
            args["type"] = type_key
        elif re.search(r"серь[её]зн|тяж[её]л|ауыр", msg, re.IGNORECASE):
            args["serious_only"] = True
        plan.append(("list_incidents", args))
    if wants_measures:
        plan.append(("list_measures", {"org_id": found[0]["org_id"]} if found else {}))
    # Карточка организации — когда про организацию спрашивают в целом или «почему»;
    # для узкого вопроса (только замечания / происшествия / меры) хватает узкого инструмента.
    if found and (not plan or COMPLEX.search(msg)):
        plan = [("get_org", {"org_id": o["org_id"]}) for o in found] + plan
    if RANKING.search(msg) and not found:
        plan.append(("list_orgs", {}))
    if not plan:
        plan.append(("summary", {}))
    return plan


def choose_model(message: str, plan: list, history_len: int = 0, lang: str = "ru") -> tuple[str, str]:
    """Простой вопрос (короткий, без «почему/разбери/сравни/план», один инструмент) → MODEL_FAST, иначе MODEL_SMART.
    Казахский — всегда MODEL_SMART: быстрая модель пишет на KK с ошибками (решение 11.12.2026).
    CHAT_MODEL_ROUTING=off — всегда MODEL_SMART."""
    if os.getenv("CHAT_MODEL_ROUTING", "on").lower() == "off":
        return MODEL_SMART, "routing off"
    if norm_lang(lang) == "kk":
        return MODEL_SMART, "казахский язык"
    msg = message or ""
    m = COMPLEX.search(msg)
    if m:
        return MODEL_SMART, f"сложный вопрос: «{m.group(0).strip()}»"
    if len(msg) > 160:
        return MODEL_SMART, "длинный вопрос"
    if len(plan) > 1:
        return MODEL_SMART, f"нужно {len(plan)} инструмента"
    return MODEL_FAST, f"простой вопрос, один инструмент ({plan[0][0] if plan else '—'})"


# ─── Цикл tool use через Claude API ───────────────────────────────────────────

# Server-side fallback при отказе модели (refusal): поддерживают Opus 5.5 / 5, Sonnet 5.5, Fable 5.1 / 5.2.
# Выключить: LLM_FALLBACKS=off.
_FALLBACK_MODELS = {"claude-opus-5-5", "claude-opus-5", "claude-sonnet-5-5", "claude-fable-5-1", "claude-fable-5-2"}
_FALLBACK_BETA = "server-side-fallback-2026-07-01"


def request_extras(model: str) -> dict:
    if os.getenv("LLM_FALLBACKS", "default").lower() == "off" or model not in _FALLBACK_MODELS:
        return {}
    return {"extra_headers": {"anthropic-beta": _FALLBACK_BETA}, "extra_body": {"fallbacks": "default"}}


def api_create(client, **kw) -> dict:
    """Вызов Messages API, ответ — сырой JSON (dict). Сырой JSON, а не объекты SDK 0.40: блоки thinking
    (с подписью) и прочие новые типы блоков возвращаются в историю без изменений."""
    raw = client.messages.with_raw_response.create(**kw)
    return json.loads(raw.text)


def _texts(content: list) -> str:
    return "\n".join(b.get("text", "") for b in content if isinstance(b, dict) and b.get("type") == "text").strip()


REFUSAL_TEXT = {"ru": "Не могу ответить на этот вопрос. Спросите о происшествиях, проверках, организациях или мерах.",
                "kk": "Бұл сұраққа жауап бере алмаймын. Оқиғалар, тексерулер, ұйымдар немесе шаралар туралы сұраңыз."}


def api_tool_loop(client, *, model: str, system: str, messages: list, lang: str,
                  guard: Optional[ai_guard.GuardLog] = None, rec=None, max_tokens: int = 4096,
                  create: Callable[..., dict] = api_create) -> tuple[str, list[ToolResult]]:
    """Настоящий tool use: модель вызывает инструменты, бэкенд выполняет и возвращает результаты.
    Не больше MAX_STEPS вызовов модели; на последнем шаге tool_choice=none — модель обязана ответить текстом.
    Возвращает (текст ответа, выполненные инструменты по порядку)."""
    msgs = list(messages)
    results: list[ToolResult] = []
    extras = request_extras(model)
    data: dict = {}
    for step in range(1, MAX_STEPS + 1):
        kw = dict(model=model, max_tokens=max_tokens, system=system, messages=msgs, tools=TOOL_SPECS, **extras)
        if step == MAX_STEPS:
            kw["tool_choice"] = {"type": "none"}
        data = create(client, **kw)
        if rec is not None:
            rec.add_usage(data)
            if data.get("model") and data["model"] != model:
                rec.set(model=data["model"], model_reason=f"{rec.data.get('model_reason')}; fallback")
        if data.get("stop_reason") == "refusal":
            return REFUSAL_TEXT[norm_lang(lang)], results
        content = data.get("content") or []
        calls = [b for b in content if isinstance(b, dict) and b.get("type") == "tool_use"]
        if data.get("stop_reason") != "tool_use" or not calls:
            return _texts(content), results
        msgs.append({"role": "assistant", "content": content})  # как пришло: thinking-блоки не трогаем
        tool_results = []
        for call in calls:
            res = execute(call.get("name", ""), call.get("input") or {}, lang, guard)
            results.append(res)
            if rec is not None:
                rec.tools.append(res.name)
            block = {"type": "tool_result", "tool_use_id": call["id"], "content": result_text(res)}
            if res.is_error:
                block["is_error"] = True
            tool_results.append(block)
        msgs.append({"role": "user", "content": tool_results})  # все результаты — одним сообщением
    return _texts(data.get("content") or []), results

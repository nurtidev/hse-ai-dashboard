"""
Общие расчёты для новых экранов (сводка, организации, меры, чат): сигналы в формате
«что сделать», id сигнала, простые фразы для ИИ, сопоставление организации по названию.

Цифры не считаются здесь заново — берутся из ml.alerts (сигналы) и ml.risk_scorer (рейтинг).
"""
from __future__ import annotations

import re
from typing import Iterable, Optional

from ai_text import URGENCY_BY_ALERT_LEVEL, level_word, norm_lang
from ml.alerts import plural

SERIOUS_TYPES = {
    "НС (несчастный случай)", "Авария оборудования",
    "Пожар/Возгорание", "ДТП", "Экологическое нарушение",
}
ACCIDENT_TYPE = "НС (несчастный случай)"
NEAR_MISS_TYPE = "Near-miss"


# ─── Сигналы ──────────────────────────────────────────────────────────────────

def signal_id(alert: dict) -> str:
    """Стабильный id сигнала: `rule:org_id[:category]`. Его же мера кладёт в source.ref."""
    parts = [alert["rule"], str(alert["org_id"])]
    category = (alert.get("params") or {}).get("category")
    if category:
        parts.append(str(category))
    return ":".join(parts)


def urgency(alert: dict) -> str:
    return URGENCY_BY_ALERT_LEVEL.get(alert["level"], "watch")


_ACTIONS = {
    "ru": {
        "spike": "Назначить внеплановую проверку организации в течение 3 рабочих дней.",
        "repeat": "Провести целевой инструктаж по теме «{category}» до конца недели и проверить, что замечания исправлены.",
        "growth_yoy": "Чаще проводить проверки на объектах организации в ближайшие 30 дней.",
        "improvement": "Описать, что помогло снизить число замечаний, и поделиться опытом с другими организациями.",
    },
    "kk": {
        "spike": "Ұйымда 3 жұмыс күні ішінде жоспардан тыс тексеру өткізу.",
        "repeat": "«{category}» тақырыбы бойынша апта соңына дейін мақсатты нұсқама өткізу және ескертулердің түзетілгенін тексеру.",
        "growth_yoy": "Алдағы 30 күнде ұйымның нысандарындағы тексерулерді жиілету.",
        "improvement": "Ескертулердің азаюына не көмектескенін сипаттап, тәжірибені басқа ұйымдармен бөлісу.",
    },
}


def plain_action(alert: dict, lang: str = "ru") -> str:
    """Рекомендуемое действие по сигналу простыми словами на нужном языке."""
    tpl = _ACTIONS[norm_lang(lang)].get(alert["rule"])
    if not tpl:
        return alert.get("recommended_action", "")
    return tpl.format(category=(alert.get("params") or {}).get("category", ""))


def _pct(x: float) -> str:
    s = f"{x:.1f}".replace(".", ",")
    return s[:-2] if s.endswith(",0") else s


def signal_sentence(alert: dict) -> str:
    """Суть сигнала по-русски для промпта ИИ (словарь раздела 2, без «нарушение/алерт»)."""
    p = alert.get("params") or {}
    rule = alert["rule"]
    if rule == "repeat":
        n = int(p.get("count") or 0)
        s = f"замечания «{p.get('category')}» повторились {n} {plural(n, 'раз', 'раза', 'раз')} за {p.get('days', 30)} дней"
        if alert.get("unresolved_count"):
            s += f", не исправлено {alert['unresolved_count']}"
        return s
    if rule == "spike":
        if p.get("ratio"):
            return (f"{p.get('count')} {plural(int(p.get('count') or 0), 'замечание', 'замечания', 'замечаний')} за 30 дней — в {_pct(p['ratio'])} раза больше обычного "
                    f"для этой организации ({_pct(p.get('norm_per_month', 0))} в месяц)")
        return f"{p.get('count')} замечаний за 30 дней при отсутствии замечаний в прошлом году"
    if rule == "growth_yoy":
        return (f"за 30 дней {p.get('count')} замечаний против {p.get('previous')} за те же дни год назад "
                f"(+{p.get('growth_pct')} %)")
    if rule == "improvement":
        return (f"за 30 дней {p.get('count')} замечаний против {p.get('previous')} год назад "
                f"(меньше на {p.get('decline_pct')} %)")
    return alert.get("message", "")


def todo_item(alert: dict, measure_by_ref: Optional[dict] = None, lang: str = "ru") -> dict:
    sid = signal_id(alert)
    return {
        "id": sid,
        "urgency": urgency(alert),
        "org_id": alert["org_id"],
        "org_name": alert["org_name"],
        "rule": alert["rule"],
        "params": alert.get("params") or {},
        "count": alert.get("count"),
        "unresolved_count": alert.get("unresolved_count"),
        "evidence": alert.get("evidence") or [],
        "recommended_action": plain_action(alert, lang),
        "org_level": alert.get("org_risk_level"),
        "measure_id": (measure_by_ref or {}).get(sid),
    }


def todo_items(alerts: Iterable[dict], measures: Iterable[dict], lang: str = "ru",
               org_id: Optional[str] = None) -> list[dict]:
    """Сигналы без improvement в формате «что сделать». measure_id — открытая мера по сигналу,
    иначе любая (в том числе выполненная)."""
    by_ref: dict[str, str] = {}
    for m in sorted(measures, key=lambda m: m["status"] != "done"):  # открытые перезаписывают выполненные
        src = m.get("source") or {}
        if src.get("kind") == "signal" and src.get("ref"):
            by_ref[src["ref"]] = m["id"]
    return [todo_item(a, by_ref, lang) for a in alerts
            if a["rule"] != "improvement" and (org_id is None or a["org_id"] == org_id)]


# ─── «Почему так» для ИИ ──────────────────────────────────────────────────────

def _vs_typical(r: float) -> tuple[str, int]:
    n = round(abs(r - 1) * 100)
    return ("больше" if r > 1 else "меньше"), n


def why_sentences(rating: dict) -> list[str]:
    """4 предложения «почему так» из factors[] рейтинга (раздел 2 спецификации), по-русски."""
    f = {x["key"]: x["ratio_to_median"] for x in rating.get("factors", [])}
    out = []
    r = f.get("severity", 1.0)
    if r > 1.05:
        out.append(f"Происшествия тяжелее, чем у типичной организации, на {round((r - 1) * 100)} %")
    elif r < 0.95:
        out.append(f"Происшествия легче, чем у типичной организации, на {round((1 - r) * 100)} %")
    else:
        out.append("Тяжесть происшествий — как у типичной организации")
    word, n = _vs_typical(f.get("violations", 1.0))
    out.append(f"Замечаний на проверках на {n} % {word}, чем у типичной организации")
    share = rating.get("overdue_share") or 0
    if share > 0:
        out.append(f"Каждое {max(1, round(1 / share))}-е замечание не исправлено в срок")
    else:
        out.append("Все замечания исправлены в срок")
    t = rating.get("violations_trend_pct") or 0
    if t >= 90:
        out.append("За 3 месяца замечаний стало почти вдвое больше")
    elif t > 0:
        out.append(f"За 3 месяца замечаний стало больше на {t} %")
    elif t < 0:
        out.append(f"За 3 месяца замечаний стало меньше на {abs(t)} %")
    else:
        out.append("За 3 месяца число замечаний не изменилось")
    return out


def rating_line(rating: dict, lang: str = "ru") -> str:
    """Строка рейтинга для промпта: уровень словами, без «индекса»."""
    return (f"{rating['org_name']}: уровень опасности «{level_word(rating['level'], 'ru')}»; "
            f"за 12 мес. происшествий {rating['total_incidents']}, замечаний {rating['total_violations']}, "
            f"не исправлено в срок {rating['overdue_count']}; " + "; ".join(why_sentences(rating)).lower())


# ─── Организация по названию в тексте ─────────────────────────────────────────

def _name_pattern(name: str) -> re.Pattern:
    """Название → регэксп, терпимый к падежным окончаниям: «Основное производство» найдёт
    «Основного производства», «ТрансНефть» — «ТрансНефти», «НефтеМонтаж» — «НефтеМонтажда»."""
    words = [w for w in re.split(r"\s+", name.strip()) if w]
    parts = []
    for w in words:
        stem = w[:max(4, len(w) - 2)] if len(w) > 4 else w
        parts.append(re.escape(stem) + r"\w*")
    return re.compile(r"(?<!\w)" + r"[\s«»\"]+".join(parts), re.IGNORECASE)


def match_org(texts: Iterable[Optional[str]], orgs: Iterable[dict]) -> Optional[dict]:
    """Первая организация, чьё название встречается в текстах (по порядку текстов). None — не узнали."""
    orgs = [o for o in orgs if o.get("org_name") and len(str(o["org_name"])) >= 2]
    patterns = [(o, _name_pattern(str(o["org_name"]))) for o in orgs]
    for text in texts:
        if not text:
            continue
        hits = [(m.start(), o) for o, p in patterns for m in [p.search(str(text))] if m]
        if hits:
            hits.sort(key=lambda h: h[0])
            return {"org_id": hits[0][1]["org_id"], "org_name": hits[0][1]["org_name"]}
    return None

"""
Сводка для главной страницы одним запросом: итоги за 12 месяцев, прогноз, уровни организаций,
«что сделать сегодня» (сигналы), хорошие новости, новые происшествия, счётчик мер.

Окно 12 месяцев — то же, что у рейтинга организаций (ml.risk_scorer): до последней даты
в происшествиях или проверках. Все цифры — из существующих расчётов, здесь только сборка.
"""
from __future__ import annotations

import logging

import pandas as pd
from fastapi import APIRouter, Query

import data_loader
import insights
import measures_store
from ai_text import norm_lang
from ml.alerts import get_alerts
from ml.predictor import predict
from ml.risk_scorer import org_ratings
from routers.incidents import query_incidents

log = logging.getLogger(__name__)

router = APIRouter(prefix="/api/summary", tags=["summary"])

LEVEL_CODES = ("critical", "high", "medium", "low")


def pct_change(cur: int, prev: int) -> int | None:
    return round((cur - prev) / prev * 100) if prev else None


def window(inc: pd.DataFrame, aud: pd.DataFrame) -> tuple[pd.Timestamp, pd.Timestamp]:
    """(начало, конец] окна «последние 12 месяцев», как у рейтинга."""
    end = data_loader.data_end(inc, aud)
    return end - pd.DateOffset(months=12), end


def last_full_month(end: pd.Timestamp) -> pd.Period:
    p = end.to_period("M")
    return p if end.day == end.days_in_month else p - 1


def forecast_3m() -> dict | None:
    try:
        f = predict(horizon_months=3)
    except Exception as e:  # прогноз не должен ронять сводку
        log.warning("summary forecast failed: %s", e)
        return None
    s = f["summary"]
    months = [r["date"] for r in f["series"] if r["is_forecast"]]
    return {
        "expected": int(round(s["total_predicted"])),
        "low": int(round(s["total_lower"])),
        "high": int(round(s["total_upper"])),
        "period": {"from": months[0], "to": months[-1]} if months else None,
    }


@router.get("")
def summary(lang: str = Query("ru")):
    lang = norm_lang(lang)
    inc = data_loader.load_incidents()  # с симулированными — как рейтинг и список происшествий
    aud = data_loader.load_korgau()
    start, end = window(inc, aud)
    prev_start = start - pd.DateOffset(months=12)

    cur = inc[(inc["date"] > start) & (inc["date"] <= end)]
    prev = inc[(inc["date"] > prev_start) & (inc["date"] <= start)]
    viol = aud[aud["obs_type"] == "Нарушение"]
    v12 = viol[(viol["date"] > start) & (viol["date"] <= end)]

    # Последние 3 полных месяца против предыдущих 3
    lf = last_full_month(end)
    months = inc["date"].dt.to_period("M")
    last3 = int(((months >= lf - 2) & (months <= lf)).sum())
    prev3 = int(((months >= lf - 5) & (months <= lf - 3)).sum())

    ratings = org_ratings()
    alerts = get_alerts()
    measures = measures_store.all_measures()
    trend = {r["org_id"]: r["violations_trend_pct"] for r in ratings}

    levels_count = {code: 0 for code in LEVEL_CODES}
    for r in ratings:
        levels_count[r["level"]] = levels_count.get(r["level"], 0) + 1

    m_sum = measures_store.summarize(measures)
    return {
        "period": {"from": start.strftime("%Y-%m-%d"), "to": end.strftime("%Y-%m-%d")},
        "data_end": end.strftime("%Y-%m-%d"),
        "incidents_12m": int(len(cur)),
        "incidents_prev_12m": int(len(prev)),
        "change_pct": pct_change(len(cur), len(prev)),
        "accidents_12m": int((cur["type"] == insights.ACCIDENT_TYPE).sum()),
        "accidents_prev_12m": int((prev["type"] == insights.ACCIDENT_TYPE).sum()),
        "near_miss_12m": int((cur["type"] == insights.NEAR_MISS_TYPE).sum()),
        "violations_12m": int(len(v12)),
        "overdue_12m": int((v12["resolved"] == "Просрочено").sum()),
        "last_3m_vs_prev_3m_pct": pct_change(last3, prev3),
        "last_3m": {"from": str(lf - 2), "to": str(lf), "incidents": last3, "prev_incidents": prev3},
        "forecast_3m": forecast_3m(),
        "orgs": [{k: r[k] for k in ("org_id", "org_name", "level", "risk_index", "total_incidents",
                                    "total_violations", "violations_trend_pct")} for r in ratings],
        "levels_count": levels_count,
        "todo": insights.todo_items(alerts, measures, lang),
        # Улучшение к прошлому году не показываем, если за 3 месяца замечаний стало больше —
        # иначе на одном экране «−40 % к году» и «+60 % за 3 мес.»
        "good_news": [{"org_id": a["org_id"], "org_name": a["org_name"], "params": a["params"]}
                      for a in alerts if a["rule"] == "improvement" and trend.get(a["org_id"], 0) <= 0],
        "recent_incidents": query_incidents(limit=5)["items"],
        "measures": {"open": m_sum["open"], "overdue": m_sum["overdue"]},
    }

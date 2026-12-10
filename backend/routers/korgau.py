from __future__ import annotations

from datetime import timedelta

import pandas as pd
from fastapi import APIRouter, Query, HTTPException

from ml.alerts import get_alerts
from ml.risk_scorer import org_ratings, correlation_analysis, SEVERITY_WEIGHTS
import data_loader

router = APIRouter(prefix="/api/korgau", tags=["korgau"])


def _load() -> pd.DataFrame:
    return data_loader.load_korgau()


@router.get("/alerts")
def alerts():
    return {"alerts": get_alerts()}


@router.get("/ratings")
def ratings():
    return {"ratings": org_ratings()}


@router.get("/correlation")
def correlation():
    return correlation_analysis()


# Предложный падеж: «рост нарушений в феврале–марте 2025».
MONTHS_RU_LOC = ["январе", "феврале", "марте", "апреле", "мае", "июне", "июле", "августе",
                 "сентябре", "октябре", "ноябре", "декабре"]


def _period_label(a: pd.Period, b: pd.Period) -> str:
    """«феврале–марте 2025» или «декабре 2025 – январе 2026»."""
    ma, mb = MONTHS_RU_LOC[a.month - 1], MONTHS_RU_LOC[b.month - 1]
    if a == b:
        return f"{ma} {a.year}"
    if a.year == b.year:
        return f"{ma}–{mb} {a.year}"
    return f"{ma} {a.year} – {mb} {b.year}"


@router.get("/leading-indicator")
def leading_indicator(max_lag: int = Query(6, ge=1, le=12)):
    """
    Опережающий индикатор: на сколько месяцев рост нарушений в аудитах опережает рост
    происшествий на текущих данных. Считается помесячно по полным месяцам: корреляция
    нарушений в месяц t с происшествиями в месяц t+lag, lag = 1..max_lag.
    Плюс самый заметный эпизод: где нарушения выросли сильнее всего и что было через lag.
    """
    inc = data_loader.load_incidents(with_simulated=False)
    aud = _load()
    viol = aud[aud["obs_type"] == "Нарушение"] if len(aud) else aud
    if inc.empty or viol.empty:
        return {"available": False, "reason": "Нужны и происшествия, и поведенческие аудиты"}

    last_full = (pd.Timestamp.today().to_period("M") - 1)
    i = inc["date"].dt.to_period("M").value_counts()
    v = viol["date"].dt.to_period("M").value_counts()
    start = max(i.index.min(), v.index.min())
    end = min(i.index.max(), v.index.max(), last_full)
    months = pd.period_range(start, end, freq="M")
    if len(months) < max_lag + 6:
        return {"available": False, "reason": f"Мало истории: {len(months)} мес., нужно от {max_lag + 6}"}
    i = i.reindex(months, fill_value=0).astype(float)
    v = v.reindex(months, fill_value=0).astype(float)

    best = None
    for lag in range(1, max_lag + 1):
        r = v.iloc[:-lag].reset_index(drop=True).corr(i.iloc[lag:].reset_index(drop=True))
        if pd.notna(r) and (best is None or r > best[1]):
            best = (lag, float(r))
    if best is None:
        return {"available": False, "reason": "Недостаточно вариации в данных"}
    lag, r = best
    strength = "сильная" if r >= 0.5 else "умеренная" if r >= 0.3 else "слабая"
    strength_code = "strong" if r >= 0.5 else "moderate" if r >= 0.3 else "weak"

    # Эпизод: двухмесячный рост нарушений к предыдущим двум месяцам → происшествия через lag.
    v2 = v.rolling(2).sum()
    growth = (v2 - v2.shift(2)) / v2.shift(2).replace(0, pd.NA)
    growth = growth.iloc[: len(growth) - lag]
    episode = None
    if growth.notna().any():
        peak = growth.astype(float).idxmax()
        pos = months.get_loc(peak)
        inc_from, inc_to = pos - 1 + lag, min(pos + lag, len(months) - 1)
        base = i.iloc[max(0, inc_from - 2):inc_from].mean() if inc_from > 0 else i.mean()
        episode = {
            "violations_period": _period_label(months[pos - 1], months[pos]),
            "violations_growth_pct": round(float(growth[peak]) * 100),
            "incidents_period": _period_label(months[inc_from], months[inc_to]),
            "incidents_delta": int(round(i.iloc[inc_from:inc_to + 1].sum() - base * (inc_to - inc_from + 1))),
            # Те же периоды кодами YYYY-MM — интерфейс сам подписывает их на нужном языке
            "violations_from": str(months[pos - 1]), "violations_to": str(months[pos]),
            "incidents_from": str(months[inc_from]), "incidents_to": str(months[inc_to]),
        }
    return {
        "available": True,
        "lag_months": lag,
        "correlation": round(r, 2),
        "strength": strength,
        "strength_code": strength_code,
        "months_analyzed": len(months),
        "episode": episode,
    }


@router.get("/passport/{org_id}")
def org_passport(org_id: str):
    """Организационный паспорт риска: сводка для инспектора HSE."""
    inc_df = data_loader.load_incidents(with_simulated=False)
    korgau_df = data_loader.load_korgau()

    org_inc = inc_df[inc_df["org_id"] == org_id]
    if org_inc.empty:
        raise HTTPException(status_code=404, detail="Организация не найдена")

    org_name = org_inc["org_name"].iloc[0]
    ref_date = inc_df["date"].max()

    # Тренд за 3 месяца
    m3_start = ref_date - timedelta(days=90)
    m6_start = ref_date - timedelta(days=180)
    inc_last3 = org_inc[org_inc["date"] >= m3_start]
    inc_prev3 = org_inc[(org_inc["date"] >= m6_start) & (org_inc["date"] < m3_start)]
    trend_pct = (
        round((len(inc_last3) - len(inc_prev3)) / len(inc_prev3) * 100)
        if len(inc_prev3) > 0 else None
    )

    # Прогноз: линейная экстраполяция на следующие 30 дней
    monthly = (
        org_inc.resample("MS", on="date").size().reset_index(name="count")
    )
    forecast_30d = round(monthly["count"].tail(3).mean()) if len(monthly) >= 3 else None

    # Топ-3 нарушения по Коргау
    org_viol = korgau_df[
        (korgau_df["org_id"] == org_id) & (korgau_df["obs_type"] == "Нарушение")
    ]
    top_violations = org_viol["category"].value_counts().head(3).to_dict()

    # Неустранённые нарушения за последние 30 дней
    recent_viol = org_viol[org_viol["date"] >= ref_date - timedelta(days=30)]
    unresolved_recent = int(
        (recent_viol["resolved"].isin([False, "Не устранено", 0, "0"])).sum()
    )

    # Индекс риска этой организации
    ratings = org_ratings()
    org_rating = next((r for r in ratings if r["org_id"] == org_id), None)
    risk_index = org_rating["risk_index"] if org_rating else None
    risk_level = org_rating["risk_level"] if org_rating else "—"

    # Рекомендации (2 конкретных действия)
    recommendations = []
    if unresolved_recent > 0:
        recommendations.append(f"Устранить {unresolved_recent} нарушений, зафиксированных за последние 30 дней")
    if top_violations:
        top_cat = list(top_violations.keys())[0]
        recommendations.append(f"Провести целевой инструктаж по теме «{top_cat}» — наиболее частое нарушение")
    if not recommendations:
        recommendations.append("Поддерживать текущий уровень соблюдения HSE-требований")

    return {
        "org_id": org_id,
        "org_name": org_name,
        "risk_index": risk_index,
        "risk_level": str(risk_level),
        "total_incidents": len(org_inc),
        "incidents_last_3m": len(inc_last3),
        "trend_pct": trend_pct,
        "forecast_next_30d": forecast_30d,
        "total_violations": len(org_viol),
        "unresolved_recent": unresolved_recent,
        "top_violations": top_violations,
        "recommendations": recommendations,
    }


@router.get("/stats")
def stats(
    date_from: str = Query(None),
    date_to: str = Query(None),
    org_id: str = Query(None),
):
    df = _load()

    if date_from:
        df = df[df["date"] >= pd.to_datetime(date_from)]
    if date_to:
        df = df[df["date"] <= pd.to_datetime(date_to)]
    if org_id:
        df = df[df["org_id"] == org_id]

    violations = df[df["obs_type"] == "Нарушение"]
    good = df[df["obs_type"] == "Хорошая практика"]
    proposals = df[df["obs_type"] == "Предложение"]

    # Разбиваем многокатегорийные строки (реальные данные) и берём топ-10
    split_cats = (
        violations["category"]
        .dropna()
        .str.split(",")
        .explode()
        .str.strip()
        .loc[lambda s: s != ""]
    )
    by_category = split_cats.value_counts().head(10).to_dict()
    by_org = violations["org_name"].value_counts().head(7).to_dict()

    resolution = violations["resolved"].value_counts().to_dict()

    monthly = (
        violations.resample("MS", on="date")
        .size()
        .reset_index(name="count")
    )
    monthly_series = [
        {"month": r["date"].strftime("%Y-%m"), "count": r["count"]}
        for _, r in monthly.iterrows()
    ]

    return {
        "total_observations": len(df),
        "total_violations": len(violations),
        "total_good_practices": len(good),
        "total_proposals": len(proposals),
        "by_category": by_category,
        "by_org": by_org,
        "resolution_status": resolution,
        "monthly_series": monthly_series,
    }

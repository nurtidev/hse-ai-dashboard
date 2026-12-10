"""
Risk Scoring — расчёт индекса риска для каждой организации и локации.
Учитывает: тяжесть происшествий, нарушения на поведенческих аудитах, просрочки устранения, динамику.
"""
from __future__ import annotations

import pandas as pd
import numpy as np
import data_loader

# Веса тяжести по типу инцидента
SEVERITY_WEIGHTS = {
    "НС (несчастный случай)": 10,
    "Авария оборудования": 7,
    "Пожар/Возгорание": 7,
    "ДТП": 6,
    "Экологическое нарушение": 6,
    "Опасная ситуация": 4,
    "Near-miss": 3,
    "Микротравма": 2,
    "Ухудшение здоровья": 2,
}


def _load() -> tuple[pd.DataFrame, pd.DataFrame]:
    return data_loader.load_incidents(), data_loader.load_korgau()


def top_risk_zones(n: int = 5) -> list[dict]:
    """Топ-N зон риска (организация + локация)."""
    inc, korgau = _load()

    # Последний год
    cutoff = inc["date"].max() - pd.DateOffset(years=1)
    recent = inc[inc["date"] >= cutoff].copy()

    recent["severity"] = recent["type"].map(SEVERITY_WEIGHTS).fillna(1)
    scores = (
        recent.groupby(["org_name", "location"])
        .agg(
            incident_count=("id", "count"),
            severity_score=("severity", "sum"),
        )
        .reset_index()
    )
    scores["risk_index"] = (
        scores["severity_score"] / scores["severity_score"].max() * 100
    ).round(1)
    scores = scores.sort_values("risk_index", ascending=False).head(n)

    return scores.to_dict(orient="records")


# Уровни риска: код для интерфейса и подпись по-русски
RISK_LEVELS = [  # (нижняя граница индекса, код, подпись)
    (80, "critical", "Критический"),
    (60, "high", "Высокий"),
    (40, "medium", "Средний"),
    (0, "low", "Низкий"),
]

# Веса факторов индекса риска (сумма = 1)
RISK_FACTORS = [
    ("severity", "Тяжесть происшествий за 12 мес.", 0.45),
    ("violations", "Нарушения на аудитах за 12 мес.", 0.25),
    ("overdue", "Доля просроченных устранений", 0.15),
    ("trend", "Рост нарушений за последние 3 мес.", 0.15),
]


def risk_level(index: float) -> tuple[str, str]:
    """Индекс 0–100 → (код уровня, подпись)."""
    for floor, code, label in RISK_LEVELS:
        if index >= floor:
            return code, label
    return "low", "Низкий"


def _ratio_to_median(series: pd.Series) -> pd.Series:
    med = series.median()
    if not med or med <= 0:
        med = series.mean() or 1.0
    return series / med


def org_ratings() -> list[dict]:
    """
    Рейтинг организаций по индексу риска (0–100, выше = хуже), окно — последние 12 месяцев.

    Каждый фактор сравнивается с медианой по предприятию: организация «как все» получает 50,
    вдвое хуже медианы по всем факторам — 100. Так индекс различает организации и не
    зашкаливает у всех сразу, как при нормировке на худшую.
    """
    inc, korgau = _load()
    end = max(inc["date"].max(), korgau["date"].max()) if len(korgau) else inc["date"].max()
    c12 = end - pd.DateOffset(months=12)
    c3 = end - pd.DateOffset(months=3)
    c6 = end - pd.DateOffset(months=6)

    orgs = (
        pd.concat([inc[["org_id", "org_name"]], korgau[["org_id", "org_name"]]])
        .dropna().drop_duplicates("org_id").set_index("org_id")["org_name"]
    )
    orgs = orgs[orgs.astype(str).str.len() >= 2]

    recent = inc[inc["date"] > c12].copy()
    recent["severity"] = recent["type"].map(SEVERITY_WEIGHTS).fillna(1)
    viol = korgau[korgau["obs_type"] == "Нарушение"]
    v12 = viol[viol["date"] > c12]

    df = pd.DataFrame(index=orgs.index)
    df["org_name"] = orgs
    df["incidents"] = recent.groupby("org_id").size()
    df["severity_sum"] = recent.groupby("org_id")["severity"].sum()
    df["violations"] = v12.groupby("org_id").size()
    df["overdue_count"] = v12[v12["resolved"] == "Просрочено"].groupby("org_id").size()
    df["v_last3"] = viol[viol["date"] > c3].groupby("org_id").size()
    df["v_prev3"] = viol[(viol["date"] > c6) & (viol["date"] <= c3)].groupby("org_id").size()
    df = df.fillna({"incidents": 0, "severity_sum": 0, "violations": 0,
                    "overdue_count": 0, "v_last3": 0, "v_prev3": 0})
    df["overdue_share"] = (df["overdue_count"] / df["violations"].where(df["violations"] > 0)).fillna(0)
    df["trend"] = (df["v_last3"] + 1) / (df["v_prev3"] + 1)

    raw = {"severity": "severity_sum", "violations": "violations",
           "overdue": "overdue_share", "trend": "trend"}
    ratios = {k: _ratio_to_median(df[col]) for k, col in raw.items()}
    weighted = sum(ratios[k] * w for k, _, w in RISK_FACTORS)
    df["risk_index"] = (weighted * 50).clip(0, 100).round(1)

    result = []
    for org_id, r in df.sort_values("risk_index", ascending=False).iterrows():
        code, label = risk_level(float(r["risk_index"]))
        factors = []
        for k, title, w in RISK_FACTORS:
            ratio = float(ratios[k][org_id])
            factors.append({
                "key": k, "label": title, "weight": w,
                "ratio_to_median": round(ratio, 2),
                "contribution": round(ratio * w * 50, 1),
            })
        result.append({
            "org_id": org_id,
            "org_name": r["org_name"],
            "total_incidents": int(r["incidents"]),
            "total_violations": int(r["violations"]),
            "overdue_count": int(r["overdue_count"]),
            "overdue_share": round(float(r["overdue_share"]), 3),
            "violations_trend_pct": round((float(r["trend"]) - 1) * 100),
            "risk_index": float(r["risk_index"]),
            "risk_level": label,
            "level": code,
            "factors": factors,
            "window": "12m",
        })
    return result


def correlation_analysis() -> dict:
    """
    Корреляция: нарушения в Карте Коргау → инциденты через 1–4 недели.
    """
    inc, korgau = _load()

    violations = korgau[korgau["obs_type"] == "Нарушение"].copy()
    violations["week"] = violations["date"].dt.to_period("W")
    inc["week"] = inc["date"].dt.to_period("W")

    weekly_viol = violations.groupby("week").size().reset_index(name="violations")
    weekly_inc = inc.groupby("week").size().reset_index(name="incidents")

    merged = weekly_viol.merge(weekly_inc, on="week", how="inner")
    corr = merged["violations"].corr(merged["incidents"])

    return {
        "correlation": round(float(corr), 3),
        "interpretation": (
            "Сильная связь" if abs(corr) > 0.6
            else "Умеренная связь" if abs(corr) > 0.3
            else "Слабая связь"
        ),
        "weekly_data": [
            {"week": str(r["week"]), "violations": r["violations"], "incidents": r["incidents"]}
            for _, r in merged.tail(52).iterrows()
        ],
    }

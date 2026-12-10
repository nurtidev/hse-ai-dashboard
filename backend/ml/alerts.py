"""
Алерты по поведенческим аудитам (картам наблюдений).
Уровень алерта — срочность сигнала: CRITICAL / HIGH / MEDIUM / LOW.
Это не то же самое, что уровень риска организации (ml.risk_scorer): он отдаётся рядом
в поле org_risk_level, чтобы интерфейс показывал оба и не противоречил рейтингу.
"""
from __future__ import annotations

from datetime import datetime, timedelta

import pandas as pd
import data_loader

ALERT_COLORS = {
    "CRITICAL": "#EF4444",
    "HIGH": "#F97316",
    "MEDIUM": "#EAB308",
    "LOW": "#22C55E",
}

ALERT_LABELS = {
    "CRITICAL": "Критический",
    "HIGH": "Высокий",
    "MEDIUM": "Средний",
    "LOW": "Низкий",
}


def plural(n: int, one: str, few: str, many: str) -> str:
    n = abs(int(n))
    if n % 10 == 1 and n % 100 != 11:
        return one
    if 2 <= n % 10 <= 4 and not 12 <= n % 100 <= 14:
        return few
    return many


def _load() -> pd.DataFrame:
    df = data_loader.load_korgau()
    return df[df["obs_type"] == "Нарушение"].copy()


def _format_evidence(rows: pd.DataFrame, limit: int = 5) -> list[dict]:
    """Форматирует список наблюдений-доказательств для алерта."""
    result = []
    for _, r in rows.head(limit).iterrows():
        result.append({
            "date": r["date"].strftime("%d.%m.%Y"),
            "category": r["category"],
            "resolved": r["resolved"] == "Устранено",
            "status": r["resolved"],
        })
    return result


def get_alerts(reference_date: datetime | None = None) -> list[dict]:
    """
    Генерирует список активных алертов на указанную дату.
    По умолчанию — последняя дата в данных.
    """
    df = _load()

    if reference_date is None:
        reference_date = df["date"].max().to_pydatetime()

    alerts = []

    # --- Правило 1: CRITICAL — нарушений за 30 дней вдвое больше собственной нормы организации ---
    window_30 = df[df["date"] >= reference_date - timedelta(days=30)]
    base_from = reference_date - timedelta(days=30 + 365)
    baseline_df = df[(df["date"] >= base_from) & (df["date"] < reference_date - timedelta(days=30))]
    baseline = baseline_df.groupby("org_id").size() / 12  # среднемесячно за прошлый год
    counts_30 = window_30.groupby("org_id").agg(
        org_name=("org_name", "first"),
        count=("id", "count"),
    ).reset_index()
    for _, row in counts_30.iterrows():
        norm = float(baseline.get(row["org_id"], 0))
        if row["count"] < 5 or row["count"] < norm * 2:
            continue
        org_violations = (
            window_30[window_30["org_id"] == row["org_id"]]
            .sort_values("date", ascending=False)
        )
        unresolved = int((org_violations["resolved"] != "Устранено").sum())
        evidence = _format_evidence(org_violations)
        alerts.append({
            "level": "CRITICAL",
            "label": ALERT_LABELS["CRITICAL"],
            "color": ALERT_COLORS["CRITICAL"],
            "org_id": row["org_id"],
            "org_name": row["org_name"],
            "message": (f"{row['count']} {plural(row['count'], 'нарушение', 'нарушения', 'нарушений')} за 30 дней — "
                        f"в {row['count'] / norm:.1f} раза больше обычного ({norm:.1f} в месяц)" if norm else
                        f"{row['count']} нарушений за 30 дней при отсутствии нарушений в прошлом году"),
            "count": int(row["count"]),
            "unresolved_count": unresolved,
            "evidence": evidence,
            "recommended_action": "Назначить внеплановую проверку организации в течение 3 рабочих дней",
            "rule": "spike",
            "params": {"count": int(row["count"]), "norm_per_month": round(norm, 1),
                       "ratio": round(row["count"] / norm, 1) if norm else None},
        })

    # --- Правило 2: HIGH — один тип нарушения повторяется >3 раз за 30 дней ---
    repeat = (
        window_30.groupby(["org_id", "org_name", "category"])
        .size()
        .reset_index(name="count")
    )
    for _, row in repeat[repeat["count"] >= 3].iterrows():
        if not any(
            a["org_id"] == row["org_id"] and a["level"] == "CRITICAL" for a in alerts
        ):
            cat_violations = (
                window_30[
                    (window_30["org_id"] == row["org_id"]) &
                    (window_30["category"] == row["category"])
                ]
                .sort_values("date", ascending=False)
            )
            unresolved = int((cat_violations["resolved"] != "Устранено").sum())
            evidence = _format_evidence(cat_violations)
            alerts.append({
                "level": "HIGH",
                "label": ALERT_LABELS["HIGH"],
                "color": ALERT_COLORS["HIGH"],
                "org_id": row["org_id"],
                "org_name": row["org_name"],
                "message": f"Нарушения «{row['category']}» повторились {row['count']} {plural(row['count'], 'раз', 'раза', 'раз')} за 30 дней",
                "count": int(row["count"]),
                "unresolved_count": unresolved,
                "evidence": evidence,
                "recommended_action": f"Провести целевой инструктаж по теме «{row['category']}» до конца недели. Обязательный контроль устранения.",
                "rule": "repeat",
                "params": {"category": row["category"], "count": int(row["count"]), "days": 30},
            })

    # --- Правило 3: MEDIUM — рост нарушений >15% к прошлому году ---
    this_year_start = reference_date - timedelta(days=30)
    last_year_start = this_year_start - timedelta(days=365)
    last_year_end = reference_date - timedelta(days=365)

    current = df[df["date"] >= this_year_start].groupby("org_id").size()
    previous = df[
        (df["date"] >= last_year_start) & (df["date"] <= last_year_end)
    ].groupby("org_id").size()

    for org_id in current.index:
        if org_id in previous.index and previous[org_id] > 0:
            growth = (current[org_id] - previous[org_id]) / previous[org_id]
            if growth > 0.15 and current[org_id] >= 5:
                org_name = df[df["org_id"] == org_id]["org_name"].iloc[0]
                if not any(a["org_id"] == org_id for a in alerts):
                    alerts.append({
                        "level": "MEDIUM",
                        "label": ALERT_LABELS["MEDIUM"],
                        "color": ALERT_COLORS["MEDIUM"],
                        "org_id": org_id,
                        "org_name": org_name,
                        "message": f"Рост нарушений +{round(growth * 100)}% к аналогичному периоду прошлого года",
                        "count": int(current[org_id]),
                        "unresolved_count": None,
                        "evidence": [],
                        "recommended_action": "Усилить плановый аудит: увеличить частоту проверок на ближайшие 30 дней",
                        "rule": "growth_yoy",
                        "params": {"growth_pct": round(growth * 100), "count": int(current[org_id]),
                                   "previous": int(previous[org_id])},
                    })

    # --- Правило 4: LOW — улучшение показателей ---
    for org_id in previous.index:
        if org_id in current.index and previous[org_id] > 0:
            growth = (current[org_id] - previous[org_id]) / previous[org_id]
            if growth < -0.20 and previous[org_id] >= 5:
                org_name = df[df["org_id"] == org_id]["org_name"].iloc[0]
                if not any(a["org_id"] == org_id for a in alerts):
                    alerts.append({
                        "level": "LOW",
                        "label": ALERT_LABELS["LOW"],
                        "color": ALERT_COLORS["LOW"],
                        "org_id": org_id,
                        "org_name": org_name,
                        "message": f"Снижение нарушений на {abs(round(growth * 100))}% — положительная динамика",
                        "count": int(current[org_id]),
                        "unresolved_count": None,
                        "evidence": [],
                        "recommended_action": "Задокументировать лучшие практики и поделиться с другими организациями",
                        "rule": "improvement",
                        "params": {"decline_pct": abs(round(growth * 100)), "count": int(current[org_id]),
                                   "previous": int(previous[org_id])},
                    })

    # Сортировка по уровню критичности
    order = {"CRITICAL": 0, "HIGH": 1, "MEDIUM": 2, "LOW": 3}
    alerts.sort(key=lambda a: order[a["level"]])

    from ml.risk_scorer import org_ratings  # локальный импорт: risk_scorer грузит те же данные
    levels = {r["org_id"]: (r["level"], r["risk_level"], r["risk_index"]) for r in org_ratings()}
    for a in alerts:
        a["level_code"] = a["level"].lower()
        code, label, idx = levels.get(a["org_id"], (None, None, None))
        a["org_risk_level"] = code
        a["org_risk_label"] = label
        a["org_risk_index"] = idx
    return alerts

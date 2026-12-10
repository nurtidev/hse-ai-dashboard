"""
Эффект от внедрения: сценарный расчёт на фактических данных предприятия.

Честная модель без «волшебных» констант:
  база      = происшествия за последние 12 месяцев по типам (факт из данных);
  сценарий  = снижение частоты на X% (по умолчанию консервативный, средний и оптимистичный);
  стоимость = ориентировочная стоимость одного происшествия по типу — допущение,
              которое предприятие заменяет своими цифрами;
  косвенные потери учитываются только для несчастных случаев (×2 к прямым).
Никаких фиксированных «штрафов/расследований», окупаемости и курсов валют: их нельзя
вывести из данных.
"""
from __future__ import annotations

import pandas as pd
from fastapi import APIRouter, Query

from ml.predictor import predict
import data_loader

router = APIRouter(prefix="/api/kpi", tags=["kpi"])

# Ориентировочная прямая стоимость одного происшествия, ₸ (допущение, настраивается предприятием)
COST_PER_INCIDENT = {
    "НС (несчастный случай)": 5_000_000,
    "Авария оборудования": 3_000_000,
    "Пожар/Возгорание": 3_000_000,
    "ДТП": 2_500_000,
    "Экологическое нарушение": 2_000_000,
    "Опасная ситуация": 500_000,
    "Near-miss": 300_000,
    "Микротравма": 200_000,
    "Ухудшение здоровья": 200_000,
}
DEFAULT_COST = 300_000

# Косвенные потери (простой, компенсации, расследование) — только для несчастных случаев
INDIRECT_MULTIPLIER = {"НС (несчастный случай)": 2.0}
SERIOUS_TYPES = {"НС (несчастный случай)"}

SCENARIOS = [("conservative", "Консервативный", 10), ("base", "Базовый", 20), ("optimistic", "Оптимистичный", 30)]

ASSUMPTION_KEYS = ["base", "scenario", "cost", "indirect", "excluded"]
ASSUMPTIONS = [
    "База — фактические происшествия за последние 12 месяцев из данных предприятия.",
    "Снижение частоты задаётся сценарием; это допущение, а не гарантия.",
    "Стоимость одного происшествия по типу — ориентир; предприятие заменяет её своими данными.",
    "Косвенные потери (простой, компенсации, расследование) учтены только для несчастных случаев: ×2 к прямым.",
    "Штрафы, страховые взносы и репутационные потери не учитываются — оценка снизу.",
]


def _calc(by_type: dict[str, int], reduction: float) -> dict:
    rows, direct, indirect, prevented, prevented_serious = [], 0.0, 0.0, 0.0, 0.0
    for t, n in by_type.items():
        cost = COST_PER_INCIDENT.get(t, DEFAULT_COST)
        prev = n * reduction
        d = prev * cost
        ind = d * INDIRECT_MULTIPLIER.get(t, 0.0)
        rows.append({
            "type": t,
            "incidents_12m": int(n),
            "cost_per_incident": cost,
            "prevented": round(prev, 1),
            "direct_tenge": round(d),
            "indirect_tenge": round(ind),
            "saved_tenge": round(d + ind),
        })
        direct += d
        indirect += ind
        prevented += prev
        if t in SERIOUS_TYPES:
            prevented_serious += prev
    rows.sort(key=lambda r: r["saved_tenge"], reverse=True)
    return {
        "rows": rows,
        "direct": round(direct),
        "indirect": round(indirect),
        "total": round(direct + indirect),
        "prevented": round(prevented, 1),
        "prevented_serious": round(prevented_serious, 1),
    }


@router.get("/")
def get_kpi(reduction_pct: int = Query(20, ge=1, le=60, description="Сценарий снижения частоты, %")):
    df = data_loader.load_incidents(with_simulated=False)
    aud = data_loader.load_korgau()
    # То же окно, что у рейтинга организаций: 12 мес. до последней даты в любых данных
    end = max(df["date"].max(), aud["date"].max()) if len(aud) else df["date"].max()
    start = end - pd.DateOffset(months=12)
    last12 = df[df["date"] > start]
    by_type = last12.groupby("type").size().to_dict()

    calc = _calc(by_type, reduction_pct / 100)
    forecast = predict(horizon_months=12)
    predicted = forecast["summary"]["total_predicted"]

    return {
        "period": {"from": start.strftime("%Y-%m-%d"), "to": end.strftime("%Y-%m-%d")},
        "reduction_pct": reduction_pct,
        "by_type": calc["rows"],
        "summary": {
            "incidents_12m": int(len(last12)),
            "serious_12m": int(last12["type"].isin(SERIOUS_TYPES).sum()),
            "prevented_per_year": calc["prevented"],
            "prevented_serious_per_year": calc["prevented_serious"],
            "saved_tenge_per_year": calc["total"],
            "direct_tenge": calc["direct"],
            "indirect_tenge": calc["indirect"],
            "predicted_incidents_next_year": int(round(predicted)),
        },
        "scenarios": [
            {"key": k, "label": label, "reduction_pct": pct, "saved_tenge_per_year": _calc(by_type, pct / 100)["total"],
             "prevented_per_year": _calc(by_type, pct / 100)["prevented"]}
            for k, label, pct in SCENARIOS
        ],
        "assumptions": ASSUMPTIONS,
        "assumption_keys": ASSUMPTION_KEYS,
    }

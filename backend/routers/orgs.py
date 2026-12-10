"""
Организации: список по уровню опасности и страница одной организации.
Рейтинг и сигналы — из ml.risk_scorer и ml.alerts, окно 12 месяцев — как у рейтинга.
"""
from __future__ import annotations

from collections import Counter

import pandas as pd
from fastapi import APIRouter, HTTPException, Query

import data_loader
import insights
import measures_store
from ai_text import norm_lang
from ml.alerts import get_alerts
from ml.risk_scorer import org_ratings
from routers.summary import window

router = APIRouter(prefix="/api/orgs", tags=["orgs"])

EVENTS_DAYS = 90


def _open_measures_by_org() -> Counter:
    return Counter(m["org_id"] for m in measures_store.all_measures() if m["status"] != "done" and m.get("org_id"))


@router.get("")
def list_orgs():
    open_by_org = _open_measures_by_org()
    return {"orgs": [{**r, "rank": i + 1, "measures_open": open_by_org.get(r["org_id"], 0)}
                     for i, r in enumerate(org_ratings())]}


@router.get("/{org_id}")
def get_org(org_id: str, lang: str = Query("ru")):
    lang = norm_lang(lang)
    ratings = org_ratings()
    idx = next((i for i, r in enumerate(ratings) if r["org_id"] == org_id), None)
    if idx is None:
        raise HTTPException(status_code=404, detail="Организация не найдена")
    rating = ratings[idx]

    inc = data_loader.load_incidents()
    aud = data_loader.load_korgau()
    start, end = window(inc, aud)
    o_inc = inc[inc["org_id"] == org_id]
    o_viol = aud[(aud["org_id"] == org_id) & (aud["obs_type"] == "Нарушение")]

    # Помесячно: 12 календарных месяцев, последний — месяц конца данных (может быть неполным)
    end_p = end.to_period("M")
    months = pd.period_range(end_p - 11, end_p, freq="M")
    inc_m = o_inc["date"].dt.to_period("M").value_counts()
    viol_m = o_viol["date"].dt.to_period("M").value_counts()
    monthly = [{"month": str(m), "incidents": int(inc_m.get(m, 0)), "violations": int(viol_m.get(m, 0)),
                "partial": bool(m == end_p and end.day != end.days_in_month)} for m in months]

    # Лента событий за 90 дней, новые сверху
    since = end - pd.Timedelta(days=EVENTS_DAYS)
    events = []
    for _, r in o_inc[o_inc["date"] > since].iterrows():
        events.append({
            "date": r["date"].strftime("%Y-%m-%d"), "kind": "incident", "id": r["id"], "type": r["type"],
            "description": str(r.get("description", "") or ""), "serious": r["type"] in insights.SERIOUS_TYPES,
            "status": str(r.get("status", "") or ""),
        })
    for _, r in o_viol[o_viol["date"] > since].iterrows():
        events.append({
            "date": r["date"].strftime("%Y-%m-%d"), "kind": "violation", "id": r["id"], "category": r["category"],
            "description": str(r.get("description", "") or ""), "status": str(r["resolved"]),
            "resolved": r["resolved"] == "Устранено",
        })
    events.sort(key=lambda e: (e["date"], e["kind"] == "incident"), reverse=True)

    v12 = o_viol[(o_viol["date"] > start) & (o_viol["date"] <= end)]
    i12 = o_inc[(o_inc["date"] > start) & (o_inc["date"] <= end)]
    alerts = [a for a in get_alerts() if a["org_id"] == org_id]

    return {
        "rating": rating,
        "rank": idx + 1,
        "orgs_total": len(ratings),
        "period": {"from": start.strftime("%Y-%m-%d"), "to": end.strftime("%Y-%m-%d")},
        "monthly": monthly,
        "events": events,
        "top_categories": [{"category": c, "count": int(n)} for c, n in v12["category"].value_counts().head(5).items()],
        "signals": insights.todo_items(alerts, measures_store.all_measures(), lang, org_id=org_id),
        "incidents_by_type": {t: int(n) for t, n in i12["type"].value_counts().items()},
    }

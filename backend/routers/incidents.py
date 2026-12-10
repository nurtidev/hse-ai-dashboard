from __future__ import annotations

import json
import re
from datetime import timedelta

import pandas as pd
from fastapi import APIRouter, Query, HTTPException
from pydantic import BaseModel

from ml.predictor import predict
from ml.risk_scorer import top_risk_zones
import data_loader
from insights import SERIOUS_TYPES
import ai_guard
import ai_journal
from ai_text import MODEL_FAST, MODEL_SMART, STYLE_RULES, lang_rule, type_label
from anthropic_client import get_client

router = APIRouter(prefix="/api/incidents", tags=["incidents"])


class ClassifyRequest(BaseModel):
    text: str


_CLASSIFY_PROMPT = """Ты — AI-система классификации происшествий в нефтегазовой отрасли (HSE).
Проанализируй текст описания инцидента и верни JSON со следующими полями:

- type: тип инцидента (одно из: "НС (несчастный случай)", "Микротравма", "Ухудшение здоровья", "Опасная ситуация", "Near-miss", "Авария оборудования", "Экологическое нарушение", "ДТП", "Пожар/Возгорание")
- confidence: уверенность ("высокая", "средняя", "низкая")
- severity: тяжесть ("критический", "высокий", "средний", "низкий")
- clusters: список тематических кластеров из возможных ["Работа на высоте", "СИЗ", "LOTO/Изоляция энергии", "Транспорт", "Пожарная безопасность", "Химическая безопасность", "Электробезопасность", "Ручной труд", "Экология", "Оборудование"]
- cause_category: корневая причина ("нарушение процедур", "неисправность оборудования", "человеческий фактор", "недостаточный надзор", "условия среды", "иное")
- recommendation: одна конкретная превентивная мера (1-2 предложения)

Верни ТОЛЬКО валидный JSON без пояснений.

Текст происшествия:
{text}"""


@router.post("/classify")
def classify_incident(req: ClassifyRequest):
    if not req.text.strip():
        raise HTTPException(status_code=422, detail="text не может быть пустым")

    guard = ai_guard.GuardLog()
    text = ai_guard.DATA_RULE + "\n\n" + ai_guard.wrap_data(req.text, "classify", guard)
    with ai_journal.track("classify", model=MODEL_FAST, lang="ru", question=req.text) as rec:
        rec.set(model_reason="классификация — быстрая модель")
        try:
            response = get_client().messages.create(
                model=MODEL_FAST,
                max_tokens=2048,
                messages=[{"role": "user", "content": _CLASSIFY_PROMPT.format(text=text)}],
            )
        except Exception as e:
            raise HTTPException(status_code=502, detail=f"ИИ временно недоступен: {e}")
        finally:
            rec.set_injection(guard.as_dict())
        rec.add_usage(response)

    raw = response.content[0].text.strip()
    raw = re.sub(r"^```(?:json)?\s*", "", raw)
    raw = re.sub(r"\s*```$", "", raw)
    try:
        return json.loads(raw)
    except json.JSONDecodeError:
        raise HTTPException(status_code=502, detail="Не удалось разобрать ответ модели")


def _load() -> pd.DataFrame:
    return data_loader.load_incidents()


@router.get("/stats")
def get_stats(
    date_from: str = Query(None, description="YYYY-MM-DD"),
    date_to: str = Query(None, description="YYYY-MM-DD"),
    org_id: str = Query(None),
    incident_type: str = Query(None),
):
    df = _load()

    if date_from:
        df = df[df["date"] >= pd.to_datetime(date_from)]
    if date_to:
        df = df[df["date"] <= pd.to_datetime(date_to)]
    if org_id:
        df = df[df["org_id"] == org_id]
    if incident_type:
        df = df[df["type"] == incident_type]

    by_type = df["type"].value_counts().to_dict()
    by_org = df["org_name"].value_counts().head(7).to_dict()
    by_location = df["location"].value_counts().head(7).to_dict()
    by_cause = df["cause"].value_counts().head(8).to_dict() if "cause" in df else {}
    by_status = df["status"].value_counts().to_dict() if "status" in df else {}

    monthly = (
        df.resample("MS", on="date")
        .size()
        .reset_index(name="count")
    )
    monthly_series = [
        {"month": r["date"].strftime("%Y-%m"), "count": r["count"]}
        for _, r in monthly.iterrows()
    ]

    return {
        "total": len(df),
        "by_type": by_type,
        "by_org": by_org,
        "by_location": by_location,
        "by_cause": by_cause,
        "by_status": by_status,
        "monthly_series": monthly_series,
    }


def incident_item(r) -> dict:
    """Строка происшествия для списков (/list, сводка, страница организации)."""
    return {
        "id": r["id"],
        "date": r["date"].strftime("%Y-%m-%d"),
        "time": str(r.get("time", "") or ""),
        "type": r["type"],
        "serious": r["type"] in _SERIOUS_TYPES,
        "org_id": r["org_id"],
        "org_name": r["org_name"],
        "location": str(r.get("location", "") or ""),
        "description": str(r.get("description", "") or ""),
        "cause": str(r.get("cause", "") or ""),
        "status": str(r.get("status", "") or ""),
    }


def query_incidents(limit: int = 50, offset: int = 0, date_from: str | None = None, date_to: str | None = None,
                    org_id: str | None = None, incident_type: str | None = None, serious_only: bool = False,
                    q: str | None = None) -> dict:
    """Происшествия новые сверху с фильтрами; q — подстрока в описании или месте (без учёта регистра)."""
    df = _load()
    if date_from:
        df = df[df["date"] >= pd.to_datetime(date_from)]
    if date_to:
        df = df[df["date"] <= pd.to_datetime(date_to)]
    if org_id:
        df = df[df["org_id"] == org_id]
    if incident_type:
        df = df[df["type"] == incident_type]
    if serious_only:
        df = df[df["type"].isin(_SERIOUS_TYPES)]
    if q and q.strip():
        needle = q.strip().lower()
        hay = (df["description"].fillna("").astype(str) + " " + df["location"].fillna("").astype(str)).str.lower()
        df = df[hay.str.contains(needle, regex=False)]
    total = len(df)
    df = df.sort_values(["date", "time"] if "time" in df else ["date"], ascending=False).iloc[offset:offset + limit]
    return {"total": total, "offset": offset, "items": [incident_item(r) for _, r in df.iterrows()]}


@router.get("/list")
def list_incidents(
    limit: int = Query(50, ge=1, le=500),
    offset: int = Query(0, ge=0),
    date_from: str = Query(None, description="YYYY-MM-DD"),
    date_to: str = Query(None, description="YYYY-MM-DD"),
    org_id: str = Query(None),
    incident_type: str = Query(None),
    serious_only: bool = Query(False),
    q: str = Query(None, max_length=200, description="Поиск по описанию и месту"),
):
    """Последние происшествия (новые сверху) со статусом — для таблиц."""
    return query_incidents(limit=limit, offset=offset, date_from=date_from, date_to=date_to, org_id=org_id,
                           incident_type=incident_type, serious_only=serious_only, q=q)


@router.get("/predict")
def get_predict(
    horizon: int = Query(12, description="Горизонт прогноза (мес.): 3, 6 или 12"),
    incident_type: str = Query(None),
):
    if horizon not in (3, 6, 12):
        raise HTTPException(status_code=422, detail="horizon must be 3, 6 or 12")
    return predict(horizon_months=horizon, incident_type=incident_type)


@router.get("/top-risks")
def get_top_risks(n: int = Query(5, ge=1, le=10)):
    return {"zones": top_risk_zones(n=n)}


@router.get("/types")
def get_types():
    df = _load()
    return {"types": sorted(df["type"].unique().tolist())}


@router.get("/organizations")
def get_organizations():
    df = _load()
    orgs = (
        df[["org_id", "org_name"]]
        .dropna()
        .drop_duplicates(subset="org_id")
        .to_dict(orient="records")
    )
    return {"organizations": orgs}


# Типы происшествий, которые стоит расследовать (тяжёлые)
_SERIOUS_TYPES = SERIOUS_TYPES


_DEMO_IDS = {
    "demo-001-bursvc", "demo-002-azimut",
    "demo-003-stroy", "demo-004-trans", "demo-005-main",
}

@router.get("/for-investigation")
def get_for_investigation():
    """Возвращает список серьёзных инцидентов для режима 'Следователь'.
    Демо-инциденты всегда идут первыми — у них гарантированно богатый таймлайн нарушений.
    """
    df = data_loader.load_incidents(with_simulated=False)
    serious = df[df["type"].isin(_SERIOUS_TYPES)].copy()

    # Демо-инциденты — в начало списка
    demo = serious[serious["id"].isin(_DEMO_IDS)].sort_values("date", ascending=False)
    rest = serious[~serious["id"].isin(_DEMO_IDS)].sort_values("date", ascending=False).head(45)
    serious = pd.concat([demo, rest], ignore_index=True)
    result = []
    for _, row in serious.iterrows():
        desc = str(row.get("description", ""))
        result.append({
            "id": row["id"],
            "date": row["date"].strftime("%Y-%m-%d"),
            "type": row["type"],
            "org_name": row["org_name"],
            "org_id": row["org_id"],
            "location": row.get("location", ""),
            "description_short": desc[:120] + "…" if len(desc) > 120 else desc,
        })
    return {"incidents": result}


@router.get("/investigate/{incident_id}/analysis")
def investigate_analysis(incident_id: str, lang: str = Query("ru")):
    """Только вывод ИИ по происшествию (10–40 с). Пустая строка — ИИ недоступен."""
    full = investigate_incident(incident_id, lang=lang, ai=True)
    return {"ai_analysis": full["ai_analysis"]}


@router.get("/investigate/{incident_id}")
def investigate_incident(incident_id: str, lang: str = Query("ru"), ai: bool = Query(True, description="false — без вывода ИИ, ответ сразу")):
    """
    Ретроспективный анализ инцидента:
    - Детали инцидента
    - Нарушения Коргау из той же организации за 90 дней до инцидента
    - AI-объяснение паттерна
    """
    inc_df = data_loader.load_incidents(with_simulated=False)
    korgau_df = data_loader.load_korgau()

    row = inc_df[inc_df["id"] == incident_id]
    if row.empty:
        raise HTTPException(status_code=404, detail="Инцидент не найден")

    inc = row.iloc[0]
    inc_date = inc["date"]
    org_id = inc["org_id"]
    org_name = inc["org_name"]

    # Нарушения Коргау за 90 дней до инцидента в этой организации
    window_start = inc_date - timedelta(days=90)
    preceding = korgau_df[
        (korgau_df["org_id"] == org_id) &
        (korgau_df["obs_type"] == "Нарушение") &
        (korgau_df["date"] >= window_start) &
        (korgau_df["date"] < inc_date)
    ].sort_values("date")

    timeline_events = []
    for _, vrow in preceding.iterrows():
        days_before = (inc_date - vrow["date"]).days
        timeline_events.append({
            "date": vrow["date"].strftime("%Y-%m-%d"),
            "days_before": days_before,
            "event_type": "violation",
            "category": vrow["category"],
            "description": str(vrow.get("description", ""))[:100],
            "resolved": bool(vrow["resolved"] == "Устранено" or vrow["resolved"] is True or str(vrow["resolved"]) == "1"),
            "status": str(vrow["resolved"]),
        })

    # Добавляем сам инцидент в конец таймлайна
    timeline_events.append({
        "date": inc["date"].strftime("%Y-%m-%d"),
        "days_before": 0,
        "event_type": "incident",
        "category": inc["type"],
        "description": str(inc.get("description", ""))[:200],
        "resolved": False,
    })

    # Статистика
    unresolved_count = sum(1 for e in timeline_events[:-1] if not e["resolved"])
    repeat_cats = (
        preceding["category"].value_counts()
        .head(3)
        .to_dict()
    )

    # Вывод ИИ: по ai=false не ждём модель — интерфейс запросит /analysis отдельно
    ai_analysis = _generate_investigation_analysis(
        inc=inc,
        preceding_count=len(preceding),
        unresolved=unresolved_count,
        repeat_cats=repeat_cats,
        timeline_events=timeline_events[:-1],  # без самого инцидента
        lang=lang,
    ) if ai else None

    return {
        "incident": {
            "id": inc["id"],
            "date": inc["date"].strftime("%Y-%m-%d"),
            "type": inc["type"],
            "org_name": org_name,
            "location": inc.get("location", ""),
            "description": str(inc.get("description", "")),
            "cause": str(inc.get("cause", "")),
        },
        "timeline": timeline_events,
        "stats": {
            "violations_90d": len(preceding),
            "unresolved": unresolved_count,
            "repeat_categories": repeat_cats,
        },
        "ai_analysis": ai_analysis,
    }


def _generate_investigation_analysis(
    inc, preceding_count: int, unresolved: int,
    repeat_cats: dict, timeline_events: list, lang: str = "ru",
) -> str:
    if preceding_count == 0:
        if lang == "kk":
            return "Оқиғаға дейінгі 90 күнде бұл ұйымда нысандардағы тексерулерде ескертулер тіркелмеген."
        return "За 90 дней до происшествия в этой организации на проверках на объектах замечаний не зафиксировано."

    top_events = timeline_events[-5:] if len(timeline_events) >= 5 else timeline_events
    events_text = "\n".join(
        f"  {e['date']} ({e['days_before']} дн. до): {e['category']} — {'не исправлено' if not e['resolved'] else 'исправлено'}"
        for e in top_events
    )

    guard = ai_guard.GuardLog()
    data = f"""Происшествие: {type_label(inc['type'])}, организация «{inc['org_name']}»
Дата: {inc['date'].strftime('%d.%m.%Y')}
Место: {inc.get('location', 'не указано')}

За 90 дней до происшествия в этой организации зафиксировано замечаний на проверках на объектах: {preceding_count}.
Не исправлено из них: {unresolved}
Повторяющиеся категории замечаний: {", ".join(f"{k} — {v}" for k, v in repeat_cats.items())}

Последние замечания перед происшествием:
{events_text}"""

    h = (("Алдын ала белгілер", "Назардан тыс қалғаны", "Не істеу керек") if lang == "kk"
         else ("Сигналы", "Что упустили", "Что сделать"))
    prompt = f"""Ты — эксперт по расследованию происшествий в промышленности.

{ai_guard.DATA_RULE}

{ai_guard.wrap_data(data, "investigate", guard)}

Напиши краткий разбор. {lang_rule(lang)}
Ровно три пункта Markdown-списком («- »), каждый — одно-два предложения, начни пункт с жирного заголовка:
- **{h[0]}:** какие замечания на проверках предупреждали о происшествии;
- **{h[1]}:** какие из них не исправили или исправляли слишком долго;
- **{h[2]}:** одна конкретная мера профилактики.
Заголовки пунктов пиши ровно так, как указано выше.

{STYLE_RULES}

Тон: экспертный, конкретный. Без вступления и заключения, без заголовков."""

    try:
        with ai_journal.track("investigate", model=MODEL_SMART, lang=lang) as rec:
            rec.set(model_reason="разбор происшествия — всегда умная модель", incident_id=str(inc["id"]))
            try:
                message = get_client().messages.create(
                    model=MODEL_SMART,
                    max_tokens=2048,
                    messages=[{"role": "user", "content": prompt}],
                )
            finally:
                rec.set_injection(guard.as_dict())
            rec.add_usage(message)
    except Exception:
        return ""  # интерфейс покажет «анализ ИИ недоступен»
    return message.content[0].text.strip()

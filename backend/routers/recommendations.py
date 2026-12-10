"""
AI-рекомендации через Claude API на основе паттернов из данных.
Результат кэшируется на 1 час — повторные заходы не тратят токены.
"""
from __future__ import annotations

import json
import re
import time

import pandas as pd
from fastapi import APIRouter, HTTPException, Query

from ml.risk_scorer import top_risk_zones
import data_loader
import config_store
from ai_text import MODEL_SMART, STYLE_RULES, fmt_counts, lang_rule, norm_lang
from anthropic_client import get_client

router = APIRouter(prefix="/api/recommendations", tags=["recommendations"])

CACHE_TTL = 3600  # секунды (1 час)
_cache: dict = {}  # ключ (набор данных, язык) → {"data": ..., "ts": ...}


def _build_context() -> str:
    inc = data_loader.load_incidents(with_simulated=False)
    korgau = data_loader.load_korgau()

    cutoff = inc["date"].max() - pd.DateOffset(months=6)
    recent_inc = inc[inc["date"] >= cutoff]
    recent_viol = korgau[(korgau["date"] >= cutoff) & (korgau["obs_type"] == "Нарушение")]

    top_inc_types = recent_inc["type"].value_counts().head(3).to_dict()
    top_causes = recent_inc["cause"].value_counts().head(3).to_dict()
    top_viol_cats = recent_viol["category"].value_counts().head(3).to_dict()
    top_locations = recent_inc["location"].value_counts().head(3).to_dict()

    return f"""Данные HSE-системы за последние 6 месяцев:

Происшествия ({len(recent_inc)} шт.):
- Главные типы: {fmt_counts(top_inc_types, is_type=True)}
- Главные причины: {fmt_counts(top_causes)}
- Места: {fmt_counts(top_locations)}

Нарушения по поведенческим аудитам ({len(recent_viol)} шт.):
- Главные категории нарушений: {fmt_counts(top_viol_cats)}

Места с наибольшей тяжестью происшествий (организация / место / число за год):
{chr(10).join(f"- {z['org_name']} / {z['location']} / {z['incident_count']}" for z in top_risk_zones(3))}""".strip()


def _fetch_from_claude(context: str, lang: str = "ru") -> list:
    try:
        message = get_client().messages.create(
            model=MODEL_SMART,
            max_tokens=2048,
            messages=[
                {
                    "role": "user",
                    "content": f"""Ты эксперт по охране труда и промышленной безопасности (отрасль предприятия: {config_store.get_profile()["industry"]}).
На основе следующих данных HSE-системы сформируй ровно 5 конкретных рекомендаций по улучшению безопасности.
{lang_rule(lang)} Ключи JSON и значения поля priority оставь как в формате ниже, остальные поля — на языке ответа.

{STYLE_RULES}

{context}

Формат ответа — JSON-массив объектов:
[
  {{
    "priority": "Высокий" | "Средний" | "Низкий",
    "title": "Краткое название меры",
    "description": "Конкретное описание действия (2-3 предложения)",
    "target": "На кого направлено (организация/локация/тип работ)",
    "expected_effect": "Ожидаемый результат"
  }}
]

Отвечай только JSON, без markdown-обёртки.""",
                }
            ],
        )
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"ИИ временно недоступен: {e}")
    raw = message.content[0].text.strip()
    raw = re.sub(r"^```(?:json)?\s*", "", raw)
    raw = re.sub(r"\s*```$", "", raw)
    try:
        return json.loads(raw)
    except json.JSONDecodeError as e:
        raise HTTPException(status_code=502, detail=f"Не удалось разобрать ответ модели: {e}")


@router.get("/")
def get_recommendations(
    refresh: bool = Query(False, description="Принудительно обновить (игнорировать кэш)"),
    lang: str = Query("ru"),
):
    lang = norm_lang(lang)
    now = time.time()
    key = (config_store.data_key(), lang)
    entry = _cache.get(key)
    if entry and (now - entry["ts"]) < CACHE_TTL and not refresh:
        return {**entry["data"], "cached": True, "generated_at": entry["ts"]}

    context = _build_context()
    recommendations = _fetch_from_claude(context, lang)
    _cache[key] = {"data": {"recommendations": recommendations, "context_summary": context}, "ts": now}
    return {**_cache[key]["data"], "cached": False, "generated_at": now}

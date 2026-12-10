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
from insights import match_org
import ai_guard
import ai_journal
from ai_text import MODEL_SMART, PROMPT_VERSION, STYLE_RULES, fmt_counts, lang_rule, norm_lang
from anthropic_client import get_client

router = APIRouter(prefix="/api/recommendations", tags=["recommendations"])

CACHE_TTL = 3600  # секунды (1 час)
# ключ (набор данных, язык, версия промптов) → {"data": ..., "ts": ...}. PROMPT_VERSION в ключе: после смены
# правил текста (например, KK-словаря) старые предложения не отдаются из кэша.
_cache: dict = {}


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

Замечания на проверках на объектах ({len(recent_viol)} шт.):
- Главные категории замечаний: {fmt_counts(top_viol_cats)}

Места с наибольшей тяжестью происшествий (организация / место / число за год):
{chr(10).join(f"- {z['org_name']} / {z['location']} / {z['incident_count']}" for z in top_risk_zones(3))}""".strip()


def _fetch_from_claude(context: str, lang: str = "ru") -> list:
    guard = ai_guard.GuardLog()
    prompt = f"""Ты эксперт по охране труда и промышленной безопасности (отрасль предприятия: {guard.clean(config_store.get_profile()["industry"], "profile")}).
На основе следующих данных HSE-системы сформируй ровно 5 конкретных рекомендаций по улучшению безопасности.
{lang_rule(lang)} Ключи JSON и значения поля priority оставь как в формате ниже, остальные поля — на языке ответа.

{STYLE_RULES}

{ai_guard.DATA_RULE}

{ai_guard.wrap_data(context, "recommendations", guard)}

Формат ответа — JSON-массив объектов:
[
  {{
    "priority": "Высокий" | "Средний" | "Низкий",
    "title": "Краткое название меры",
    "description": "Конкретное описание действия (2-3 предложения)",
    "target": "На кого направлено: название организации точно как в данных, место или вид работ",
    "expected_effect": "Ожидаемый результат"
  }}
]

Отвечай только JSON, без markdown-обёртки."""
    with ai_journal.track("recommendations", model=MODEL_SMART, lang=lang) as rec:
        rec.set(model_reason="предложения ИИ — всегда умная модель")
        try:
            message = get_client().messages.create(
                model=MODEL_SMART,
                max_tokens=4096,
                messages=[{"role": "user", "content": prompt}],
            )
        except Exception as e:
            raise HTTPException(status_code=502, detail=f"ИИ временно недоступен: {e}")
        finally:
            rec.set_injection(guard.as_dict())
        rec.add_usage(message)
        raw = message.content[0].text.strip()
        raw = re.sub(r"^```(?:json)?\s*", "", raw)
        raw = re.sub(r"\s*```$", "", raw)
        try:
            return json.loads(raw)
        except json.JSONDecodeError as e:
            raise HTTPException(status_code=502, detail=f"Не удалось разобрать ответ модели: {e}")


def _with_orgs(recommendations: list) -> list:
    """Каждой рекомендации — org_id/org_name, если организация узнаётся по названию в target,
    затем в title/description; иначе null. Считается при каждой выдаче, поэтому работает и для кэша."""
    orgs = [{"org_id": k, "org_name": v} for k, v in data_loader.org_names().items()]
    out = []
    for rec in recommendations:
        if not isinstance(rec, dict):
            continue
        found = match_org([rec.get("target"), rec.get("title"), rec.get("description")], orgs)
        out.append({**rec, "org_id": found["org_id"] if found else None,
                    "org_name": found["org_name"] if found else None})
    return out


@router.get("/")
def get_recommendations(
    refresh: bool = Query(False, description="Принудительно обновить (игнорировать кэш)"),
    lang: str = Query("ru"),
):
    lang = norm_lang(lang)
    now = time.time()
    key = (config_store.data_key(), lang, PROMPT_VERSION)
    entry = _cache.get(key)
    if entry and (now - entry["ts"]) < CACHE_TTL and not refresh:
        return {**entry["data"], "recommendations": _with_orgs(entry["data"]["recommendations"]),
                "cached": True, "generated_at": entry["ts"]}

    context = _build_context()
    recommendations = _fetch_from_claude(context, lang)
    _cache[key] = {"data": {"recommendations": recommendations, "context_summary": context}, "ts": now}
    return {**_cache[key]["data"], "recommendations": _with_orgs(recommendations),
            "cached": False, "generated_at": now}

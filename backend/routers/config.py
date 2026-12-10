"""
Настройки системы.
GET  /api/config/dataset  — текущий источник данных (demo | uploaded)
POST /api/config/dataset  — сменить источник
GET  /api/config/profile  — профиль предприятия (название, отрасль) + режим ИИ
POST /api/config/profile  — сохранить профиль
"""
from __future__ import annotations

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

import anthropic_client
import config_store
import simulation_store

router = APIRouter(prefix="/api/config", tags=["config"])


class DatasetRequest(BaseModel):
    dataset: str  # "demo" | "uploaded"


class ProfileRequest(BaseModel):
    company_name: str | None = None
    industry: str | None = None


@router.get("/dataset")
def get_dataset():
    ds = config_store.get_dataset()
    return {
        "dataset": ds,
        "label": config_store.DATASET_LABELS[ds],
        "options": [
            {"value": k, "label": v}
            for k, v in config_store.DATASET_LABELS.items()
        ],
    }


@router.post("/dataset")
def set_dataset(body: DatasetRequest):
    try:
        config_store.set_dataset(body.dataset)
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e))
    config_store.bump_data_version()
    simulation_store.reset()
    ds = config_store.get_dataset()
    return {"dataset": ds, "label": config_store.DATASET_LABELS[ds]}


@router.get("/profile")
def get_profile():
    return {**config_store.get_profile(), "llm_backend": anthropic_client.backend_name()}


@router.post("/profile")
def set_profile(body: ProfileRequest):
    return config_store.set_profile(**body.model_dump(exclude_none=True))

"""
Меры: что предприятие делает с сигналами, происшествиями и предложениями ИИ.
Хранилище — measures_store (JSON на набор данных).
"""
from __future__ import annotations

from datetime import date
from typing import Literal, Optional

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, ConfigDict, Field

import config_store
import data_loader
import measures_store

router = APIRouter(prefix="/api/measures", tags=["measures"])

Status = Literal["new", "in_progress", "done"]
SourceKind = Literal["signal", "incident", "ai", "manual"]


class MeasureCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    title: str = Field(min_length=1, max_length=300)
    org_id: Optional[str] = None
    source_kind: SourceKind = "manual"
    source_ref: Optional[str] = Field(None, max_length=200)
    source_label: Optional[str] = Field(None, max_length=300)
    owner: str = Field(min_length=1, max_length=120)
    due: date


class MeasurePatch(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    title: Optional[str] = Field(None, min_length=1, max_length=300)
    owner: Optional[str] = Field(None, min_length=1, max_length=120)
    due: Optional[date] = None
    status: Optional[Status] = None
    result: Optional[str] = Field(None, max_length=1000)


@router.get("")
def list_measures(org_id: Optional[str] = Query(None), status: Optional[Status] = Query(None)):
    return measures_store.list_measures(org_id=org_id, status=status)


@router.post("")
def create_measure(body: MeasureCreate):
    org_name = None
    if body.org_id:
        org_name = data_loader.org_names().get(body.org_id)
        if org_name is None:
            raise HTTPException(status_code=422, detail="Неизвестная организация")
    return measures_store.create(
        title=body.title, owner=body.owner, due=body.due,
        org_id=body.org_id or None, org_name=org_name,
        source_kind=body.source_kind, source_ref=body.source_ref or None, source_label=body.source_label or None,
    )


@router.post("/reset-demo")
def reset_demo():
    if config_store.get_dataset() != "demo":
        raise HTTPException(status_code=409, detail="Демо-меры есть только у демо-набора")
    items = measures_store.reset_demo()
    return {"items": items, "summary": measures_store.summarize(items)}


@router.patch("/{measure_id}")
def patch_measure(measure_id: str, body: MeasurePatch):
    try:
        return measures_store.update(measure_id, body.model_dump(exclude_unset=True))
    except measures_store.NotFound:
        raise HTTPException(status_code=404, detail="Мера не найдена")


@router.delete("/{measure_id}")
def delete_measure(measure_id: str):
    try:
        measures_store.delete(measure_id)
    except measures_store.NotFound:
        raise HTTPException(status_code=404, detail="Мера не найдена")
    return {"ok": True}

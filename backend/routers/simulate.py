"""
Live Demo: симуляция новых инцидентов в реальном времени.
POST /api/simulate/incident — добавляет случайный инцидент в память.
POST /api/simulate/reset    — сбрасывает симулированные данные.
"""
from __future__ import annotations

from fastapi import APIRouter, BackgroundTasks, Query

import simulation_store
import telegram_service

router = APIRouter(prefix="/api/simulate", tags=["simulate"])


@router.post("/incident")
async def simulate_incident(
    background_tasks: BackgroundTasks,
    org_id: str = Query(None, description="org_01 … org_07 (или случайная)"),
    incident_type: str = Query(None, description="Тип инцидента (или случайный)"),
):
    """Добавляет один случайный инцидент сегодняшней датой."""
    incident = simulation_store.add_random_incident(org_id, incident_type)
    if telegram_service.is_configured():
        background_tasks.add_task(telegram_service.send_incident_alert, incident)
    return {
        "added": incident,
        "total_simulated": simulation_store.count(),
    }


@router.post("/reset")
def reset_simulation():
    """Сбрасывает все симулированные данные."""
    simulation_store.reset()
    return {"reset": True, "total_simulated": 0}


@router.get("/status")
def get_status():
    return {
        "total_simulated": simulation_store.count(),
        "incidents": simulation_store.get_extra(),
    }


@router.get("/types")
def get_types():
    """Виды происшествий, которые умеет моделировать симуляция (значения как в данных)."""
    return {"types": list(simulation_store.INCIDENT_TYPES)}

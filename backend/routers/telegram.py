"""
Telegram alerts integration.
GET  /api/telegram/status        — статус конфигурации
POST /api/telegram/configure     — установить chat_id
POST /api/telegram/test          — отправить тест
POST /api/telegram/send-alerts   — отправить «Что требует внимания»
"""
from __future__ import annotations

from fastapi import APIRouter
from pydantic import BaseModel

import telegram_service
import scheduler as sched
from ml.alerts import get_alerts

router = APIRouter(prefix="/api/telegram", tags=["telegram"])


class ConfigRequest(BaseModel):
    chat_id: str


@router.get("/status")
def status():
    return {
        "configured": telegram_service.is_configured(),
        "has_token": bool(telegram_service._get_token()),
        "chat_id": telegram_service.get_chat_id(),
    }


@router.post("/configure")
def configure(req: ConfigRequest):
    telegram_service.set_chat_id(req.chat_id.strip())
    return {"ok": True, "chat_id": req.chat_id.strip()}


@router.post("/test")
async def test_message():
    result = await telegram_service.send_message(
        "✅ <b>HSE AI Dashboard</b>\n\nТест соединения успешен! "
        "Рассылка HSE AI настроена и готова к работе."
    )
    return result


@router.post("/send-alerts")
async def send_alerts_endpoint(only_critical: bool = True):
    alerts = get_alerts()
    result = await telegram_service.send_alerts(alerts, only_critical=only_critical)
    return result


@router.post("/send-digest")
def send_digest_now():
    """Отправить дайджест немедленно (для тестирования расписания)."""
    if not telegram_service.is_configured():
        return {"ok": False, "error": "not_configured", "message": "Бот не подключён"}
    sched._send_daily_digest()
    return {"ok": True, "message": "Дайджест отправлен"}


@router.get("/schedule")
def schedule_info():
    """Информация о расписании дайджеста."""
    job = sched.scheduler.get_job("daily_digest")
    if not job:
        return {"scheduled": False}
    return {
        "scheduled": True,
        "next_run": str(job.next_run_time),
        "trigger": str(job.trigger),
    }

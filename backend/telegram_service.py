"""
Telegram Bot API integration for HSE alerts.
Token is read from TELEGRAM_BOT_TOKEN env var.
Chat ID can be set via env (TELEGRAM_CHAT_ID) or runtime configure call.
"""
from __future__ import annotations

import os
import httpx

import config_store


def _get_token() -> str | None:
    return os.environ.get("TELEGRAM_BOT_TOKEN")


def get_chat_id() -> str | None:
    return config_store.get_telegram_chat_id() or os.environ.get("TELEGRAM_CHAT_ID")


def set_chat_id(chat_id: str) -> None:
    """Chat ID сохраняется в settings.json и переживает перезапуск."""
    config_store.set_telegram_chat_id(chat_id)


def is_configured() -> bool:
    return bool(_get_token() and get_chat_id())


LEVEL_ICONS = {"CRITICAL": "🔴", "HIGH": "🟠", "MEDIUM": "🟡", "LOW": "🟢"}

INCIDENT_ICONS = {
    "НС (несчастный случай)": "🔴",
    "Пожар/Возгорание": "🔴",
    "ДТП": "🟠",
    "Авария оборудования": "🟠",
    "Микротравма": "🟡",
    "Ухудшение здоровья": "🟡",
}


async def send_message(text: str) -> dict:
    token = _get_token()
    chat_id = get_chat_id()
    if not token or not chat_id:
        return {"ok": False, "error": "Not configured"}

    async with httpx.AsyncClient(timeout=10) as client:
        resp = await client.post(
            f"https://api.telegram.org/bot{token}/sendMessage",
            json={"chat_id": chat_id, "text": text, "parse_mode": "HTML"},
        )
        return resp.json()


async def send_alerts(alerts: list[dict], only_critical: bool = False) -> dict:
    if not is_configured():
        return {"ok": False, "error": "Not configured"}

    filtered = [a for a in alerts if a["level"] in ("CRITICAL", "HIGH")] if only_critical else alerts

    if not filtered:
        return {"ok": True, "sent": 0, "message": "Нет алертов для отправки"}

    lines = ["<b>🚨 HSE AI Dashboard — Активные алерты</b>\n"]
    for alert in filtered[:10]:
        icon = LEVEL_ICONS.get(alert["level"], "⚪")
        lines.append(
            f"{icon} <b>{alert['label']}</b> | {alert['org_name']}\n"
            f"   {alert['message']}\n"
            f"   📋 <i>{alert['recommended_action']}</i>\n"
        )

    if len(filtered) > 10:
        lines.append(f"\n... и ещё {len(filtered) - 10} алертов")

    result = await send_message("\n".join(lines))
    return {"ok": result.get("ok", False), "sent": min(len(filtered), 10)}


async def send_incident_alert(incident: dict) -> dict:
    if not is_configured():
        return {"ok": False, "error": "Not configured"}

    icon = INCIDENT_ICONS.get(incident.get("incident_type", ""), "🟡")
    text = (
        f"{icon} <b>Новый инцидент — HSE Dashboard</b>\n\n"
        f"<b>Тип:</b> {incident.get('incident_type', '—')}\n"
        f"<b>Организация:</b> {incident.get('org_name', '—')}\n"
        f"<b>Описание:</b> {incident.get('description', '—')}\n"
        f"<b>Дата:</b> {incident.get('date', '—')}\n\n"
        f"<i>Источник: Live Simulation · HSE AI Dashboard</i>"
    )
    return await send_message(text)

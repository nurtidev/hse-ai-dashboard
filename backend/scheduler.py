"""
Планировщик фоновых задач.
Ежедневный Telegram-дайджест в 08:00 по Алматы.
"""
from __future__ import annotations

import asyncio
from datetime import datetime, timedelta

from apscheduler.schedulers.background import BackgroundScheduler

import insights
import telegram_service
from ml.alerts import get_alerts
import config_store
import data_loader

scheduler = BackgroundScheduler(timezone="Asia/Almaty")


def _send_daily_digest() -> None:
    """Собирает актуальные данные и отправляет утренний дайджест в Telegram."""
    if not telegram_service.is_configured():
        return

    try:
        alerts = get_alerts()
        critical = [a for a in alerts if a["level"] == "CRITICAL"]
        high = [a for a in alerts if a["level"] == "HIGH"]

        inc = data_loader.load_incidents(with_simulated=False)
        ref = inc["date"].max()
        last_30 = inc[inc["date"] >= ref - timedelta(days=30)]
        prev_30 = inc[
            (inc["date"] >= ref - timedelta(days=60))
            & (inc["date"] < ref - timedelta(days=30))
        ]

        trend_str = ""
        if len(prev_30) > 0:
            delta = len(last_30) - len(prev_30)
            sign = "+" if delta > 0 else ""
            emoji = "📈" if delta > 0 else "📉"
            trend_str = f" {emoji} {sign}{delta} к прошлому периоду"

        # Топ приоритет
        priority_line = ""
        top_alerts = critical or high
        if top_alerts:
            a = top_alerts[0]
            icon = "🔴" if a["level"] == "CRITICAL" else "🟠"
            priority_line = f"\n{icon} <b>{a['org_name']}</b>\n   {(lambda s: s[:1].upper() + s[1:])(insights.signal_sentence(a))}\n"

        date_str = datetime.now().strftime("%d.%m.%Y")

        text = (
            f"📊 <b>HSE Дайджест — {date_str}</b>\n\n"
            f"Требует внимания сегодня: <b>{len(critical) + len(high)}</b>\n\n"
            f"Происшествий за 30 дней: <b>{len(last_30)}</b>{trend_str}\n"
            f"{priority_line}\n"
            f"<i>Открыть дашборд → HSE AI · {config_store.company_name()}</i>"
        )

        asyncio.run(telegram_service.send_message(text))
        print(f"[scheduler] Дайджест отправлен в {datetime.now()}")
    except Exception as e:
        print(f"[scheduler] Ошибка дайджеста: {e}")


def start() -> None:
    scheduler.add_job(
        _send_daily_digest,
        trigger="cron",
        hour=8,
        minute=0,
        id="daily_digest",
        replace_existing=True,
    )
    scheduler.start()
    print("[scheduler] Запущен. Дайджест будет отправляться в 08:00 (Алматы)")


def shutdown() -> None:
    if scheduler.running:
        scheduler.shutdown(wait=False)

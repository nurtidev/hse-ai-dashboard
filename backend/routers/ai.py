"""
Журнал ИИ для «Настроек данных» (docs/NEW_IA.md, раздел 7.4).

GET /api/ai/journal?limit=50   → {items: [запись, новые сверху], total}
GET /api/ai/journal/stats?days=7 → число вызовов, средняя длительность, стоимость, ошибки, инъекции
"""
from __future__ import annotations

from fastapi import APIRouter, Query

import ai_journal

router = APIRouter(prefix="/api/ai", tags=["ai"])


@router.get("/journal")
def journal(limit: int = Query(50, ge=1, le=500)):
    items = ai_journal.entries()
    return {"items": list(reversed(items[-limit:])), "total": len(items)}


@router.get("/journal/stats")
def journal_stats(days: int = Query(7, ge=1, le=90)):
    return ai_journal.stats(days=days)

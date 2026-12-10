"""
In-memory хранилище симулированных инцидентов для live demo.
Данные живут пока работает сервер — сбрасываются через /api/simulate/reset.
"""
from __future__ import annotations

import random
import uuid
from datetime import date

_extra_incidents: list[dict] = []

INCIDENT_TYPES = [
    "НС (несчастный случай)",
    "Микротравма",
    "Ухудшение здоровья",
    "Опасная ситуация",
    "Near-miss",
    "Авария оборудования",
    "Экологическое нарушение",
    "ДТП",
    "Пожар/Возгорание",
]

def _orgs() -> list[dict]:
    """Организации текущего набора данных (демо или загруженного предприятия)."""
    import data_loader  # локальный импорт: data_loader сам импортирует этот модуль
    return data_loader.organizations()

LOCATIONS = [
    "Буровая №1", "Буровая №2", "Буровая №3",
    "Компрессорная", "Насосная станция", "Котельная",
    "Нефтесборный пункт", "Электроподстанция",
]

CAUSES = [
    "Нарушение требований безопасности при производстве работ",
    "Неудовлетворительная организация работ",
    "Несоблюдение требований охраны труда работником",
    "Отказ или неисправность оборудования",
    "Нарушение технологического регламента",
    "Недостаточный контроль со стороны руководства",
]


def get_extra() -> list[dict]:
    return _extra_incidents.copy()


def add_random_incident(
    org_id: str | None = None,
    incident_type: str | None = None,
) -> dict:
    orgs = _orgs()
    org = next((o for o in orgs if o["org_id"] == org_id), None) or random.choice(orgs)
    itype = incident_type if incident_type in INCIDENT_TYPES else random.choice(INCIDENT_TYPES)

    incident = {
        "id": str(uuid.uuid4()),
        "date": date.today().isoformat(),
        "time": f"{random.randint(6, 22):02d}:{random.choice(['00', '15', '30', '45'])}",
        "type": itype,
        "org_id": org["org_id"],
        "org_name": org["org_name"],
        "location": random.choice(LOCATIONS),
        "description": f"[Симуляция] {itype} на объекте {org['org_name']}",
        "cause": random.choice(CAUSES),
        "status": "Расследуется",
    }
    _extra_incidents.append(incident)
    return incident


def reset() -> None:
    _extra_incidents.clear()


def count() -> int:
    return len(_extra_incidents)

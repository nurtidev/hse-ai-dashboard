"""
Глобальные настройки: источник данных и профиль предприятия.

Источник данных:
  demo     — встроенный демо-набор (data/demo/), обезличенная синтетика
  uploaded — выгрузка заказчика, загруженная через /api/data/upload (data/uploaded/)

Профиль (название предприятия, отрасль, параметры экономики) хранится в
data/uploaded/settings.json, чтобы переживать перезапуск сервера.
"""
from __future__ import annotations

import json
from pathlib import Path

DATA_DIR = Path(__file__).parent / "data"
UPLOAD_DIR = DATA_DIR / "uploaded"
SETTINGS_FILE = UPLOAD_DIR / "settings.json"

VALID_DATASETS = ("demo", "uploaded")

DATASET_LABELS = {
    "demo": "Демо-данные",
    "uploaded": "Данные предприятия",
}

DEFAULT_PROFILE = {
    "company_name": "Демо-предприятие",
    "industry": "Добыча и переработка",
}

_state: dict = {"dataset": "demo", "profile": dict(DEFAULT_PROFILE)}


def _load() -> None:
    if SETTINGS_FILE.exists():
        try:
            saved = json.loads(SETTINGS_FILE.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            return
        if saved.get("dataset") in VALID_DATASETS:
            _state["dataset"] = saved["dataset"]
        _state["profile"].update({k: v for k, v in (saved.get("profile") or {}).items() if k in DEFAULT_PROFILE})
        if isinstance(saved.get("telegram_chat_id"), str):
            _state["telegram_chat_id"] = saved["telegram_chat_id"]


def _save() -> None:
    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    SETTINGS_FILE.write_text(json.dumps(_state, ensure_ascii=False, indent=2), encoding="utf-8")


def get_telegram_chat_id() -> str | None:
    return _state.get("telegram_chat_id") or None


def set_telegram_chat_id(chat_id: str) -> None:
    _state["telegram_chat_id"] = chat_id
    _save()


def get_dataset() -> str:
    # Режим «uploaded» без загруженных файлов не имеет смысла — откатываемся на демо.
    if _state["dataset"] == "uploaded" and not (UPLOAD_DIR / "incidents.csv").exists():
        return "demo"
    return _state["dataset"]


def set_dataset(value: str) -> None:
    if value not in VALID_DATASETS:
        raise ValueError(f"Unknown dataset: {value}. Valid: {VALID_DATASETS}")
    if value == "uploaded" and not (UPLOAD_DIR / "incidents.csv").exists():
        raise ValueError("Данные предприятия ещё не загружены")
    _state["dataset"] = value
    _save()


_data_version = 0


def bump_data_version() -> None:
    """Данные изменились (загрузка, смена источника) — кэши должны пересчитаться."""
    global _data_version
    _data_version += 1


def data_key() -> str:
    """Ключ кэша: источник + версия данных."""
    return f"{get_dataset()}:{_data_version}"


def get_profile() -> dict:
    return dict(_state["profile"])


def company_name() -> str:
    return _state["profile"]["company_name"]


def set_profile(**fields) -> dict:
    for k, v in fields.items():
        if k in DEFAULT_PROFILE and isinstance(v, str) and v.strip():
            _state["profile"][k] = v.strip()[:120]
    _save()
    return get_profile()


_load()

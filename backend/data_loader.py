"""
Централизованная загрузка данных.
Все роутеры и ML-модули обращаются сюда вместо прямого чтения CSV.
Выбор набора зависит от config_store.get_dataset(): demo или uploaded.

Названия функций (load_korgau) оставлены прежними: «Коргау» — это карта поведенческого
аудита, в интерфейсе она называется «Поведенческие аудиты».
"""
from __future__ import annotations

from pathlib import Path

import pandas as pd

import config_store
import simulation_store

DATA_DIR = Path(__file__).parent / "data"

_FILES = {
    "incidents": {
        "demo":     DATA_DIR / "demo" / "incidents.csv",
        "uploaded": config_store.UPLOAD_DIR / "incidents.csv",
    },
    "korgau": {
        "demo":     DATA_DIR / "demo" / "audits.csv",
        "uploaded": config_store.UPLOAD_DIR / "audits.csv",
    },
}

INCIDENT_COLUMNS = ["id", "date", "time", "type", "org_id", "org_name", "location", "description", "cause", "status"]
AUDIT_COLUMNS = ["id", "date", "obs_type", "org_id", "org_name", "category", "description", "resolved"]


def load_incidents(with_simulated: bool = True) -> pd.DataFrame:
    """Загружает датасет инцидентов текущего источника (+ симулированные в демо)."""
    dataset = config_store.get_dataset()
    df = pd.read_csv(_FILES["incidents"][dataset], parse_dates=["date"])

    if with_simulated:
        extra = simulation_store.get_extra()
        if extra:
            extra_df = pd.DataFrame(extra)
            extra_df["date"] = pd.to_datetime(extra_df["date"])
            df = pd.concat([df, extra_df], ignore_index=True)

    return df


def load_korgau() -> pd.DataFrame:
    """Загружает поведенческие аудиты текущего источника."""
    dataset = config_store.get_dataset()
    path = _FILES["korgau"][dataset]
    if not path.exists():
        return pd.DataFrame(columns=AUDIT_COLUMNS).astype({"date": "datetime64[ns]"})
    return pd.read_csv(path, parse_dates=["date"])


def organizations() -> list[dict]:
    """Организации текущего набора — для симуляции и фильтров."""
    df = load_incidents(with_simulated=False)
    orgs = df[["org_id", "org_name"]].dropna().drop_duplicates().sort_values("org_name")
    return orgs.to_dict("records")


def data_end(inc: pd.DataFrame, aud: pd.DataFrame) -> pd.Timestamp:
    """Конец окна «последние 12 месяцев»: последняя дата в любых данных (происшествия или проверки).
    Одно правило для рейтинга, эффекта и сводки — чтобы цифры на страницах совпадали."""
    if len(aud) and pd.notna(aud["date"].max()):
        return max(inc["date"].max(), aud["date"].max())
    return inc["date"].max()


def org_names() -> dict[str, str]:
    """org_id → название по происшествиям и проверкам текущего набора (без симуляции)."""
    inc = load_incidents(with_simulated=False)
    aud = load_korgau()
    both = pd.concat([inc[["org_id", "org_name"]], aud[["org_id", "org_name"]]]).dropna()
    both = both[both["org_name"].astype(str).str.len() >= 2].drop_duplicates("org_id")
    return dict(zip(both["org_id"].astype(str), both["org_name"].astype(str)))

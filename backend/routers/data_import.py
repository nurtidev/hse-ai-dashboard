"""
Загрузка данных предприятия: выгрузка происшествий и поведенческих аудитов в Excel/CSV.

GET  /api/data/status              — что загружено, сколько строк, период
GET  /api/data/template/{kind}     — шаблон .xlsx (kind = incidents | audits)
POST /api/data/upload/{kind}       — загрузить файл; столбцы распознаются по названию
POST /api/data/use/{dataset}       — переключиться: demo | uploaded

Заголовки столбцов сопоставляются гибко (регистр, синонимы), значения приводятся к
справочникам системы (виды происшествий, тип наблюдения, статус устранения).
"""
from __future__ import annotations

import hashlib
import io
import re
from datetime import date

import pandas as pd
from fastapi import APIRouter, File, HTTPException, UploadFile
from fastapi.responses import StreamingResponse

import config_store
import data_loader
import simulation_store

router = APIRouter(prefix="/api/data", tags=["data"])

MAX_BYTES = 20 * 1024 * 1024

# Синонимы заголовков: каноническое поле → варианты (в нижнем регистре, без лишних пробелов).
SYNONYMS = {
    "incidents": {
        "date": ["date", "дата", "дата происшествия", "дата события", "дата инцидента", "дата нс", "күні"],
        "time": ["time", "время", "время происшествия", "уақыты"],
        "type": ["type", "вид", "вид происшествия", "вид события", "тип", "тип происшествия", "классификация", "категория происшествия"],
        "org_name": ["org_name", "организация", "подразделение", "подрядчик", "подрядная организация", "дзо", "предприятие", "ұйым"],
        "location": ["location", "место", "место происшествия", "объект", "участок", "цех"],
        "description": ["description", "описание", "краткое описание", "обстоятельства", "сипаттама"],
        "cause": ["cause", "причина", "причины", "основная причина", "коренная причина"],
        "status": ["status", "статус", "статус расследования"],
    },
    "audits": {
        "date": ["date", "дата", "дата наблюдения", "дата аудита", "дата проверки", "күні"],
        "obs_type": ["obs_type", "тип наблюдения", "вид наблюдения", "тип", "результат наблюдения"],
        "org_name": ["org_name", "организация", "подразделение", "подрядчик", "подрядная организация", "дзо", "предприятие", "ұйым"],
        "category": ["category", "категория", "категория нарушения", "направление", "вид нарушения"],
        "description": ["description", "описание", "описание наблюдения", "комментарий", "сипаттама"],
        "resolved": ["resolved", "статус", "статус устранения", "устранено", "устранение"],
    },
}

REQUIRED = {
    "incidents": ["date", "type", "org_name"],
    "audits": ["date", "obs_type", "org_name"],
}

TEMPLATE_ROWS = {
    "incidents": [
        {"Дата": "2026-11-03", "Время": "10:40", "Вид происшествия": "Микротравма", "Организация": "Цех №1",
         "Место": "Насосная станция", "Описание": "Порез кисти при замене уплотнения без перчаток",
         "Причина": "Несоблюдение требований охраны труда работником", "Статус": "Закрыто"},
        {"Дата": "2026-11-12", "Время": "22:15", "Вид происшествия": "Опасная ситуация", "Организация": "Подрядчик А",
         "Место": "Буровая №2", "Описание": "Работа на высоте без страховочной привязи",
         "Причина": "Недостаточный контроль со стороны руководства", "Статус": "Расследуется"},
    ],
    "audits": [
        {"Дата": "2026-11-05", "Тип наблюдения": "Нарушение", "Организация": "Цех №1", "Категория": "СИЗ",
         "Описание": "Работник без защитных очков у станка", "Статус устранения": "Устранено"},
        {"Дата": "2026-11-06", "Тип наблюдения": "Хорошая практика", "Организация": "Подрядчик А",
         "Категория": "LOTO", "Описание": "Блокировка и маркировка выполнены перед ремонтом", "Статус устранения": "Устранено"},
    ],
}

# Нормализация вида происшествия: первое совпадение по ключевому слову.
INCIDENT_TYPE_RULES = [
    (("несчаст", "нс ", "нс(", "травма тяж", "смертель"), "НС (несчастный случай)"),
    (("микротрав",), "Микротравма"),
    (("near", "почти", "потенциальн", "предпосылк"), "Near-miss"),
    (("опасн",), "Опасная ситуация"),
    (("здоров", "профзабол"), "Ухудшение здоровья"),
    (("авари", "отказ", "поломк", "оборудован"), "Авария оборудования"),
    (("эколог", "разлив", "выброс", "утечк"), "Экологическое нарушение"),
    (("дтп", "дорожн", "транспорт"), "ДТП"),
    (("пожар", "возгоран"), "Пожар/Возгорание"),
]


def _norm(s: str) -> str:
    return re.sub(r"\s+", " ", str(s).strip().lower().replace("ё", "е"))


def _match_columns(df: pd.DataFrame, kind: str) -> dict[str, str]:
    """Каноническое поле → исходный заголовок."""
    found: dict[str, str] = {}
    cols = {_norm(c): c for c in df.columns}
    for field, variants in SYNONYMS[kind].items():
        for v in variants:
            if v in cols:
                found[field] = cols[v]
                break
        else:
            for nc, orig in cols.items():
                if any(nc.startswith(v) for v in variants if len(v) > 3) and orig not in found.values():
                    found[field] = orig
                    break
    return found


def _incident_type(raw) -> str:
    s = " " + _norm(raw) + " "
    for keys, canon in INCIDENT_TYPE_RULES:
        if any(k in s for k in keys):
            return canon
    return str(raw).strip() or "Прочее"


def _obs_type(raw) -> str:
    s = _norm(raw)
    if "предлож" in s or "инициатив" in s:
        return "Предложение"
    if "хорош" in s or "положит" in s or "безопасн" in s or s in ("good", "ok"):
        return "Хорошая практика"
    return "Нарушение"


def _resolved(raw) -> str:
    s = _norm(raw)
    if s in ("", "nan", "none"):
        return "В работе"
    if "просроч" in s or "не устран" in s or s in ("нет", "no", "false", "0"):
        return "Просрочено"
    if "устран" in s or "закрыт" in s or "выполн" in s or s in ("да", "yes", "true", "1"):
        return "Устранено"
    return "В работе"


def _parse_dates(s: pd.Series) -> pd.Series:
    """ISO (2026-11-03, в т.ч. даты из Excel) — как есть; остальное (03.11.2026) — день первым."""
    s = s.astype(str).str.strip()
    iso = pd.to_datetime(s.where(s.str.match(r"^\d{4}-\d{2}-\d{2}")), errors="coerce", format="ISO8601")
    rest = pd.to_datetime(s.where(iso.isna()), errors="coerce", dayfirst=True)
    return iso.fillna(rest).dt.normalize()


def _org_id(name: str) -> str:
    return "org_" + hashlib.md5(name.encode("utf-8")).hexdigest()[:6]


def _read(file: UploadFile, content: bytes) -> pd.DataFrame:
    name = (file.filename or "").lower()
    if name.endswith((".xlsx", ".xlsm", ".xls")):
        return pd.read_excel(io.BytesIO(content), dtype=str)
    for enc in ("utf-8-sig", "cp1251"):
        try:
            text = content.decode(enc)
            break
        except UnicodeDecodeError:
            continue
    else:
        raise HTTPException(422, "Не удалось определить кодировку CSV (ожидается UTF-8 или Windows-1251)")
    sep = ";" if text.splitlines()[0].count(";") > text.splitlines()[0].count(",") else ","
    return pd.read_csv(io.StringIO(text), sep=sep, dtype=str)


def _normalize(df: pd.DataFrame, kind: str) -> tuple[pd.DataFrame, dict]:
    mapping = _match_columns(df, kind)
    missing = [f for f in REQUIRED[kind] if f not in mapping]
    if missing:
        human = {"date": "Дата", "type": "Вид происшествия", "org_name": "Организация", "obs_type": "Тип наблюдения"}
        raise HTTPException(422, {
            "message": "Не найдены обязательные столбцы: " + ", ".join(human.get(m, m) for m in missing),
            "columns_in_file": [str(c) for c in df.columns],
        })

    out = pd.DataFrame({f: df[src] for f, src in mapping.items()})
    out["date"] = _parse_dates(out["date"])
    bad_dates = int(out["date"].isna().sum())
    out = out.dropna(subset=["date"])
    out["org_name"] = out["org_name"].fillna("Не указана").astype(str).str.strip()
    out["org_id"] = out["org_name"].map(_org_id)

    report = {"rows_in_file": int(len(df)), "rows_loaded": int(len(out)), "skipped_bad_date": bad_dates,
              "columns": {f: str(src) for f, src in mapping.items()}}

    if kind == "incidents":
        raw_types = out["type"].fillna("")
        out["type"] = raw_types.map(_incident_type)
        known = {canon for _, canon in INCIDENT_TYPE_RULES}
        report["unknown_types"] = sorted(set(out.loc[~out["type"].isin(known), "type"]))[:20]
        for col, default in (("time", ""), ("location", ""), ("description", ""), ("cause", ""), ("status", "Открыто")):
            if col not in out:
                out[col] = default
        columns = data_loader.INCIDENT_COLUMNS
    else:
        out["obs_type"] = out["obs_type"].map(_obs_type)
        out["resolved"] = out["resolved"].map(_resolved) if "resolved" in out else "В работе"
        for col in ("category", "description"):
            if col not in out:
                out[col] = ""
        out["category"] = out["category"].fillna("Прочее").replace("", "Прочее")
        columns = data_loader.AUDIT_COLUMNS

    out["id"] = [f"{kind[:3]}-{i:06d}" for i in range(1, len(out) + 1)]
    out = out.fillna("")
    out["date"] = out["date"].dt.strftime("%Y-%m-%d")
    out = out[columns].sort_values("date")
    report["period"] = [out["date"].min(), out["date"].max()] if len(out) else None
    report["organizations"] = int(out["org_id"].nunique())
    return out, report


def _file_status(path) -> dict | None:
    if not path.exists():
        return None
    df = pd.read_csv(path, usecols=["date", "org_id"])
    return {"rows": int(len(df)), "period": [df["date"].min(), df["date"].max()],
            "organizations": int(df["org_id"].nunique())}


@router.get("/status")
def status():
    up = config_store.UPLOAD_DIR
    return {
        "dataset": config_store.get_dataset(),
        "label": config_store.DATASET_LABELS[config_store.get_dataset()],
        "profile": config_store.get_profile(),
        "uploaded": {
            "incidents": _file_status(up / "incidents.csv"),
            "audits": _file_status(up / "audits.csv"),
        },
        "demo": {
            "incidents": _file_status(data_loader.DATA_DIR / "demo" / "incidents.csv"),
            "audits": _file_status(data_loader.DATA_DIR / "demo" / "audits.csv"),
        },
    }


@router.get("/organizations")
def organizations():
    return {"organizations": data_loader.organizations()}


@router.get("/template/{kind}")
def template(kind: str):
    if kind not in TEMPLATE_ROWS:
        raise HTTPException(404, "kind: incidents | audits")
    buf = io.BytesIO()
    pd.DataFrame(TEMPLATE_ROWS[kind]).to_excel(buf, index=False, sheet_name="Данные")
    buf.seek(0)
    fname = {"incidents": "shablon_proisshestviya.xlsx", "audits": "shablon_audity.xlsx"}[kind]
    return StreamingResponse(
        buf, media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{fname}"'},
    )


@router.post("/upload/{kind}")
async def upload(kind: str, file: UploadFile = File(...)):
    if kind not in SYNONYMS:
        raise HTTPException(404, "kind: incidents | audits")
    content = await file.read()
    if len(content) > MAX_BYTES:
        raise HTTPException(413, "Файл больше 20 МБ")
    if not content:
        raise HTTPException(422, "Пустой файл")
    try:
        df = _read(file, content)
    except HTTPException:
        raise
    except Exception as e:  # noqa: BLE001 — показываем пользователю причину
        raise HTTPException(422, f"Не удалось прочитать файл: {e}")

    out, report = _normalize(df, kind)
    if out.empty:
        raise HTTPException(422, {"message": "После проверки не осталось ни одной строки с корректной датой", **report})

    config_store.UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    out.to_csv(config_store.UPLOAD_DIR / ("incidents.csv" if kind == "incidents" else "audits.csv"), index=False)

    switched = False
    if (config_store.UPLOAD_DIR / "incidents.csv").exists():
        config_store.set_dataset("uploaded")
        config_store.bump_data_version()
        simulation_store.reset()
        switched = True
    return {"ok": True, "kind": kind, "report": report, "switched_to_uploaded": switched,
            "uploaded_at": date.today().isoformat()}


@router.post("/use/{dataset}")
def use(dataset: str):
    try:
        config_store.set_dataset(dataset)
    except ValueError as e:
        raise HTTPException(422, str(e))
    config_store.bump_data_version()
    simulation_store.reset()
    return status()

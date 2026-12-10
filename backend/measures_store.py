"""
Хранилище мер: что предприятие делает с сигналами, происшествиями и предложениями ИИ.

Файл `data/uploaded/measures_<dataset>.json` (папка gitignored), отдельный для демо-набора
и для данных предприятия. Запись атомарная (tmp + os.replace) под общим lock.

Для демо-набора при первом обращении (или по reset_demo) засеваются 6 мер из текущих данных:
сигналы ml.alerts, рейтинг ml.risk_scorer и серьёзные происшествия. Сроки — от сегодняшней даты.
Для данных предприятия сидов нет.
"""
from __future__ import annotations

import json
import logging
import os
import threading
import uuid
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Optional

import config_store

log = logging.getLogger(__name__)

STATUSES = ("new", "in_progress", "done")
SOURCE_KINDS = ("signal", "incident", "ai", "manual")
DEFAULT_SOURCE_LABELS = {
    "signal": "Что требует внимания",
    "incident": "Происшествие",
    "ai": "Предложение ИИ",
    "manual": "Добавлено вручную",
}

STORE_DIR: Path = config_store.UPLOAD_DIR  # тесты подменяют на временную папку
_lock = threading.RLock()


class NotFound(Exception):
    pass


# ─── Файл ─────────────────────────────────────────────────────────────────────

def _path(dataset: str) -> Path:
    return STORE_DIR / f"measures_{dataset}.json"


def _write(dataset: str, items: list[dict]) -> None:
    STORE_DIR.mkdir(parents=True, exist_ok=True)
    path = _path(dataset)
    tmp = path.with_name(f"{path.name}.{uuid.uuid4().hex[:6]}.tmp")
    try:
        tmp.write_text(json.dumps({"items": items}, ensure_ascii=False, indent=2), encoding="utf-8")
        os.replace(tmp, path)
    finally:
        if tmp.exists():
            tmp.unlink()


def _read(dataset: str) -> list[dict]:
    path = _path(dataset)
    if path.exists():
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
            return list(data.get("items", []))
        except (OSError, json.JSONDecodeError, AttributeError) as e:
            bad = path.with_name(f"{path.name}.corrupt-{datetime.now():%Y%m%d%H%M%S}")
            log.warning("measures file unreadable, moved aside: path=%s backup=%s err=%s", path, bad, e)
            os.replace(path, bad)
    if dataset == "demo":
        items = _demo_seed()
        _write(dataset, items)
        log.info("measures demo seed created: count=%d", len(items))
        return items
    return []


# ─── Представление ────────────────────────────────────────────────────────────

def _today() -> date:
    return date.today()


def public(m: dict, today: Optional[date] = None) -> dict:
    today = today or _today()
    out = dict(m)
    out["overdue"] = m["status"] != "done" and date.fromisoformat(m["due"]) < today
    return out


def _sort_key(m: dict):
    return (not m["overdue"], m["due"], m["created_at"])


def summarize(items: list[dict], today: Optional[date] = None) -> dict:
    today = today or _today()
    since = datetime.combine(today - timedelta(days=30), datetime.min.time())
    pub = [m if "overdue" in m else public(m, today) for m in items]
    return {
        "open": sum(m["status"] != "done" for m in pub),
        "overdue": sum(m["overdue"] for m in pub),
        "new": sum(m["status"] == "new" for m in pub),
        "in_progress": sum(m["status"] == "in_progress" for m in pub),
        "done": sum(m["status"] == "done" for m in pub),
        "done_30d": sum(m["status"] == "done" and bool(m.get("done_at"))
                        and datetime.fromisoformat(m["done_at"]) >= since for m in pub),
    }


# ─── Операции ─────────────────────────────────────────────────────────────────

def all_measures(dataset: Optional[str] = None) -> list[dict]:
    """Все меры текущего набора, с вычисленным overdue, просроченные первыми, затем по сроку."""
    dataset = dataset or config_store.get_dataset()
    with _lock:
        items = _read(dataset)
    today = _today()
    return sorted((public(m, today) for m in items), key=_sort_key)


def list_measures(org_id: Optional[str] = None, status: Optional[str] = None) -> dict:
    items = all_measures()
    if org_id:
        items = [m for m in items if m.get("org_id") == org_id]
    summary = summarize(items)
    if status:
        items = [m for m in items if m["status"] == status]
    return {"items": items, "summary": summary}


def _now_iso() -> str:
    return datetime.now().isoformat(timespec="seconds")


def _new_id() -> str:
    return "m-" + uuid.uuid4().hex[:10]


def create(*, title: str, owner: str, due: date, org_id: Optional[str], org_name: Optional[str],
           source_kind: str, source_ref: Optional[str], source_label: Optional[str]) -> dict:
    if source_kind not in SOURCE_KINDS:
        raise ValueError(f"source_kind: {source_kind}")
    m = {
        "id": _new_id(),
        "title": title,
        "org_id": org_id,
        "org_name": org_name,
        "source": {"kind": source_kind, "ref": source_ref,
                   "label": source_label or DEFAULT_SOURCE_LABELS[source_kind]},
        "owner": owner,
        "due": due.isoformat(),
        "status": "new",
        "created_at": _now_iso(),
        "done_at": None,
        "result": None,
        "demo": False,
    }
    dataset = config_store.get_dataset()
    with _lock:
        items = _read(dataset)
        items.append(m)
        _write(dataset, items)
    log.info("measure created: id=%s dataset=%s org_id=%s source=%s", m["id"], dataset, org_id, source_kind)
    return public(m)


def update(measure_id: str, fields: dict) -> dict:
    dataset = config_store.get_dataset()
    with _lock:
        items = _read(dataset)
        m = next((x for x in items if x["id"] == measure_id), None)
        if m is None:
            raise NotFound(measure_id)
        for k in ("title", "owner", "result"):
            if k in fields and fields[k] is not None:
                m[k] = fields[k]
        if fields.get("due") is not None:
            m["due"] = fields["due"].isoformat()
        status = fields.get("status")
        if status is not None:
            if status not in STATUSES:
                raise ValueError(f"status: {status}")
            if status == "done" and m["status"] != "done":
                m["done_at"] = _now_iso()
            elif status != "done":
                m["done_at"] = None
            m["status"] = status
        _write(dataset, items)
    log.info("measure updated: id=%s dataset=%s fields=%s", measure_id, dataset, sorted(fields))
    return public(m)


def delete(measure_id: str) -> None:
    dataset = config_store.get_dataset()
    with _lock:
        items = _read(dataset)
        left = [x for x in items if x["id"] != measure_id]
        if len(left) == len(items):
            raise NotFound(measure_id)
        _write(dataset, left)
    log.info("measure deleted: id=%s dataset=%s", measure_id, dataset)


def reset_demo() -> list[dict]:
    """Пересоздать демо-меры (только для демо-набора)."""
    with _lock:
        items = _demo_seed()
        _write("demo", items)
    log.info("measures demo reset: count=%d", len(items))
    return all_measures("demo")


# ─── Демо-сид из текущих данных ───────────────────────────────────────────────

_INCIDENT_TITLES = {
    "НС (несчастный случай)": "Разбор несчастного случая на объекте «{location}» со всеми сменами и проверка допуска к работам",
    "Авария оборудования": "Внеочередная проверка оборудования на объекте «{location}» после аварии",
    "Пожар/Возгорание": "Проверка первичных средств пожаротушения и порядка огневых работ на объекте «{location}»",
    "ДТП": "Проверка предрейсовых осмотров водителей и путевых листов в {org}",
    "Экологическое нарушение": "Проверка герметичности ёмкостей и обвязки на объекте «{location}»",
}
_INCIDENT_RESULTS = {
    "Авария оборудования": "Оборудование проверено, неисправные узлы заменены, бригада проинструктирована.",
    "НС (несчастный случай)": "Разбор проведён со всеми сменами, допуск к работам перепроверен, внеплановый инструктаж проведён.",
}
_INCIDENT_SHORT = {
    "НС (несчастный случай)": "Несчастный случай",
    "Near-miss": "Чуть не случилось",
}

_SIGNAL_TITLES = {
    "repeat": ("Целевой инструктаж по теме «{category}» для бригад {org}", "Мастер участка", 3),
    "spike": ("Внеплановая проверка участков {org}", "Инженер по ОТ", 3),
    "growth_yoy": ("Чаще проводить проверки на объектах {org} в ближайшие 30 дней", "Инженер по ОТ", 7),
}


def _ago(days: int, hour: int = 9) -> str:
    d = datetime.combine(_today() - timedelta(days=days), datetime.min.time()).replace(hour=hour)
    return d.isoformat(timespec="seconds")


def _seed_item(title, org_id, org_name, kind, ref, label, owner, due_days, status,
               created_days, done_days=None, result=None) -> dict:
    return {
        "id": _new_id(),
        "title": title,
        "org_id": org_id,
        "org_name": org_name,
        "source": {"kind": kind, "ref": ref, "label": label},
        "owner": owner,
        "due": (_today() + timedelta(days=due_days)).isoformat(),
        "status": status,
        "created_at": _ago(created_days),
        "done_at": _ago(done_days, 16) if done_days is not None else None,
        "result": result,
        "demo": True,
    }


def _incident_label(row) -> str:
    t = _INCIDENT_SHORT.get(row["type"], row["type"])
    return f"{t} {row['date']:%d.%m.%Y}, {row['location']}"


def _demo_seed() -> list[dict]:
    """6 демо-мер из текущих данных: 2 новые, 2 в работе (одна просрочена), 2 выполнены."""
    import pandas as pd

    import data_loader
    from insights import SERIOUS_TYPES, ACCIDENT_TYPE, signal_id, signal_sentence
    from ml.alerts import get_alerts
    from ml.risk_scorer import org_ratings

    inc = data_loader.load_incidents(with_simulated=False)
    aud = data_loader.load_korgau()
    end = data_loader.data_end(inc, aud)
    viol = aud[aud["obs_type"] == "Нарушение"]
    v12 = viol[viol["date"] > end - pd.DateOffset(months=12)]
    signals = [a for a in get_alerts() if a["rule"] != "improvement"]
    ratings = org_ratings()
    used_orgs: set[str] = set()
    items: list[dict] = []

    # 1. Новая — по самому срочному сигналу
    if signals:
        a = signals[0]
        tpl, owner, due = _SIGNAL_TITLES.get(a["rule"], ("Разобрать замечания в {org}", "Инженер по ОТ", 5))
        cat = (a.get("params") or {}).get("category", "")
        s = signal_sentence(a)
        items.append(_seed_item(tpl.format(org=a["org_name"], category=cat), a["org_id"], a["org_name"],
                                "signal", signal_id(a), s[:1].upper() + s[1:],
                                owner, due, "new", 1))
        used_orgs.add(a["org_id"])

    # 2. Новая — организация с худшим уровнем опасности («Опасно» / «Требует внимания»)
    hot = next((r for r in ratings if r["level"] in ("critical", "high")), ratings[0] if ratings else None)
    if hot:
        skip_cat = (signals[0].get("params") or {}).get("category") if signals else None
        cats = [c for c in v12[v12["org_id"] == hot["org_id"]]["category"].value_counts().index if c != skip_cat][:2]
        tail = f": {', '.join(f'«{c}»' for c in cats)}" if cats else ""
        label = "Уровень опасности: «Опасно»" if hot["level"] == "critical" else "Уровень опасности: «Требует внимания»"
        items.append(_seed_item(f"Внеплановая проверка всех участков {hot['org_name']}{tail}",
                                hot["org_id"], hot["org_name"], "manual", None, label,
                                "Инженер по ОТ", 7, "new", 2))
        used_orgs.add(hot["org_id"])

    serious = inc[inc["type"].isin(SERIOUS_TYPES)].sort_values("date", ascending=False)
    recent = serious[serious["date"] >= end - pd.Timedelta(days=30)]
    recent = recent.sort_values("type", key=lambda s: s != ACCIDENT_TYPE, kind="stable")  # НС первым

    # 3. В работе, просрочена — серьёзное происшествие за последние 30 дней
    first_inc_id = None
    if len(recent):
        r = recent.iloc[0]
        first_inc_id = r["id"]
        title = _INCIDENT_TITLES.get(r["type"], "Разбор происшествия на объекте «{location}»")
        items.append(_seed_item(title.format(location=r["location"], org=r["org_name"]),
                                r["org_id"], r["org_name"], "incident", r["id"], _incident_label(r),
                                "Начальник смены", -2, "in_progress", 9))

    # 4. В работе — организация с наибольшим числом замечаний, не исправленных в срок
    by_overdue = sorted((r for r in ratings if r["org_id"] not in used_orgs and r["overdue_count"] > 0),
                        key=lambda r: r["overdue_count"], reverse=True)
    if by_overdue:
        r = by_overdue[0]
        items.append(_seed_item(f"Закрыть замечания, не исправленные в срок, на объектах {r['org_name']}",
                                r["org_id"], r["org_name"], "manual", None, "Не исправлено в срок",
                                "Руководитель подрядчика", 5, "in_progress", 6))
        used_orgs.add(r["org_id"])

    # 5. Выполнена — более раннее серьёзное происшествие (30–120 дней назад)
    older = serious[(serious["date"] < end - pd.Timedelta(days=30))
                    & (serious["date"] >= end - pd.Timedelta(days=120))
                    & (serious["id"] != first_inc_id)]
    first_type = recent.iloc[0]["type"] if len(recent) else None
    older = older.sort_values("type", key=lambda s: s == first_type, kind="stable")  # другой вид — первым
    if len(older):
        r = older.iloc[0]
        title = _INCIDENT_TITLES.get(r["type"], "Разбор происшествия на объекте «{location}»")
        result = _INCIDENT_RESULTS.get(r["type"], "Проверка проведена, причины устранены, бригада проинструктирована.")
        items.append(_seed_item(title.format(location=r["location"], org=r["org_name"]),
                                r["org_id"], r["org_name"], "incident", r["id"], _incident_label(r),
                                "Инженер по ОТ", -20, "done", 35, done_days=22, result=result))

    # 6. Выполнена — обучение по самой частой категории замечаний в другой организации
    rest = v12[~v12["org_id"].isin(used_orgs)]
    if len(rest):
        top = rest.groupby(["org_id", "org_name", "category"]).size().sort_values(ascending=False)
        org_id, org_name, cat = top.index[0]
        items.append(_seed_item(f"Обучение и проверка знаний по теме «{cat}» для персонала {org_name}",
                                org_id, org_name, "manual", None, "Частые замечания на проверках",
                                "Руководитель подрядчика", -12, "done", 40, done_days=14,
                                result="Обучение проведено, проверка знаний сдана, протоколы переданы инженеру по ОТ."))
    return items

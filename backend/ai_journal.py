"""
Журнал ИИ (docs/NEW_IA.md, раздел 7.4): одна строка JSONL на каждый вызов модели.

Хранение: data/uploaded/ai_journal.jsonl (папка gitignored), ротация по размеру
(AI_JOURNAL_MAX_BYTES, по умолчанию 2 МБ): текущий файл переименовывается в .1, старый .1 удаляется.
Текст вопроса хранится обрезанным до 200 символов.

Использование:
    with ai_journal.track("chat", model=..., lang=..., question=...) as rec:
        resp = client.messages.create(...)
        rec.add_usage(resp)         # токены и стоимость, если API отдал usage (у CLI — нет)
        rec.tools.append("get_org")
"""
from __future__ import annotations

import json
import os
import threading
import time
from contextlib import contextmanager
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any, Optional

import config_store

JOURNAL_FILE = "ai_journal.jsonl"
MAX_BYTES = int(os.getenv("AI_JOURNAL_MAX_BYTES", str(2 * 1024 * 1024)))
QUESTION_MAX = 200

# Цены $ за 1 млн токенов (вход, выход) — первая сторона API Anthropic, ноябрь 2026.
PRICES_USD_PER_MTOK = {
    "claude-opus-5-5": (4.0, 20.0),
    "claude-opus-5": (5.0, 25.0),
    "claude-opus-4-8": (5.0, 25.0),
    "claude-opus-4-7": (5.0, 25.0),
    "claude-opus-4-6": (5.0, 25.0),
    "claude-sonnet-5-5": (2.0, 10.0),
    "claude-sonnet-5": (2.0, 10.0),
    "claude-sonnet-4-6": (3.0, 15.0),
    "claude-haiku-5-5": (0.10, 0.50),
    "claude-haiku-4-5": (1.0, 5.0),
}
# Чтение из кэша — 10 % цены входа, запись в кэш (5 мин) — 125 %.
CACHE_READ_FACTOR = 0.1
CACHE_WRITE_FACTOR = 1.25

_lock = threading.Lock()
STORE_DIR: Optional[Path] = None  # тесты подменяют; None → config_store.UPLOAD_DIR


def _dir() -> Path:
    return STORE_DIR or config_store.UPLOAD_DIR


def path() -> Path:
    return _dir() / JOURNAL_FILE


def estimate_cost_usd(model: str, usage: dict) -> Optional[float]:
    price = PRICES_USD_PER_MTOK.get(model or "")
    if price is None or not usage:
        return None
    p_in, p_out = price
    cost = (usage.get("input_tokens", 0) * p_in
            + usage.get("cache_read_input_tokens", 0) * p_in * CACHE_READ_FACTOR
            + usage.get("cache_creation_input_tokens", 0) * p_in * CACHE_WRITE_FACTOR
            + usage.get("output_tokens", 0) * p_out) / 1_000_000
    return round(cost, 6)


def _usage_dict(resp: Any) -> Optional[dict]:
    """usage из ответа SDK (объект) или из сырого JSON (dict). Нет usage (CLI) → None."""
    if resp is None:
        return None
    u = resp.get("usage") if isinstance(resp, dict) else getattr(resp, "usage", None)
    if u is None:
        return None
    get = (lambda k: u.get(k)) if isinstance(u, dict) else (lambda k: getattr(u, k, None))
    out = {}
    for k in ("input_tokens", "output_tokens", "cache_read_input_tokens", "cache_creation_input_tokens"):
        v = get(k)
        if isinstance(v, (int, float)):
            out[k] = int(v)
    return out or None


class Record:
    def __init__(self, endpoint: str, model: str, lang: str, question: Optional[str], backend: str):
        self.started = time.perf_counter()
        self.data: dict = {
            "ts": datetime.now().isoformat(timespec="seconds"),
            "endpoint": endpoint,
            "backend": backend,
            "model": model,
            "model_reason": None,
            "lang": lang,
            "question_len": len(question) if question else 0,
            "question": (question[:QUESTION_MAX] if question else None),
            "tools": [],
            "steps": 0,
            "duration_ms": None,
            "tokens_in": None,
            "tokens_out": None,
            "cost_usd": None,
            "injection": False,
            "injection_where": [],
            "error": None,
        }
        self._usage: dict = {}

    @property
    def tools(self) -> list:
        return self.data["tools"]

    def set(self, **kw) -> None:
        self.data.update(kw)

    def add_usage(self, resp: Any) -> None:
        self.data["steps"] += 1
        u = _usage_dict(resp)
        if not u:
            return
        for k, v in u.items():
            self._usage[k] = self._usage.get(k, 0) + v

    def set_injection(self, guard_dict: dict) -> None:
        if guard_dict.get("flagged"):
            self.data["injection"] = True
            self.data["injection_where"] = list(guard_dict.get("where") or [])
            self.data["injection_rules"] = list(guard_dict.get("rules") or [])

    def finish(self, error: Optional[str] = None) -> dict:
        if error and not self.data["error"]:
            self.data["error"] = error[:300]
        self.data["duration_ms"] = int((time.perf_counter() - self.started) * 1000)
        if self._usage and self.data["backend"] == "api":
            self.data["tokens_in"] = (self._usage.get("input_tokens", 0) + self._usage.get("cache_read_input_tokens", 0)
                                      + self._usage.get("cache_creation_input_tokens", 0))
            self.data["tokens_out"] = self._usage.get("output_tokens", 0)
            self.data["cost_usd"] = estimate_cost_usd(self.data["model"], self._usage)
        return self.data


def _backend_of_client() -> str:
    try:
        from anthropic_client import backend_name
        return backend_name()
    except Exception:
        return "unknown"


def write(entry: dict) -> None:
    line = json.dumps(entry, ensure_ascii=False, default=str)
    with _lock:
        p = path()
        p.parent.mkdir(parents=True, exist_ok=True)
        try:
            if p.exists() and p.stat().st_size + len(line) > MAX_BYTES:
                backup = p.with_suffix(p.suffix + ".1")
                if backup.exists():
                    backup.unlink()
                p.replace(backup)
        except OSError:
            pass  # ротация не должна ронять ответ ИИ
        with open(p, "a", encoding="utf-8") as f:
            f.write(line + "\n")


@contextmanager
def track(endpoint: str, *, model: str, lang: str = "ru", question: Optional[str] = None,
          backend: Optional[str] = None):
    """Контекст одного вызова ИИ: пишет запись в журнал при выходе (в том числе при ошибке)."""
    rec = Record(endpoint, model, lang, question, backend or _backend_of_client())
    try:
        yield rec
    except BaseException as e:
        detail = getattr(e, "detail", None) or str(e) or type(e).__name__
        rec.finish(error=str(detail))
        _safe_write(rec.data)
        raise
    rec.finish()
    _safe_write(rec.data)


def _safe_write(entry: dict) -> None:
    try:
        write(entry)
    except Exception:  # журнал — наблюдаемость, ответ пользователю важнее
        pass


# ─── Чтение ───────────────────────────────────────────────────────────────────

def _read_lines(p: Path) -> list[dict]:
    if not p.exists():
        return []
    out = []
    with open(p, encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line:
                continue
            try:
                out.append(json.loads(line))
            except json.JSONDecodeError:
                continue
    return out


def entries() -> list[dict]:
    """Все записи (старый файл .1 + текущий), от старых к новым."""
    with _lock:
        p = path()
        return _read_lines(p.with_suffix(p.suffix + ".1")) + _read_lines(p)


def latest(limit: int = 50) -> list[dict]:
    items = entries()
    return list(reversed(items[-limit:])) if limit > 0 else []


def stats(days: int = 7, now: Optional[datetime] = None) -> dict:
    now = now or datetime.now()
    since = now - timedelta(days=days)
    items = []
    for e in entries():
        try:
            if datetime.fromisoformat(e["ts"]) >= since:
                items.append(e)
        except (KeyError, ValueError):
            continue
    durations = [e["duration_ms"] for e in items if isinstance(e.get("duration_ms"), (int, float))]
    costs = [e["cost_usd"] for e in items if isinstance(e.get("cost_usd"), (int, float))]

    def _count(key: str) -> dict:
        out: dict = {}
        for e in items:
            k = e.get(key) or "—"
            out[k] = out.get(k, 0) + 1
        return out

    tools: dict = {}
    for e in items:
        for t in e.get("tools") or []:
            tools[t] = tools.get(t, 0) + 1
    return {
        "days": days,
        "since": since.isoformat(timespec="seconds"),
        "calls": len(items),
        "avg_duration_ms": int(sum(durations) / len(durations)) if durations else None,
        "cost_usd": round(sum(costs), 4) if costs else 0.0,
        "calls_with_cost": len(costs),
        "tokens_in": sum(e.get("tokens_in") or 0 for e in items),
        "tokens_out": sum(e.get("tokens_out") or 0 for e in items),
        "errors": sum(1 for e in items if e.get("error")),
        "injections": sum(1 for e in items if e.get("injection")),
        "by_endpoint": _count("endpoint"),
        "by_model": _count("model"),
        "by_backend": _count("backend"),
        "tools": tools,
    }

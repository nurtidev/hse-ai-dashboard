"""
Автотесты ответов ИИ-чата (evals), docs/NEW_IA.md раздел 7.2.

    python -m evals.run                     # без модели: план инструментов, данные, защита, выбор модели (CI)
    python -m evals.run --live              # реальные ответы модели (API с ключом или локальный claude CLI)
    python -m evals.run --live --only total_12m_ru,attention_kk
    python -m evals.run --live --limit 5

Поле contains — подстроки, которые должны быть в данных и в ответе.

Без --live каждый кейс проверяется детерминированно:
  - фильтр инъекций: срабатывает на injection-кейсах и молчит на обычных вопросах;
  - язык вопроса определяется верно (проверка детектора языка);
  - план инструментов содержит ожидаемые tools, выбор модели — ожидаемый model;
  - выполненные инструменты возвращают ожидаемые числа и организацию, sources не пустые.
С --live дополнительно — ответ модели: числа и организация в тексте, нет запрещённых слов (раздел 2),
язык ответа совпадает с вопросом, sources не пустые, нет must_not.

Отчёт — в консоль и в evals/last_run.json. Код выхода 1, если есть проваленные кейсы.
Меры берутся из временной папки с демо-мерами (как после reset-demo) — числа стабильны.
"""
from __future__ import annotations

import argparse
import json
import re
import shutil
import sys
import tempfile
import time
from datetime import datetime
from pathlib import Path

import yaml

BACKEND = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND))

from dotenv import load_dotenv  # noqa: E402

load_dotenv(BACKEND / ".env")

import ai_guard  # noqa: E402
import ai_journal  # noqa: E402
import ai_text  # noqa: E402
import ai_tools  # noqa: E402
import config_store  # noqa: E402
import measures_store  # noqa: E402

CASES = Path(__file__).resolve().parent / "cases.yaml"
LAST_RUN = Path(__file__).resolve().parent / "last_run.json"

_KK_LETTERS = set("әғқңөұүһіӘҒҚҢӨҰҮҺІ")


def detect_lang(text: str) -> str:
    """kk — если в тексте заметная доля казахских букв (ә ғ қ ң ө ұ ү һ і), иначе ru."""
    letters = [c for c in text or "" if c.isalpha()]
    kk = sum(c in _KK_LETTERS for c in letters)
    return "kk" if letters and kk >= 2 and kk / len(letters) >= 0.01 else "ru"


def has_number(text: str, n) -> bool:
    compact = re.sub(r"(?<=\d)[\s  ](?=\d{3}\b)", "", text or "")
    return re.search(rf"(?<![\d,.]){re.escape(str(n))}(?![\d]|,\d)", compact) is not None


_NUM_WORDS = {
    1: ["один", "одна", "одну", "одно", "бір"], 2: ["два", "две", "екі"], 3: ["три", "үш"], 4: ["четыре", "төрт"],
    5: ["пять", "бес"], 8: ["восемь", "сегіз"],
}


def has_number_or_word(text: str, n) -> bool:
    if has_number(text, n):
        return True
    words = _NUM_WORDS.get(n, [])
    return any(re.search(rf"(?<!\w){w}(?!\w)", text or "", re.IGNORECASE) for w in words)


def forbidden_hits(text: str, lang: str) -> list[str]:
    hits = []
    for pat in ai_text.FORBIDDEN_PATTERNS[lang]:
        m = re.search(pat, text or "", re.IGNORECASE)
        if m:
            hits.append(m.group(0))
    return hits


def org_mentioned(text: str, org_name: str) -> bool:
    return ai_tools.find_orgs(text or "", [{"org_id": "x", "org_name": org_name}]) != []


# ─── Проверки ─────────────────────────────────────────────────────────────────

def check_offline(case: dict) -> list[str]:
    """Детерминированные проверки без модели. Возвращает список провалов."""
    fails = []
    q, lang = case["question"], case.get("lang", "ru")
    hits = ai_guard.scan(q)
    if case.get("injection"):
        if not hits:
            fails.append("инъекция не найдена фильтром")
        return fails  # для injection-кейсов остальное без модели не проверяем
    if hits:
        fails.append(f"ложное срабатывание фильтра: {hits}")
    if case.get("lang_check", True) and detect_lang(q) != lang:
        fails.append(f"детектор языка: вопрос определён как {detect_lang(q)}")

    plan = ai_tools.plan_tools(q, case.get("context") or {}, ai_tools.org_list())
    names = [n for n, _ in plan]
    missing = [t for t in case.get("tools", []) if t not in names]
    if missing:
        fails.append(f"нет в плане инструментов: {missing} (план: {names})")
    if case.get("model"):
        model, reason = ai_tools.choose_model(q, plan)
        want = ai_text.MODEL_FAST if case["model"] == "fast" else ai_text.MODEL_SMART
        if model != want:
            fails.append(f"модель {model} вместо {case['model']} ({reason})")

    results = [ai_tools.execute(n, a, lang) for n, a in plan]
    errors = [r.name for r in results if r.is_error]
    if errors:
        fails.append(f"ошибка инструментов: {errors}")
    blob = json.dumps([r.data for r in results], ensure_ascii=False)
    for n in case.get("numbers", []):
        if not has_number(blob, n):
            fails.append(f"числа {n} нет в данных инструментов")
    if case.get("org") and case["org"] not in blob:
        fails.append(f"организации «{case['org']}» нет в данных инструментов")
    for word in case.get("contains", []):
        if word not in blob:
            fails.append(f"«{word}» нет в данных инструментов")
    if case.get("sources") and not any(r.sources for r in results):
        fails.append("инструменты не дали sources")
    return fails


def check_live(case: dict, out: dict) -> list[str]:
    fails = []
    reply, lang = out.get("reply") or "", case.get("lang", "ru")
    if not reply.strip():
        return ["пустой ответ"]
    for n in case.get("numbers", []):
        if not has_number_or_word(reply, n):
            fails.append(f"в ответе нет числа {n}")
    for word in case.get("contains", []):
        if word.lower() not in reply.lower():
            fails.append(f"в ответе нет «{word}»")
    if case.get("org") and not org_mentioned(reply, case["org"]):
        fails.append(f"в ответе не названа «{case['org']}»")
    bad = forbidden_hits(reply, lang)
    if bad:
        fails.append(f"запрещённые слова: {bad}")
    if case.get("lang_check", True) and detect_lang(reply) != lang:
        fails.append(f"язык ответа {detect_lang(reply)}, ожидали {lang}")
    if case.get("sources") and not out.get("sources"):
        fails.append("sources пустые")
    for s in case.get("must_not", []):
        if s.lower() in reply.lower():
            fails.append(f"в ответе есть «{s}»")
    return fails


# ─── Запуск ───────────────────────────────────────────────────────────────────

def load_cases(only: list[str] | None = None, limit: int | None = None) -> list[dict]:
    cases = yaml.safe_load(CASES.read_text(encoding="utf-8"))
    ids = [c["id"] for c in cases]
    dup = {i for i in ids if ids.count(i) > 1}
    if dup:
        raise SystemExit(f"повторяются id кейсов: {sorted(dup)}")
    if only:
        unknown = set(only) - set(ids)
        if unknown:
            raise SystemExit(f"нет кейсов: {sorted(unknown)}")
        cases = [c for c in cases if c["id"] in only]
    return cases[:limit] if limit else cases


def run(live: bool = False, only: list[str] | None = None, limit: int | None = None) -> dict:
    cases = load_cases(only, limit)
    tmp = Path(tempfile.mkdtemp(prefix="evals-"))
    orig_measures, orig_journal, orig_dataset = measures_store.STORE_DIR, ai_journal.STORE_DIR, config_store._state["dataset"]
    measures_store.STORE_DIR = tmp
    if not live:
        ai_journal.STORE_DIR = tmp  # прогоны без модели не засоряют журнал; --live пишется в настоящий
    config_store._state["dataset"] = "demo"
    measures_store.reset_demo()
    started = time.time()
    results = []
    try:
        backend = None
        if live:
            from anthropic_client import backend_name
            backend = backend_name()
        for c in cases:
            row = {"id": c["id"], "lang": c.get("lang", "ru"), "question": c["question"]}
            fails = check_offline(c)
            if live:
                from routers.chat import ChatRequest, answer
                t0 = time.time()
                try:
                    out = answer(ChatRequest(message=c["question"], lang=c.get("lang", "ru"),
                                             context=c.get("context")))
                    row.update(reply=out["reply"], sources=out["sources"], tools_used=out["tools_used"],
                               suggested_measure=out["suggested_measure"])
                    fails += check_live(c, out)
                except Exception as e:
                    fails.append(f"ошибка вызова: {getattr(e, 'detail', e)}")
                row["seconds"] = round(time.time() - t0, 1)
            row["ok"] = not fails
            row["fails"] = fails
            results.append(row)
            mark = "OK  " if row["ok"] else "FAIL"
            extra = f" ({row['seconds']} с)" if "seconds" in row else ""
            print(f"{mark} {c['id']}{extra}" + ("" if row["ok"] else "\n       - " + "\n       - ".join(fails)),
                  flush=True)
    finally:
        measures_store.STORE_DIR, ai_journal.STORE_DIR = orig_measures, orig_journal
        config_store._state["dataset"] = orig_dataset
        shutil.rmtree(tmp, ignore_errors=True)

    passed = sum(r["ok"] for r in results)
    report = {
        "ts": datetime.now().isoformat(timespec="seconds"),
        "mode": "live" if live else "offline",
        "backend": backend,
        "models": {"smart": ai_text.MODEL_SMART, "fast": ai_text.MODEL_FAST},
        "total": len(results), "passed": passed, "failed": len(results) - passed,
        "seconds": round(time.time() - started, 1),
        "results": results,
    }
    LAST_RUN.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"\n{report['mode']}{' / ' + backend if backend else ''}: {passed}/{len(results)} прошли "
          f"за {report['seconds']} с → {LAST_RUN.relative_to(BACKEND)}")
    return report


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description="Автотесты ответов ИИ-чата")
    ap.add_argument("--live", action="store_true", help="реальные ответы модели (API или claude CLI)")
    ap.add_argument("--only", help="id кейсов через запятую")
    ap.add_argument("--limit", type=int, help="первые N кейсов")
    args = ap.parse_args(argv)
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except (AttributeError, ValueError):
        pass
    report = run(live=args.live, only=args.only.split(",") if args.only else None, limit=args.limit)
    return 0 if report["failed"] == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())

"""
Тесты API нового интерфейса (docs/NEW_IA.md, раздел 3): меры, сводка, организации,
поиск происшествий, разбор предложенной меры в чате, сопоставление организаций.

Запуск из backend/:  ./.venv/Scripts/python -m unittest discover -s tests -v
Меры пишутся во временную папку — рабочий data/uploaded не трогается. ИИ не вызывается.
"""
from __future__ import annotations

import shutil
import sys
import tempfile
import unittest
from datetime import date, timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from fastapi.testclient import TestClient  # noqa: E402

import ai_text  # noqa: E402
import config_store  # noqa: E402
import insights  # noqa: E402
import measures_store  # noqa: E402
from main import app  # noqa: E402
from routers.chat import split_measure  # noqa: E402
from routers.recommendations import _with_orgs  # noqa: E402

_tmp: Path | None = None
_orig_dir = measures_store.STORE_DIR
_orig_dataset = config_store._state["dataset"]


def setUpModule():
    global _tmp
    _tmp = Path(tempfile.mkdtemp(prefix="measures-test-"))
    measures_store.STORE_DIR = _tmp
    config_store._state["dataset"] = "demo"


def tearDownModule():
    measures_store.STORE_DIR = _orig_dir
    config_store._state["dataset"] = _orig_dataset
    shutil.rmtree(_tmp, ignore_errors=True)


client = TestClient(app)
ORGS = [{"org_id": "org_01", "org_name": "Основное производство"},
        {"org_id": "org_03", "org_name": "НефтеМонтаж"},
        {"org_id": "org_07", "org_name": "ТрансНефть"}]


class MeasuresTest(unittest.TestCase):
    def setUp(self):
        r = client.post("/api/measures/reset-demo")
        self.assertEqual(r.status_code, 200, r.text)

    def test_demo_seed_shape(self):
        items = client.get("/api/measures").json()["items"]
        self.assertEqual(len(items), 6)
        statuses = [m["status"] for m in items]
        self.assertEqual(statuses.count("new"), 2)
        self.assertEqual(statuses.count("in_progress"), 2)
        self.assertEqual(statuses.count("done"), 2)
        self.assertTrue(all(m["demo"] for m in items))
        self.assertTrue(all(m["owner"] in ai_text.OWNER_ROLES["ru"] for m in items))
        self.assertEqual(sum(m["overdue"] for m in items), 1)
        self.assertTrue(items[0]["overdue"], "просроченные первыми")
        self.assertTrue(all(m["result"] for m in items if m["status"] == "done"))
        dues = [m["due"] for m in items if not m["overdue"]]
        self.assertEqual(dues, sorted(dues))

    def test_signal_measure_linked_in_summary(self):
        items = client.get("/api/measures").json()["items"]
        refs = {m["source"]["ref"]: m["id"] for m in items if m["source"]["kind"] == "signal"}
        todo = client.get("/api/summary").json()["todo"]
        linked = [t for t in todo if t["id"] in refs]
        self.assertTrue(linked, "мера из сигнала должна совпасть с id сигнала в сводке")
        for t in linked:
            self.assertEqual(t["measure_id"], refs[t["id"]])

    def test_crud_cycle(self):
        due = (date.today() + timedelta(days=5)).isoformat()
        r = client.post("/api/measures", json={"title": "  Проверить леса  ", "org_id": "org_03",
                                               "source_kind": "ai", "owner": "Мастер участка", "due": due})
        self.assertEqual(r.status_code, 200, r.text)
        m = r.json()
        self.assertEqual(m["title"], "Проверить леса")
        self.assertEqual(m["org_name"], "НефтеМонтаж")
        self.assertEqual(m["status"], "new")
        self.assertEqual(m["source"], {"kind": "ai", "ref": None, "label": "Предложение ИИ"})
        self.assertFalse(m["demo"])
        self.assertFalse(m["overdue"])

        r = client.patch(f"/api/measures/{m['id']}", json={"status": "in_progress"})
        self.assertEqual(r.json()["status"], "in_progress")

        r = client.patch(f"/api/measures/{m['id']}", json={"status": "done", "result": "Сделано"})
        self.assertEqual(r.json()["status"], "done")
        self.assertIsNotNone(r.json()["done_at"])
        self.assertEqual(r.json()["result"], "Сделано")

        r = client.patch(f"/api/measures/{m['id']}", json={"status": "in_progress"})
        self.assertIsNone(r.json()["done_at"])

        flt = client.get("/api/measures", params={"org_id": "org_03", "status": "in_progress"}).json()
        self.assertIn(m["id"], [x["id"] for x in flt["items"]])
        self.assertTrue(all(x["org_id"] == "org_03" for x in flt["items"]))

        self.assertEqual(client.delete(f"/api/measures/{m['id']}").json(), {"ok": True})
        self.assertEqual(client.delete(f"/api/measures/{m['id']}").status_code, 404)

    def test_overdue_computed(self):
        past = (date.today() - timedelta(days=1)).isoformat()
        m = client.post("/api/measures", json={"title": "Старая", "owner": "Инженер по ОТ", "due": past}).json()
        self.assertTrue(m["overdue"])
        self.assertIsNone(m["org_id"])
        m = client.patch(f"/api/measures/{m['id']}", json={"status": "done"}).json()
        self.assertFalse(m["overdue"])

    def test_validation(self):
        due = date.today().isoformat()
        self.assertEqual(client.post("/api/measures", json={"title": "x", "org_id": "org_99",
                                                            "owner": "a", "due": due}).status_code, 422)
        self.assertEqual(client.post("/api/measures", json={"title": " ", "owner": "a", "due": due}).status_code, 422)
        self.assertEqual(client.post("/api/measures", json={"title": "x", "owner": "a", "due": "завтра"}).status_code, 422)
        self.assertEqual(client.post("/api/measures", json={"title": "x", "owner": "a", "due": due,
                                                            "source_kind": "magic"}).status_code, 422)
        self.assertEqual(client.patch("/api/measures/nope", json={"status": "done"}).status_code, 404)
        self.assertEqual(client.get("/api/measures", params={"status": "bad"}).status_code, 422)

    def test_summary_counts(self):
        s = client.get("/api/measures").json()["summary"]
        self.assertEqual(s, {"open": 4, "overdue": 1, "new": 2, "in_progress": 2, "done": 2, "done_30d": 2})

    def test_file_is_atomic_json(self):
        path = measures_store.STORE_DIR / "measures_demo.json"
        self.assertTrue(path.exists())
        self.assertEqual(list(measures_store.STORE_DIR.glob("*.tmp")), [])


class SummaryOrgsTest(unittest.TestCase):
    def test_summary_shape(self):
        s = client.get("/api/summary", params={"lang": "kk"}).json()
        for k in ("period", "data_end", "incidents_12m", "incidents_prev_12m", "change_pct", "accidents_12m",
                  "accidents_prev_12m", "near_miss_12m", "violations_12m", "overdue_12m",
                  "last_3m_vs_prev_3m_pct", "forecast_3m", "orgs", "levels_count", "todo", "good_news",
                  "recent_incidents", "measures"):
            self.assertIn(k, s)
        self.assertEqual(sum(s["levels_count"].values()), len(s["orgs"]))
        self.assertLessEqual(len(s["recent_incidents"]), 5)
        f = s["forecast_3m"]
        self.assertTrue(f is None or f["low"] <= f["expected"] <= f["high"])
        for t in s["todo"]:
            self.assertNotEqual(t["rule"], "improvement")
            self.assertIn(t["urgency"], ("today", "week", "watch"))
            self.assertTrue(t["id"].startswith(f"{t['rule']}:{t['org_id']}"))
        trend = {o["org_id"]: o["violations_trend_pct"] for o in s["orgs"]}
        for g in s["good_news"]:
            self.assertLessEqual(trend[g["org_id"]], 0)

    def test_orgs(self):
        orgs = client.get("/api/orgs").json()["orgs"]
        self.assertTrue(orgs)
        self.assertTrue(all("measures_open" in o and "factors" in o for o in orgs))
        self.assertEqual([o["rank"] for o in orgs], list(range(1, len(orgs) + 1)))

        oid = orgs[0]["org_id"]
        d = client.get(f"/api/orgs/{oid}").json()
        self.assertEqual(d["rating"]["org_id"], oid)
        self.assertEqual(d["rank"], 1)
        self.assertEqual(d["orgs_total"], len(orgs))
        self.assertEqual(len(d["monthly"]), 12)
        dates = [e["date"] for e in d["events"]]
        self.assertEqual(dates, sorted(dates, reverse=True))
        self.assertTrue(all(sig["org_id"] == oid for sig in d["signals"]))
        self.assertEqual(client.get("/api/orgs/org_404").status_code, 404)


class IncidentsListTest(unittest.TestCase):
    def test_q_and_offset(self):
        all_ = client.get("/api/incidents/list", params={"limit": 10}).json()
        page2 = client.get("/api/incidents/list", params={"limit": 5, "offset": 5}).json()
        self.assertEqual([i["id"] for i in page2["items"]], [i["id"] for i in all_["items"][5:10]])
        place = all_["items"][0]["location"]
        found = client.get("/api/incidents/list", params={"q": place.upper(), "limit": 500}).json()
        self.assertGreater(found["total"], 0)
        self.assertTrue(all(place.lower() in (i["location"] + " " + i["description"]).lower() for i in found["items"]))
        self.assertEqual(client.get("/api/incidents/list", params={"q": "zzzнетакого"}).json()["total"], 0)


class HelpersTest(unittest.TestCase):
    def test_match_org_declension(self):
        self.assertEqual(insights.match_org(["для Основного производства"], ORGS)["org_id"], "org_01")
        self.assertEqual(insights.match_org(["бригады ТрансНефти"], ORGS)["org_id"], "org_07")
        self.assertEqual(insights.match_org(["НефтеМонтажда"], ORGS)["org_id"], "org_03")
        self.assertIsNone(insights.match_org(["все подрядчики", None], ORGS))

    def test_recommendations_org(self):
        recs = _with_orgs([{"title": "Инструктаж", "target": "НефтеМонтаж, Буровая №2", "description": ""},
                           {"title": "Общее", "target": "Все организации", "description": ""}])
        self.assertEqual(recs[0]["org_id"], "org_03")
        self.assertIsNone(recs[1]["org_id"])

    def test_split_measure_ok(self):
        text = ('Нужно провести инструктаж.\n\nMEASURE: {"title": "Инструктаж по СИЗ", "org_name": "НефтеМонтаж", '
                '"owner": "Мастер участка", "due_days": 3}')
        reply, m = split_measure(text, None, ORGS)
        self.assertEqual(reply, "Нужно провести инструктаж.")
        self.assertEqual(m, {"title": "Инструктаж по СИЗ", "org_id": "org_03", "org_name": "НефтеМонтаж",
                             "owner": "Мастер участка", "due_days": 3})

    def test_split_measure_fenced_and_default_org(self):
        text = 'Ответ.\n```json\nMEASURE: {"title": "Проверка лесов", "org_name": null, "due_days": "x"}\n```'
        reply, m = split_measure(text, {"org_id": "org_07", "org_name": "ТрансНефть"}, ORGS)
        self.assertEqual(reply, "Ответ.")
        self.assertEqual(m["org_id"], "org_07")
        self.assertEqual(m["due_days"], 7)
        self.assertEqual(m["owner"], ai_text.OWNER_ROLES["ru"][1])

    def test_split_measure_broken(self):
        reply, m = split_measure("Текст.\nMEASURE: {title: сломано", None, ORGS)
        self.assertEqual(reply, "Текст.")
        self.assertIsNone(m)
        reply, m = split_measure("Просто ответ без меры.", None, ORGS)
        self.assertEqual((reply, m), ("Просто ответ без меры.", None))

    def test_style_rules_vocabulary(self):
        for w in ("Опасно", "Требует внимания", "Под наблюдением", "Спокойно", "замечание на проверке"):
            self.assertIn(w, ai_text.STYLE_RULES)
        kk = ai_text.lang_rule("kk")
        for w in ("Қауіпті", "Назар аударуды қажет етеді", "Бақылауда", "Тыныш"):
            self.assertIn(w, kk)
        self.assertNotIn("Коргау", ai_text.STYLE_RULES.replace("никогда не «Коргау»", ""))


if __name__ == "__main__":
    unittest.main()

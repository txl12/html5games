"""Cross-account ranking, fresh rolls, migration and battle snapshot checks."""
from contextlib import closing
from copy import deepcopy
import json
from pathlib import Path
import sqlite3
import tempfile
import threading
import unittest
from unittest.mock import patch

import distinction
import engine
import server
from test_game import Browser
from test_progress import commands


def specimen(aptitude, growth, **individual):
    rates = dict.fromkeys(distinction.ATTRS, aptitude)
    rates.update(individual)
    return dict(aptitude=round(sum(rates.values()) / len(rates), 1), aptitudes=rates,
                growthRate=growth)


def sample(aptitude, growth, **overrides):
    return {"deputyData": {"zhaoyun": specimen(aptitude, growth), **overrides}}


class DistinctionRules(unittest.TestCase):
    def compare(self, *profiles):
        with closing(sqlite3.connect(":memory:")) as conn:
            conn.execute("CREATE TABLE accounts(id INTEGER PRIMARY KEY, player TEXT)")
            conn.executemany("INSERT INTO accounts(id, player) VALUES(?,?)",
                             [(i, json.dumps(p)) for i, p in enumerate(profiles)])
            conn.commit()
            with conn:
                conn.execute("BEGIN IMMEDIATE")
                for owner, p in enumerate(profiles):
                    distinction.refresh(conn, owner, p)
            return [p["deputyData"]["zhaoyun"]["trueGeneral"] for p in profiles]

    def test_growth_outweighs_every_other_stat(self):
        self.assertEqual(self.compare(sample(100, 96), sample(90, 97)), [False, True])

    def test_equal_growth_uses_composite_not_level(self):
        weaker = sample(92, 98)
        weaker["deputyData"]["zhaoyun"].update(level=60, added={"atk": 177})
        self.assertEqual(self.compare(weaker, sample(95, 98)), [False, True])

    def test_two_nonmax_ties_and_template_separation(self):
        p = sample(94, 93, guanyu=specimen(100, 100))
        q = sample(94, 93, guanyu=specimen(91, 97))
        lower = sample(100, 92)
        self.assertEqual(self.compare(p, q, lower), [True, True, False])
        self.assertTrue(p["deputyData"]["guanyu"]["trueGeneral"])
        self.assertFalse(q["deputyData"]["guanyu"]["trueGeneral"])
        self.assertEqual(self.compare(sample(90, 88)), [True])

    def test_separate_aptitudes_weights_and_legacy(self):
        with patch("distinction.secrets.randbelow", side_effect=[0, 1, 2, 3, 4, 12]):
            d = distinction.roll()
        self.assertEqual((d["aptitude"], d["growthRate"]), (92, 100))
        a, b = specimen(95, 97, atk=100), specimen(95, 97, mag=100)
        physical = dict.fromkeys(distinction.ATTRS, 0) | {"atk": 1}
        magic = dict.fromkeys(distinction.ATTRS, 0) | {"mag": 1}
        self.assertGreater(distinction.rank("zhaoyun", a, physical),
                           distinction.rank("zhaoyun", b, physical))
        self.assertLess(distinction.rank("zhaoyun", a, magic),
                        distinction.rank("zhaoyun", b, magic))
        old = {"deputyData": {"zhaoyun": {"trueGeneral": True},
                              "guanyu": {"trueGeneral": False}}}
        distinction.ensure(old)
        for name, expected in [("guanyu", (94, 90)), ("zhaoyun", (100, 100))]:
            entry = old["deputyData"][name]
            entry["trueGeneral"] = not entry["trueGeneral"]
            distinction.ensure(old)
            self.assertEqual((entry["aptitude"], entry["growthRate"]), expected)

    def test_comparison_uses_pending_row_inside_transaction(self):
        with closing(sqlite3.connect(":memory:")) as conn:
            conn.execute("CREATE TABLE accounts(id INTEGER PRIMARY KEY, player TEXT)")
            conn.execute("INSERT INTO accounts VALUES(1, ?)", (json.dumps(sample(100, 100)),))
            conn.execute("INSERT INTO accounts VALUES(2, ?)", (json.dumps(sample(91, 92)),))
            conn.commit()
            one = sample(92, 93)
            conn.execute("BEGIN IMMEDIATE")
            distinction.refresh(conn, 1, one)
            self.assertTrue(one["deputyData"]["zhaoyun"]["trueGeneral"])
            conn.execute("UPDATE accounts SET player=? WHERE id=2", (json.dumps(sample(97, 96)),))
            distinction.refresh(conn, 1, one)
            self.assertFalse(one["deputyData"]["zhaoyun"]["trueGeneral"])
            conn.rollback()
            distinction.refresh(conn, 1, one)
            self.assertTrue(one["deputyData"]["zhaoyun"]["trueGeneral"])


class DistinctionHTTP(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.db = Path(self.temp.name) / "test.sqlite3"
        self.http = server.GameServer(0, self.db)
        self.worker = threading.Thread(target=self.http.serve_forever, args=(0.02,), daemon=True)
        self.worker.start()

    def tearDown(self):
        self.http.shutdown()
        self.http.server_close()
        self.worker.join(timeout=3)
        self.temp.cleanup()

    def create(self, name, grade):
        client = Browser(self.http.server_port)
        with patch("distinction.roll", side_effect=lambda: deepcopy(grade)):
            credentials = client.join("role_" + name, name)
        return client, credentials

    def test_own_view_updates_frozen_battle_never_changes(self):
        a, creds = self.create("Alpha", specimen(94, 96))
        first = a.call("state")
        ally = first["player"]["ally"]
        self.assertTrue(ally["trueGeneral"])
        self.assertEqual((ally["growthRate"], ally["aptitude"]), (96, 94))
        started = a.call("start", {"stage": "easy"})
        snap = started["battle"]
        self.assertTrue(snap["units"][1]["trueGeneral"])
        b, _ = self.create("Bravo", specimen(90, 97))
        current = a.call("state")
        self.assertEqual(snap, current["battle"])
        self.assertFalse(current["player"]["ally"]["trueGeneral"])
        self.assertTrue(b.call("state")["player"]["ally"]["trueGeneral"])
        self.assertEqual(current["player"]["ally"]["stats"], ally["stats"])
        self.assertNotIn("bravo", json.dumps(current).lower())
        self.assertNotIn("alpha", json.dumps(b.call("state")).lower())
        self.assertEqual(set(current["player"]["ally"]["distinction"]),
                         {"scope", "reason", "matched", "version", "score"})
        a.call("logout", {})
        self.assertEqual(current, a.call("login", creds))
        while current["battle"]["status"] == "active":
            current = a.call("turn", commands(current["battle"]))
        replay = a.call("replay?id=" + snap["id"])
        self.assertTrue(replay["verified"])
        self.assertEqual(replay["battle"], current["battle"])
        self.assertTrue(replay["initial"]["deputyData"]["zhaoyun"]["trueGeneral"])
        self.assertFalse(current["player"]["ally"]["trueGeneral"])
        b.call("replay?id=" + snap["id"], expected=404)
        status, _ = a.raw("/api/quality", b'{"trueGeneral":true}')
        self.assertIn(status, (404, 409))
        again = a.call("start", {"stage": "easy"})
        self.assertFalse(again["battle"]["units"][1]["trueGeneral"])

    def test_tied_profiles_and_better_score(self):
        a, _ = self.create("Slate", specimen(94, 95))
        b, _ = self.create("SlateTwo", specimen(94, 95))
        for client in (a, b):
            self.assertTrue(client.call("state")["player"]["ally"]["trueGeneral"])
        c, _ = self.create("SlateThree", specimen(95, 95))
        for client in (a, b):
            self.assertFalse(client.call("state")["player"]["ally"]["trueGeneral"])
        self.assertTrue(c.call("state")["player"]["ally"]["trueGeneral"])
        room = a.call("room/create", {})
        c.call("room/join", {"code": room["room"]["code"]})
        frozen = a.call("state")["battle"]
        self.assertFalse(frozen["units"][1]["trueGeneral"])
        self.assertTrue(frozen["units"][-1]["trueGeneral"])
        self.create("SlateFour", specimen(90, 96))
        self.assertEqual(frozen, a.call("state")["battle"])
        self.assertFalse(c.call("state")["player"]["ally"]["trueGeneral"])

    def test_per_stat_factors_reach_the_battle(self):
        a, _ = self.create("Study", specimen(94, 90, hp=100, mag=91))
        d = a.call("state")["player"]["ally"]
        base = engine.DEPUTIES["zhaoyun"]["stats"]
        self.assertEqual(d["base"]["hp"], base["hp"])
        self.assertEqual(d["base"]["mag"], base["mag"] * 91 // 100)
        job = engine.JOBS[d["job"]]
        self.assertEqual(d["growth"]["hp"], job["growth"]["hp"] * 90 / 100)
        battle = a.call("start", {"stage": "easy"})["battle"]
        for key, value in d["stats"].items():
            self.assertEqual(battle["units"][1][key], value)


if __name__ == "__main__":
    unittest.main()

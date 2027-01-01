"""V2 progression, passive-only skills and backward-compatible replay."""
from contextlib import closing
from copy import deepcopy
from pathlib import Path
import hashlib
import json
from unittest.mock import patch
import tempfile
import threading
import unittest

import engine
from legacy import v1
import server
from test_game import Browser, commands, order


class SkillTests(unittest.TestCase):
    def test_passive_gating_mastery_scaling_and_replay(self):
        p = engine.create("长风", "scholar", "guanyu", "wind")
        before = engine.profile(p)
        b = engine.begin(p, "easy", "demo")
        for action in ("ult", "unique"):
            with self.assertRaises(engine.Error):
                engine.step(p, b, 33, [order("hero", action), order("ally")])
        self.assertEqual(b["log"], [])
        engine.step(p, b, 33, [order("hero", "guard", "hero"), order("ally", "guard", "ally")])
        self.assertFalse(any(e["action"] == "unique" and e["actor"] in ("hero", "ally")
                             for e in b["log"]))
        casts = [order("hero", "skill"), order("ally", "skill")]
        b = engine.begin(p, "easy", "demo")
        engine.step(p, b, 1, casts)
        main = [e for e in b["log"] if e["actor"] == "hero"]
        self.assertEqual(sum(e["action"] == "skill" for e in main), 2)
        self.assertEqual(sum(e["action"] == "unique" for e in main), 1)
        self.assertTrue(any("【无双】" in e["text"] for e in main))
        for seed in range(4):
            b = engine.begin(p, "easy", str(seed))
            initial = deepcopy(p)
            turns = []
            while b["status"] == "active":
                turns.append(commands(b)["orders"])
                engine.step(p, b, seed, turns[-1])
            self.assertEqual(b["status"], "win")
            self.assertEqual(engine.replay(initial, "easy", str(seed), seed, turns), (p, b))
        after = engine.profile(p)
        for data in (after, after["ally"]):
            self.assertEqual((data["skill"]["level"], data["unique"]["level"]), (2, 2))
        self.assertEqual(after["deputyData"]["yueying"]["level"], 1)
        self.assertGreater(after["skill"]["power"], before["skill"]["power"])
        self.assertGreater(after["unique"]["power"], before["unique"]["power"])
        self.assertGreater(after["skill"]["hit"], before["skill"]["hit"])
        engine.max_level(p)
        final = engine.profile(p)
        self.assertEqual(final["skill"]["hit"], 100)
        self.assertLess(final["skill"]["mp"], before["skill"]["mp"])

    def test_resistance_and_quality_affect_resolution(self):
        p = engine.create("长风", "scholar", "yueying", "wall")
        u, v = engine.squad(p)
        self.assertEqual(u["resist"], 12)
        physical = {"type": "atk", "power": 120}
        magic = {"type": "mag", "power": 120}
        def damage(move, resist):
            return engine.strike(u, v | {"resist": resist}, move, False, 100, engine.Random(5))
        self.assertEqual(damage(physical, 0), damage(physical, 20))
        self.assertGreater(damage(magic, 0), damage(magic, 20))
        engine.member(p, True).update(trueGeneral=True, aptitude=100, growthRate=100,
                                     aptitudes=dict.fromkeys(engine.STATS, 100))
        ally = engine.profile(p)["ally"]
        self.assertEqual((ally["aptitude"], ally["growthRate"]), (100, 100))
        self.assertGreaterEqual(engine.squad(p)[1]["hp"], v["hp"])
        self.assertEqual(ally["base"], engine.DEPUTIES["yueying"]["stats"])


class DurationTests(unittest.TestCase):
    def setUp(self):
        self.player = engine.create("试阵", "scholar", "guanyu", "wind")
        self.logs = []

    def note(self, text, **kwargs):
        self.logs.append(text)

    def test_timing_lifetimes_and_damage_on_activation_turn(self):
        orders = [order(x, "skill", "e1") for x in ("hero", "ally")]
        guards = [order(x, "guard", x) for x in ("hero", "ally")]
        with patch("distinction.roll", return_value=dict(aptitude=94, growthRate=90)):
            p = engine.create("旧部", "scholar", "guanyu", "wind")
        battle = engine.begin(p, "normal", "timed")
        control = deepcopy(battle)
        control["units"][0]["unique"].pop("durationKind")
        engine.step(p, battle, 1, orders)
        engine.step(deepcopy(p), control, 1, orders)
        hero = battle["units"][0]
        self.assertEqual(hero["hp"], 76)
        self.assertEqual(control["units"][0]["hp"], 70)
        self.assertEqual(engine.effect(hero, "阵守")["turns"], 1)
        self.assertEqual(engine.effect(hero, "破甲")["turns"], 2)
        self.assertEqual(sum(e["action"] == "unique" and e["actor"] == "hero"
                             for e in battle["log"]), 1)
        engine.step(p, battle, 1, guards)
        self.assertIsNone(engine.effect(hero, "阵守"))
        self.assertTrue(any("阵守】到期" in e["text"] for e in battle["log"]))

    def test_refresh_replace_stack_and_stacking_cap(self):
        for kind, mode, label in (("scholar", "refresh", "刷新"), ("guanyu", "replace", "覆盖"),
                                  ("ranger", "stack", "叠加")):
            with self.subTest(kind=kind):
                u = engine.unit("hero", kind, 1)
                ability = u["unique"]
                self.assertEqual(ability["stacking"], mode)
                for _ in range(3):
                    engine.activate_duration(u, self.note)
                    self.assertEqual(len(u["effects"]), 1)
                    self.assertEqual(u["effects"][0]["turns"], ability["durationRounds"])
                    engine.tick_effects(u, set(), self.note)
                status = u["effects"][0]
                self.assertEqual(status["stacks"], ability["maxStacks"])
                self.assertEqual(status["guardPct"], ability["guardPct"] * status["stacks"])
                self.assertTrue(any(label in entry for entry in self.logs))
                for _ in range(ability["durationRounds"] - 1):
                    engine.tick_effects(u, set(), self.note)
                self.assertFalse(u["effects"])

    def test_permanent_single_pending_and_lifecycle(self):
        for key in ("vanguard", "yueying", "brute", "mystic"):
            u = engine.unit("hero", key, 1)
            engine.activate_duration(u, self.note)
            self.assertEqual(u["effects"], [])
        for event in ("death", "revive", "transform"):
            u = engine.unit("hero", "zhaoyun", 1)
            engine.activate_duration(u, self.note)
            for _ in range(30):
                engine.tick_effects(u, set(), self.note)
                engine.activate_duration(u, self.note)
            self.assertEqual(len(u["effects"]), 1)
            self.assertIsNone(u["effects"][0]["turns"])
            engine.cancel_duration(u, event, self.note)
            self.assertEqual(u["effects"], [])
        battle = engine.begin(self.player, "hard", "death")
        hero = battle["units"][0]
        hero["hp"] = 1
        battle["units"][1]["hp"] = 0
        engine.activate_duration(hero, self.note)
        engine.step(self.player, battle, 7, [order("hero", "guard", "hero")])
        self.assertEqual(hero["hp"], 0)
        self.assertFalse(hero["effects"])
        self.assertTrue(any("阵守】解除" in e["text"] for e in battle["log"]))

    def test_zero_chance_and_cleanse(self):
        battle = engine.begin(self.player, "easy", "no-trigger")
        hero = battle["units"][0]
        hero["unique"]["chance"] = 0
        engine.step(self.player, battle, 7, [order("hero", "skill"), order("ally")])
        self.assertFalse(engine.effect(hero, "阵守"))
        player = engine.create("试阵", "ranger", "yueying", "wind")
        b = engine.begin(player, "easy", "cleanse")
        u = b["units"][0]
        engine.activate_duration(u, self.note)
        u["effects"].append(dict(name="虚弱", turns=2))
        u["hp"] -= 80
        engine.step(player, b, 3, [order("hero", "guard", "hero"),
                                   order("ally", "skill", "hero")])
        self.assertFalse(engine.effect(u, "虚弱"))
        self.assertEqual(engine.effect(u, "灵障")["turns"], 2)


class UpgradeHTTP(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.db = Path(self.temp.name) / "test.sqlite3"
        self.start(True)
        self.creds = self.a.join("v2_test", "永宁")

    def start(self, tools):
        self.http = server.GameServer(0, self.db, test_tools=tools)
        self.worker = threading.Thread(target=self.http.serve_forever, args=(0.02,), daemon=True)
        self.worker.start()
        self.a = Browser(self.http.server_port)

    def stop(self):
        self.http.shutdown()
        self.worker.join(timeout=3)
        self.http.server_close()

    def tearDown(self):
        self.stop()
        self.temp.cleanup()

    def test_timers_survive_http_restart_and_duplicate_turn(self):
        first = self.a.call("progress", dict(revision=0, op="transfer", key="scholar"))
        self.assertEqual(first["player"]["unique"]["durationRounds"], 2)
        with patch.object(server.secrets, "randbits", return_value=1):
            start = self.a.call("start", dict(stage="normal"))
        old = commands(start["battle"])
        old["orders"] = [order("hero", "skill", "e1"), order("ally", "skill", "e1")]
        after = self.a.call("turn", old)
        self.assertEqual(engine.effect(after["battle"]["units"][0], "阵守")["turns"], 1)
        self.stop()
        self.start(True)
        self.assertEqual(self.a.call("login", self.creds), after)
        self.a.call("turn", old, 409)
        self.assertEqual(self.a.call("state"), after)
        order_set = dict(id=old["id"], round=2,
                         orders=[order(x, "guard", x) for x in ("hero", "ally")])
        result = self.a.call("turn", order_set)
        self.assertFalse(engine.effect(result["battle"]["units"][0], "阵守"))
        self.a.call("turn", order_set, 409)
        self.assertEqual(result, self.a.call("state"))
        while result["battle"]["status"] == "active":
            result = self.a.call("turn", commands(result["battle"]))
        check = self.a.call("replay?id=" + old["id"])
        self.assertTrue(check["verified"])
        self.assertEqual(check["battle"], result["battle"])

    def test_frozen_v3_battle_resumes_and_matches_original_digest(self):
        # This exact seed, fixture and final serialized state were recorded on tag v0.3.0.
        with patch("distinction.roll", return_value=dict(aptitude=94, growthRate=90)):
            initial = engine.create("旧部", "scholar", "guanyu", "wind")
        first = [order(k, "skill", "e2") for k in ("hero", "ally")]
        p, b = engine.replay(initial, "normal", "before-timers", 12, [first], version=3)
        self.assertNotIn("durationKind", b["units"][0]["unique"])
        with closing(server.open_db(self.db)) as conn, conn:
            uid = conn.execute("SELECT id FROM accounts").fetchone()[0]
            conn.execute("INSERT INTO battles VALUES(?,?,?,?,?,?,?)",
                         (b["id"], uid, 3, 12, server.encode(initial), server.encode([first]), server.encode(b)))
            conn.execute("UPDATE accounts SET player=?,current_battle=? WHERE id=?",
                         (server.encode(p), b["id"], uid))
        state = self.a.call("state")
        while state["battle"]["status"] == "active":
            state = self.a.call("turn", commands(state["battle"]))
        check = self.a.call("replay?id=before-timers")
        self.assertTrue(check["verified"])
        self.assertEqual(check["battle"], state["battle"])
        with closing(server.open_db(self.db)) as conn:
            final = json.loads(conn.execute("SELECT state FROM battles").fetchone()[0])
        digest = hashlib.sha256(json.dumps(final, sort_keys=True).encode()).hexdigest()
        self.assertEqual(digest, "c8d8bc6c069b2a2fdb84c27435b524c98670ac622619902a29b540530f05eef5")

    def test_rebirth_requires_cap_revision_and_separate_mastery(self):
        a = self.a
        request = dict(deputy="zhaoyun", revision=0, job="scholar")
        a.call("allyRebirth", request, 400)
        a.call("quality", dict(trueGeneral=1), 409)
        a.call("quality", dict(trueGeneral=True), 409)
        a.call("maxLevel", {})
        a.call("allyRebirth", request, 400)
        a.call("progress", dict(revision=0, op="transfer", key="scholar"))
        high = a.call("maxLevel", {})
        self.assertEqual(a.call("maxLevel", {}), high)
        q = high["player"]
        self.assertEqual((q["level"], q["ally"]["level"]), (60, 60))
        self.assertEqual((q["points"], q["ally"]["points"]), (177, 177))
        ranked = a.call("allyTrain", dict(stat="hp"))["player"]
        self.assertEqual((ranked["points"], ranked["ally"]["points"]), (177, 176))
        a.call("allyRebirth", request | {"job": "ranger"}, 400)
        a.call("allyRebirth", request | {"deputy": "guanyu"}, 400)
        a.call("allyRebirth", request | {"revision": False}, 409)
        next_state = a.call("allyRebirth", request)
        a.call("allyRebirth", request, 409)
        child = next_state["player"]["ally"]
        self.assertEqual((child["job"], child["level"], child["points"]), ("scholar", 1, 0))
        self.assertTrue(child["trueGeneral"])
        self.assertEqual(child["skill"]["level"], 1)
        self.assertEqual(child["unique"]["level"], 10)
        self.assertEqual(child["unique"]["name"], q["ally"]["unique"]["name"])
        self.assertNotEqual(child["growth"], q["ally"]["growth"])
        self.assertEqual(next_state["player"]["progress"]["coins"], q["progress"]["coins"])
        self.assertEqual(child["history"], [dict(level=60, **{"from": "ranger", "to": "scholar"})])
        new_battle = a.call("start", dict(stage="easy"))["battle"]
        self.assertEqual(new_battle["units"][1]["skill"]["name"], "火计")
        self.assertEqual(new_battle["units"][1]["kind"], "zhaoyun")
        a.call("maxLevel", {}, 409)
        a.call("quality", dict(trueGeneral=False), 409)
        a.call("retreat", dict(id=new_battle["id"], round=1))
        a.call("maxLevel", {})
        a.call("allyRebirth", request | {"revision": 1, "job": "ranger"}, 400)
        a.call("progress", dict(revision=1, op="transfer", key="ranger"))
        restored = a.call("allyRebirth", request | {"revision": 1, "job": "ranger"})["player"]
        self.assertEqual(restored["ally"]["skill"], q["ally"]["skill"])
        self.assertEqual(restored["ally"]["revision"], 2)
        a.call("logout", {})
        self.stop()
        self.start(False)
        no_tools = self.a.call("login", self.creds)
        self.assertFalse(no_tools["catalog"]["testTools"])
        self.assertEqual(no_tools["player"], restored)
        self.a.call("maxLevel", {}, 403)
        self.assertEqual(self.a.call("state")["player"], restored)

    def test_v1_saved_round_continues_and_replays_across_upgrade(self):
        old = v1.create("永宁", "vanguard", "zhaoyun", "wind")
        snapshot = deepcopy(old)
        battle = v1.begin(old, "easy", "v1-archive")
        orders = [order("hero", "skill"), order("ally", "skill")]
        v1.step(old, battle, 7, orders)
        with closing(server.open_db(self.db)) as conn, conn:
            uid = conn.execute("SELECT id FROM accounts").fetchone()[0]
            conn.execute("INSERT INTO battles VALUES(?,?,?,?,?,?,?)",
                         (battle["id"], uid, 1, 7, server.encode(snapshot),
                          server.encode([orders]), server.encode(battle)))
            conn.execute("UPDATE accounts SET player=?,current_battle=? WHERE id=?",
                         (server.encode(old), battle["id"], uid))
        state = self.a.call("state")
        self.assertEqual(state["battle"]["round"], 2)
        self.assertEqual(state["battle"]["log"], battle["log"])
        self.assertEqual([u["hp"] for u in state["battle"]["units"]],
                         [u["hp"] for u in battle["units"]])
        for u in state["battle"]["units"]:
            self.assertNotIn("rage", u)
            self.assertEqual([a["id"] for a in u["actions"]], ["attack", "guard", "skill"])
        while state["battle"]["status"] == "active":
            state = self.a.call("turn", commands(state["battle"]))
        result = self.a.call("replay?id=v1-archive")
        self.assertTrue(result["verified"])
        self.assertEqual(result["battle"], state["battle"])
        self.assertEqual(result["player"], state["player"])


if __name__ == "__main__":
    unittest.main()

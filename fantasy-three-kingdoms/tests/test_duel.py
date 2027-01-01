"""Real HTTP tests of private two-browser rooms, using only disposable saves."""
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
import json
from pathlib import Path
import tempfile
import threading
import unittest
from unittest.mock import patch

import duel
import engine
import server
from test_game import Browser, commands, order


def ref(state):
    return dict(id=state["room"]["id"], round=state["battle"]["round"] if state["battle"] else 0)


class RoomTests(unittest.TestCase):
    def start(self):
        self.http = server.GameServer(0, self.db)
        self.worker = threading.Thread(target=self.http.serve_forever, args=(0.02,), daemon=True)
        self.worker.start()
        self.a, self.b, self.c = [Browser(self.http.server_port) for _ in range(3)]

    def stop(self):
        self.http.shutdown()
        self.worker.join(timeout=3)
        self.http.server_close()

    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.db = Path(self.temp.name) / "test.sqlite3"
        self.start()
        self.ca = self.a.join("first_player", "铁燕")
        self.cb = self.b.join("other_player", "子明")
        self.b.call("setup", dict(deputy="yueying", formation="wall"))

    def tearDown(self):
        self.stop()
        self.temp.cleanup()

    def begin(self):
        waiting = self.a.call("room/create", {})
        self.assertEqual(waiting["room"]["status"], "waiting")
        self.assertIsNone(waiting["battle"])
        self.assertRegex(waiting["room"]["code"], "^[0-9]{6}$")
        self.b.call("room/join", {"code": waiting["room"]["code"]})
        return self.a.call("state"), self.b.call("state")

    def assert_views(self, a, b):
        self.assertEqual(a["battle"], duel.invert(b["battle"]))
        self.assertEqual(a["room"]["id"], b["room"]["id"])
        self.assertEqual(a["room"]["rival"], "子明")
        self.assertEqual(b["room"]["rival"], "铁燕")
        self.assertTrue(a["room"]["host"])
        self.assertFalse(b["room"]["host"])
        for state in (a, b):
            self.assertEqual([u["id"] for u in state["battle"]["units"]],
                             ["hero", "ally", "e1", "e2"])
            self.assertEqual(state["player"]["name"], state["battle"]["units"][0]["name"])
            self.assertNotIn('"seed"', json.dumps(state))
            self.assertNotIn('"orders"', json.dumps(state))
            self.assertNotIn("other_player" if state is a else "first_player", json.dumps(state))

    def test_whole_match_both_views_and_pve_resume(self):
        old = self.a.call("start", dict(stage="easy"))["battle"]
        self.a.call("room/create", {}, 409)
        pa = self.a.call("retreat", dict(id=old["id"], round=1))
        pb = self.b.call("state")
        a, b = self.begin()
        self.assert_views(a, b)
        self.assertIsNone(a["room"]["remaining"])
        while a["room"]["status"] == "active":
            ra, rb = commands(a["battle"]), commands(b["battle"])
            with ThreadPoolExecutor(max_workers=2) as pool:
                x = pool.submit(self.a.call, "room/turn", ra)
                y = pool.submit(self.b.call, "room/turn", rb)
                responses = [x.result(), y.result()]
            self.assertEqual(sum(r["room"]["submitted"] for r in responses), 1)
            self.a.call("room/turn", ra, 409)
            a, b = self.a.call("state"), self.b.call("state")
            self.assert_views(a, b)
            self.assertEqual(a["player"], pa["player"])
            self.assertEqual(b["player"], pb["player"])
            self.assertFalse(a["room"]["submitted"])
            self.assertFalse(b["room"]["submitted"])
        self.assertEqual({a["battle"]["status"], b["battle"]["status"]}, {"win", "lose"})
        self.assertEqual(a["battle"]["reward"], dict(xp=0, points=0, levels=0))
        self.assertEqual(self.a.call("room/leave", ref(a)), pa)
        self.assertEqual(self.b.call("state"), b)
        self.assertEqual(self.b.call("room/leave", ref(b)), pb)
        with closing(server.open_db(self.db)) as conn:
            self.assertEqual(conn.execute("SELECT COUNT(*) FROM duel_rooms").fetchone()[0], 0)

    def test_wait_cancel_rejoin_and_surrender(self):
        self.c.call("room/create", {}, 401)
        for code in (None, "abc", "１２３４５６", 123456, "12345"):
            self.a.call("room/join", dict(code=code), 400)
        with patch.object(duel, "now", return_value=1000), patch.object(
                duel.secrets, "randbelow", return_value=42):
            waiting = self.a.call("room/create", {})
            self.assertEqual(waiting["room"]["remaining"], 600)
            self.assertEqual(waiting["room"]["code"], "000042")
            self.a.call("room/join", dict(code="000042"), 409)
            self.a.call("start", dict(stage="easy"), 409)
        with patch.object(duel, "now", return_value=1600):
            self.b.call("room/join", dict(code="000042"), 409)
            self.assertIsNone(self.a.call("room/leave", ref(waiting))["room"])
            self.b.call("room/join", dict(code="000042"), 404)
        a, b = self.begin()
        self.a.call("room/leave", ref(waiting), 409)
        self.a.call("room/leave", ref(a) | {"round": True}, 409)
        self.b.call("room/turn", commands(a["battle"]) | {"id": "stale"}, 409)
        self.b.call("room/claim", ref(b), 409)
        self.a.call("train", dict(stat="atk"), 409)
        self.a.call("setup", dict(deputy="zhaoyun", formation="wind"), 409)
        self.b.call("turn", commands(b["battle"]), 409)
        self.a.call("retreat", ref(a), 409)
        loser = self.b.call("room/leave", ref(b))
        self.assertEqual(loser["battle"]["status"], "lose")
        self.assertEqual(self.a.call("state")["battle"]["status"], "win")
        self.assertEqual(loser["player"]["losses"], 0)

    @patch("engine.VERSION", 6)  # Keep testing archived v6 claim semantics.
    def test_pending_private_restart_timeout_and_claim(self):
        a, b = self.begin()
        with patch.object(duel, "now", return_value=1500):
            rb = commands(b["battle"])
            for orders in ([], None, [order("e1"), order("ally")],
                           [order("hero", "ult"), order("ally")],
                           [order("hero"), order("ally", "skill", "e1")]):
                self.b.call("room/turn", rb | {"orders": orders}, 400)
            self.assertEqual(self.b.call("state"), b)
            b1 = self.b.call("room/turn", rb)
            self.assertEqual(b1["room"]["remaining"], 120)
            self.assertTrue(b1["room"]["submitted"])
            self.b.call("room/turn", rb, 409)
            a1 = self.a.call("state")
            self.assertEqual(a1["battle"], a["battle"])
            self.assertTrue(a1["room"]["otherSubmitted"])
            self.assert_views(a1, b1)
            self.a.call("logout", {})
            self.b.call("logout", {})
            self.stop()
            self.start()
            self.assertEqual(self.a.call("login", self.ca), a1)
            self.assertEqual(self.b.call("login", self.cb), b1)
        with patch.object(duel, "now", return_value=1619):
            self.a.call("room/claim", ref(a), 409)
            self.assertEqual(self.a.call("state")["room"]["remaining"], 1)
        with patch.object(duel, "now", return_value=1620):
            self.assertEqual(self.b.call("state")["room"]["remaining"], 0)
            self.a.call("room/turn", commands(a["battle"]), 409)
            settled = self.b.call("room/claim", ref(b))
            self.a.call("room/claim", ref(a), 409)
            other = self.a.call("state")
            self.assert_views(other, settled)
            self.assertEqual(settled["battle"]["round"], 2)
            self.assertEqual(other["battle"]["status"], "active")
            guards = {e["actor"] for e in other["battle"]["log"] if e["action"] == "guard"}
            self.assertEqual(guards, {"hero", "ally"})
            self.assertTrue(any("超时" in e["text"] for e in other["battle"]["log"]))

    def test_join_race_third_party_and_duplicate_submission(self):
        self.c.join("third_player", "星河")
        waiting = self.a.call("room/create", {})
        route = "/api/room/join"
        code = json.dumps(dict(code=waiting["room"]["code"])).encode()
        with ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(lambda c: c.raw(route, code)[0], [self.b, self.c]))
        self.assertEqual(sorted(results), [200, 409])
        outsider = self.b if results[0] == 409 else self.c
        a = self.a.call("state")
        self.assertIsNone(outsider.call("state")["room"])
        outsider.call("room/turn", commands(a["battle"]), 409)
        outsider.call("room/leave", ref(a), 409)
        outsider.call("replay?id=" + a["room"]["id"], expected=404)
        payload = json.dumps(commands(a["battle"])).encode()
        with ThreadPoolExecutor(max_workers=2) as pool:
            codes = list(pool.map(lambda _: self.a.raw("/api/room/turn", payload)[0], range(2)))
        self.assertEqual(sorted(codes), [200, 409])
        self.assertEqual(self.a.call("state")["battle"], a["battle"])

    def test_party_limits_and_pve_order_completeness(self):
        p = engine.create("试阵", "vanguard", "zhaoyun", "wind")
        team = ["guanyu", "zhaoyun", "yueying"]
        for lev, cap in [(0, 1), (19, 1), (20, 1), (29, 1), (30, 2), (39, 2), (40, 3)]:
            p["level"] = lev
            engine.set_team(p, team[:cap], "wind")
            self.assertEqual(engine.profile(p)["maxDeputies"], cap)
            with self.assertRaises(engine.Error):
                engine.set_team(p, (team + ["guanyu"])[:cap + 1], "wind")
        p["level"] = 19
        d = p["deputyData"]["guanyu"]
        d["level"] = 29
        engine.set_team(p, ["guanyu"], "wall")
        d["level"] += 1
        for operation in (lambda: engine.set_team(p, ["guanyu"], "wall"),
                          lambda: engine.max_level(p),
                          lambda: engine.begin(p, "easy", "bad")):
            with self.assertRaises(engine.Error):
                operation()
        self.assertEqual(p["level"], 19)
        p["progress"]["history"].append({"from":"武士", "to":"文人", "level":19})
        d["level"] = 60
        engine.set_team(p, ["guanyu"], "wind")
        self.assertEqual(engine.squad(p)[1]["level"], 60)
        d["history"] = [{}, {}]
        with self.assertRaises(engine.Error):
            engine.check_party(p)
        a = self.a
        a.call("setup", dict(deputies=team, formation="wind"), 400)
        a.call("maxLevel", {})
        for ids in ([], ["guanyu", "guanyu"], ["guanyu", []], "guanyu", team+["brute"]):
            a.call("setup", dict(deputies=ids, formation="wind"), 400)
        a.call("setup", dict(deputies=team, formation="wind"))
        b = a.call("start", dict(stage="hard"))["battle"]
        self.assertEqual([u["id"] for u in b["units"]],
                         ["hero", "ally", "ally2", "ally3", "e1", "e2", "e3", "e4"])
        orders = commands(b)
        for bad in (orders["orders"][:-1], [orders["orders"][0]]*4):
            a.call("turn", orders | {"orders":bad}, 400)
        self.assertEqual(a.call("state")["battle"], b)
        while b["status"] == "active":
            payload = commands(b)
            b = a.call("turn", payload)["battle"]
            a.call("turn", payload, 409)
        self.assertTrue(a.call("replay?id="+b["id"])["verified"])
        for key in team:
            self.assertGreater(a.call("state")["player"]["deputyData"][key]["level"], 1)

    @patch("engine.VERSION", 6)  # Keep testing archived v6 claim semantics.
    def test_four_against_four_private_round_and_uneven_match(self):
        team = ["guanyu", "zhaoyun", "yueying"]
        for client in (self.a, self.b):
            client.call("maxLevel", {})
            client.call("setup", dict(deputies=team, formation="wind"))
            client.call("maxLevel", {})
        a, b = self.begin()
        self.assertEqual(duel.invert(a["battle"]), b["battle"])
        self.assertEqual(len(a["battle"]["units"]), 8)
        payload = commands(a["battle"])
        self.a.call("room/turn", payload | {"orders":payload["orders"][:-1]}, 400)
        self.a.call("room/turn", payload | {"orders":[payload["orders"][0]]*4}, 400)
        with patch.object(duel, "now", return_value=100):
            pending = self.a.call("room/turn", payload)
            self.a.call("room/turn", payload, 409)
            self.assertTrue(pending["room"]["submitted"])
            self.assertEqual(self.b.call("state")["battle"], b["battle"])
        with patch.object(duel, "now", return_value=220):
            b = self.b.call("room/claim", ref(b))
            self.assertEqual(b["battle"]["round"], 2)
            self.assertEqual({e["actor"] for e in b["battle"]["log"] if e["action"] == "guard"},
                             {"hero", "ally", "ally2", "ally3"})
        a = self.a.call("state")
        self.a.call("room/turn", payload, 409)
        while a["battle"]["status"] == "active":
            self.b.call("room/turn", commands(b["battle"]))
            a = self.a.call("room/turn", commands(a["battle"]))
            b = self.b.call("state")
            self.assertEqual(duel.invert(a["battle"]), b["battle"])
        self.assertEqual({a["battle"]["status"],b["battle"]["status"]}, {"win","lose"})
        self.a.call("room/leave", ref(a))
        self.b.call("room/leave", ref(b))
        self.b.call("setup", dict(deputies=team[:1], formation="wind"))
        a, b = self.begin()
        self.assertEqual(len(b["battle"]["units"]), 6)
        self.assertEqual(duel.invert(a["battle"]), b["battle"])
        self.a.call("room/turn", commands(a["battle"]))
        b = self.b.call("room/turn", commands(b["battle"]))
        self.assertEqual(duel.invert(self.a.call("state")["battle"]), b["battle"])

    def test_party_requirements_checked_when_host_guest_and_solo(self):
        def put_high(account):
            with closing(server.open_db(self.db)) as conn, conn:
                p = json.loads(conn.execute("SELECT player FROM accounts WHERE account=?",
                                            (account,)).fetchone()[0])
                p["deputyData"][p["deputy"]]["level"] = p["level"] + 11
                conn.execute("UPDATE accounts SET player=? WHERE account=?", (server.encode(p),account))
        put_high("first_player")
        for route, data in (("start", dict(stage="easy")), ("room/create", {}), ("maxLevel", {})):
            self.a.call(route, data, 400)
        self.assertEqual(self.a.call("state")["player"]["level"], 1)
        waiting = self.b.call("room/create", {})
        self.a.call("room/join", dict(code=waiting["room"]["code"]), 400)
        self.a.call("setup", dict(deputies=["guanyu"], formation="wall"))
        put_high("other_player")
        self.a.call("room/join", dict(code=waiting["room"]["code"]), 400)
        self.assertIsNone(self.a.call("state")["room"])

    @patch("engine.VERSION", 6)  # Keep testing archived v6 claim semantics.
    def test_pending_and_timeout_only_tick_once_for_both_views(self):
        self.a.call("progress", dict(revision=0, op="transfer", key="scholar"))
        with patch.object(duel.secrets, "randbits", return_value=1):
            a, b = self.begin()
        guards = [order(x, "guard", x) for x in ("hero", "ally")]
        self.a.call("room/turn", commands(a["battle"]))
        b = self.b.call("room/turn", ref(b) | {"orders": guards})
        a = self.a.call("state")
        self.assert_views(a, b)
        self.assertEqual(engine.effect(a["battle"]["units"][0], "阵守")["turns"], 1)
        with patch.object(duel, "now", return_value=150):
            waiting = self.a.call("room/turn", ref(a) | {"orders": guards})
            self.assertTrue(waiting["room"]["submitted"])
            self.assertEqual(waiting["battle"], a["battle"])
        with patch.object(duel, "now", return_value=271):
            self.assertEqual(self.b.call("state")["battle"], b["battle"])
            resolved = self.b.call("room/claim", ref(b))
        self.a.call("room/claim", ref(a), 409)
        second = self.a.call("state")
        self.assert_views(second, resolved)
        self.assertEqual(second["battle"]["round"], 3)
        self.assertIsNone(engine.effect(second["battle"]["units"][0], "阵守"))
        self.assertEqual(sum("阵守】到期" in e["text"] for e in second["battle"]["log"]), 1)

    def test_draw_at_round_limit(self):
        a, b = self.begin()
        for turn in range(1, 31):
            orders = [order(k, "guard", k) for k in ("hero", "ally")]
            self.assertEqual(turn, a["battle"]["round"])
            self.a.call("room/turn", ref(a) | {"orders": orders})
            b = self.b.call("room/turn", ref(a) | {"orders": orders})
            a = self.a.call("state")
        self.assert_views(a, b)
        self.assertEqual(a["battle"]["status"], "draw")
        self.assertEqual(a["room"]["status"], "finished")
        self.assertEqual(a["player"]["points"], 0)


if __name__ == "__main__":
    unittest.main()

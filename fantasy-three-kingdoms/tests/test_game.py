"""Run from the project root with python -m unittest discover -s tests -v."""
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from copy import deepcopy
import hashlib
import http.client
import json
from pathlib import Path
import secrets
import tempfile
import threading
import unittest

import backup_save
import engine
from legacy import v1
import server


def order(actor, action="attack", target="e2"):
    return dict(actor=actor, action=action, target=target)


def commands(b):
    """Prioritize the mystic, conserve energy, and heal injured allies."""
    us = [u for u in b["units"] if u["side"] == "us" and u["hp"]]
    foe = next(u for u in reversed(b["units"]) if u["side"] == "them" and u["hp"])
    result = []
    for u in us:
        target = foe["id"]
        action = "attack"
        if u["mp"] >= u["skill"]["mp"]:
            if u["skill"]["target"] == "self":
                action, target = "skill", u["id"]
            elif u["skill"]["target"] == "friend":
                hurt = min(us, key=lambda v: v["hp"] - v["maxHp"])
                if hurt["maxHp"] - hurt["hp"] >= 50:
                    action, target = "skill", hurt["id"]
            else:
                action = "skill"
        # Avoid refreshing pending ruin and hitting the ally's snared target.
        # Keep the same victory, progression and deterministic replay requirements.
        technique = u["skill"].get("techniqueId")
        if technique == "ruin" and engine.effect(u,"蓄势"):
            action = "attack"
        if action == "skill" and technique in ("snare","confuse"):
            other = next((v for v in b["units"] if v["side"]=="them" and v["hp"] and v is not foe),None)
            if other:
                target = other["id"]
            else:
                action = "attack"
        result.append(order(u["id"], action, target))
    return dict(id=b["id"], round=b["round"], orders=result)


def new_player():
    return engine.create("子衿", "vanguard", "zhaoyun", "wind")


class EngineTests(unittest.TestCase):
    def setUp(self):
        from unittest.mock import patch
        # Pin deputy factors to compare the same reference matches across versions.
        rolls = patch("distinction.roll", return_value=dict(aptitude=94, growthRate=90))
        rolls.start()
        self.addCleanup(rolls.stop)

    def test_recorded_manual_match(self):
        sample = Path(__file__).resolve().parents[1] / "proof" / "battle.json"
        record = json.loads(sample.read_text("utf-8"))
        self.assertEqual(record["version"], v1.VERSION)
        battle = record["battle"]
        p, b = v1.replay(record["initial"], battle["stage"], battle["id"],
                             record["seed"], record["turns"])
        self.assertEqual(v1.profile(p), record["player"])
        self.assertEqual({k: v for k, v in b.items() if k != "units"}, battle)

    def test_full_matrix_replays(self):
        end_states = set()
        for job in engine.JOBS:
            for deputy in engine.DEPUTIES:
                for formation in engine.FORMATIONS:
                    for stage in engine.STAGES:
                        with self.subTest(job=job, deputy=deputy, formation=formation, stage=stage):
                            p = engine.create("子衿", job, deputy, formation)
                            initial = deepcopy(p)
                            b = engine.begin(p, stage, "demo")
                            turns = []
                            while b["status"] == "active":
                                orders = commands(b)["orders"]
                                turns.append(orders)
                                engine.step(p, b, 2026, orders)
                                self.assertLessEqual(len(turns), engine.RULES["roundLimit"])
                                for u in b["units"]:
                                    self.assertTrue(0 <= u["hp"] <= u["maxHp"])
                                    self.assertTrue(0 <= u["mp"] <= u["maxMp"])
                                    self.assertNotIn("rage", u)
                            self.assertEqual(engine.replay(initial, stage, "demo", 2026, turns),
                                             (p, b))
                            end_states.add(b["status"])
                            self.assertEqual(p["wins"] + p["losses"], 1)
                            if stage == "easy":
                                self.assertEqual(b["status"], "win")
                                self.assertEqual((p["level"], p["points"]), (2, 3))
        self.assertEqual(end_states, {"win", "lose"})

    def test_growth_after_defeat_through_all_stages(self):
        for season in range(24):
            p = engine.create("星河", "ranger", "zhaoyun", "wind")
            stages = ["hard", "easy", "easy", "normal", "normal", "normal", "hard"]
            for i, stage in enumerate(stages):
                b = engine.begin(p, stage, str(i))
                while b["status"] == "active":
                    engine.step(p, b, season * 100 + i, commands(b)["orders"])
                self.assertEqual(b["status"], "lose" if i == 0 else "win")
                while p["points"]:
                    for stat in ("mag", "hp", "spd"):
                        engine.train(p, stat)
            self.assertEqual((p["wins"], p["losses"], p["level"], p["xp"]), (6, 1, 6, 150))
            self.assertEqual(sum(p["added"].values()), 15)

    def test_wait_does_not_restore_and_effects_expire(self):
        p = new_player()
        b = engine.begin(p, "easy", "demo")
        orders = [order("ally", "guard", "ally"), order("hero", "skill", "e1")]
        engine.step(p, b, 1109, orders)
        self.assertTrue(any(e["action"] == "guard" and e["actor"] == "ally" for e in b["log"]))
        hero, ally, brute, _ = b["units"]
        self.assertEqual(engine.effect(brute, "破甲")["turns"], 2)
        self.assertEqual(hero["mp"], 36)
        self.assertNotIn("rage", ally)
        for expiry in (1, 0):
            engine.step(p, b, 1109, [order(a, "guard", a) for a in ("hero", "ally")])
            if expiry:
                self.assertEqual(engine.effect(brute, "破甲")["turns"], expiry)
            else:
                self.assertIsNone(engine.effect(brute, "破甲"))
        self.assertEqual(hero["mp"], 36)
        self.assertNotIn("rage", hero)

    def test_healing_cleanse_and_retarget(self):
        p = engine.create("逐鹿", "vanguard", "yueying", "wind")
        b = engine.begin(p, "easy", "demo")
        hero, ally, brute, mystic = b["units"]
        hero["hp"] -= 70
        hero["effects"] = [dict(name="虚弱", turns=2)]
        engine.step(p, b, 27, [order("hero"), order("ally", "skill", "hero")])
        self.assertFalse(engine.effect(hero, "虚弱"))
        self.assertTrue(any(e["heal"] > 0 for e in b["log"]))
        mystic["hp"] = 1
        engine.step(p, b, 27, [order("hero"), order("ally")])
        self.assertEqual(mystic["hp"], 0)
        self.assertLess(brute["hp"], brute["maxHp"])
        if b["status"] == "active":
            with self.assertRaises(engine.Error):
                engine.step(p, b, 27, [order("hero"), order("ally")])

    def test_round_limit_settles_once(self):
        p = new_player()
        b = engine.begin(p, "easy", "demo")
        b["round"] = engine.RULES["roundLimit"]
        engine.step(p, b, 9, [order(a, "guard", a) for a in ("hero", "ally")])
        self.assertEqual((b["status"], p["losses"], p["xp"]), ("lose", 1, 20))
        with self.assertRaises(engine.Error):
            engine.step(p, b, 9, None)
        self.assertEqual(p["losses"], 1)


class Browser:
    """Small HTTP client with a cookie jar isolated from every other client."""
    def __init__(self, port):
        self.port = port
        self.cookie = ""

    def raw(self, path, payload=None, **headers):
        with closing(http.client.HTTPConnection("127.0.0.1", self.port, timeout=10)) as client:
            headers.setdefault("Content-Type", "application/json")
            if self.cookie:
                headers.setdefault("Cookie", self.cookie)
            client.request("GET" if payload is None else "POST", path, payload, headers)
            res = client.getresponse()
            if res.getheader("Set-Cookie"):
                self.cookie = res.getheader("Set-Cookie").split(";")[0]
            return res.status, res.read()

    def call(self, route, data=None, expected=200):
        code, raw = self.raw("/api/" + route, server.encode(data).encode() if data is not None else None)
        body = json.loads(raw)
        if code != expected:
            raise AssertionError((route, "expected", expected, "got", code, body.get("error")))
        if code >= 400 and not body.get("error"):
            raise AssertionError("No error text")
        return body

    def join(self, account, name):
        creds = dict(account=account, password=secrets.token_urlsafe(12))
        self.call("register", creds)
        self.call("create", dict(name=name, job="vanguard", deputy="zhaoyun", formation="wind"))
        return creds


class HTTPTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.db = Path(self.temp.name) / "test.sqlite3"
        self.start()

    def start(self):
        self.http = server.GameServer(0, self.db)
        self.worker = threading.Thread(target=self.http.serve_forever, args=(0.02,), daemon=True)
        self.worker.start()
        self.a = Browser(self.http.server_port)
        self.b = Browser(self.http.server_port)

    def stop(self):
        self.http.shutdown()
        self.http.server_close()
        self.worker.join(timeout=3)

    def tearDown(self):
        self.stop()
        self.temp.cleanup()

    def test_isolation_persistence_restart_victory_and_replay(self):
        a, b = self.a, self.b
        self.assertIsNone(a.call("state")["account"])
        ca = a.join("General_A", "虎贲")
        cb = b.join("General_B", "凌云")
        ba = a.call("start", {"stage": "easy"})["battle"]
        bb = b.call("start", {"stage": "hard"})["battle"]
        self.assertNotEqual(ba["id"], bb["id"])
        self.assertNotIn("seed", ba)
        b.call("turn", commands(ba), 409)
        b.call("replay?id=" + ba["id"], expected=404)
        a.call("replay?id=" + ba["id"], expected=409)
        state = a.call("turn", commands(ba))
        self.assertEqual(bb, b.call("state")["battle"])
        prior_cookie = a.cookie
        self.assertIsNone(a.call("logout", {})["account"])
        b.call("logout", {})
        self.stop()
        self.start()
        a, b = self.a, self.b
        a.cookie = prior_cookie
        self.assertIsNone(a.call("state")["account"])
        a.call("login", dict(account="general_a", password="wrong password"), 401)
        self.assertEqual(state, a.call("login", ca))
        self.assertEqual(bb, b.call("login", cb)["battle"])
        self.assertEqual(b.call("state")["player"]["name"], "凌云")
        while state["battle"]["status"] == "active":
            last = commands(state["battle"])
            state = a.call("turn", last)
        self.assertEqual(state["battle"]["status"], "win")
        self.assertEqual({k:state["battle"]["reward"][k] for k in ("xp", "levels", "points")},
                         {"xp": 100, "levels": 1, "points": 3})
        self.assertTrue(any(e["action"] == "unique" for e in state["battle"]["log"]))
        a.call("turn", last, 409)
        self.assertEqual(a.call("state"), state)
        history = a.call("replay?id=" + ba["id"])
        self.assertTrue(history["verified"])
        self.assertEqual(state["battle"], history["battle"])
        self.assertEqual(state["player"], history["player"])
        b.call("replay?id=" + ba["id"], expected=404)
        upgraded = a.call("train", {"stat": "atk"})
        self.assertEqual(upgraded["player"]["points"], 2)
        self.assertEqual(upgraded["player"]["stats"]["atk"], state["player"]["stats"]["atk"] + 3)
        team = a.call("setup", dict(deputy="yueying", formation="wall"))
        a.call("logout", {})
        self.assertEqual(a.call("login", ca), team)
        second = a.call("start", {"stage": "normal"})["battle"]
        self.assertEqual(second["units"][1]["kind"], "yueying")
        self.assertEqual(a.call("replay?id=" + ba["id"]), history)
        state_b = b.call("retreat", dict(id=bb["id"], round=1))
        self.assertEqual(state_b["battle"]["status"], "lose")
        self.assertEqual(state_b["player"]["losses"], 1)
        self.assertTrue(b.call("replay?id=" + bb["id"])["verified"])
        self.assertEqual(a.call("state")["player"]["losses"], 0)

    def test_reject_malformed_and_unauthorized_actions(self):
        a = self.a
        a.call("start", {"stage": "easy"}, 401)
        a.call("register", dict(account="a", password="abc"), 400)
        a.call("register", dict(account="okay", password="abc"), 400)
        a.call("register", dict(account="okay", password="secret"))
        a.call("register", dict(account="Okay", password="secret"), 409)
        character = dict(name="晓月", job="ranger", deputy="guanyu", formation="wind")
        for patch in ({"name": "<x>"}, {"job": []}, {"deputy": "brute"}, {"level": 9}):
            a.call("create", character | patch, 400)
        a.call("create", character)
        a.call("create", character, 409)
        a.call("train", {"stat": "atk"}, 400)
        a.call("start", {"stage": "invalid"}, 400)
        state = a.call("start", {"stage": "easy"})
        b = state["battle"]
        valid = commands(b)
        for patch in ({"round": True}, {"round": 1.0}, {"round": 2}, {"id": "other"}):
            a.call("turn", valid | patch, 409)
        for bad in (None, [], [order("hero")], [order("hero"), order("hero")],
                    [order("e1"), order("ally")], [order("hero", "fake"), order("ally")],
                    [order("hero", "guard", "ally"), order("ally")],
                    [order("hero", "attack", "ally"), order("ally")],
                    [order("hero", "ult"), order("ally")],
                    [order("hero", "attack", []), order("ally")],
                    [order("hero") | {"damage": 999}, order("ally")]):
            a.call("turn", valid | {"orders": bad}, 400)
        a.call("turn", valid | {"reward": 999}, 400)
        a.call("start", {"stage": "hard"}, 409)
        a.call("setup", dict(deputy="zhaoyun", formation="wall"), 409)
        a.call("train", {"stat": "atk"}, 409)
        self.assertEqual(state, a.call("state"))
        for _ in range(2):
            b = a.call("turn", commands(b))["battle"]
        low_mp = dict(round=b["round"], id=b["id"], orders=[order("hero", "skill", "e1"),
                                                          order("ally", "guard", "ally")])
        a.call("turn", low_mp, 400)
        self.assertEqual(b, a.call("state")["battle"])

    def test_double_submit_is_atomic(self):
        self.a.join("cohort", "紫衣")
        state = self.a.call("start", {"stage": "easy"})
        barrier = threading.Barrier(2)

        def submit(payload):
            barrier.wait(timeout=3)
            return self.a.raw("/api/turn", payload)[0]

        with ThreadPoolExecutor(max_workers=2) as pool:
            while state["battle"]["status"] == "active":
                payload = server.encode(commands(state["battle"])).encode()
                codes = sorted(pool.map(submit, [payload, payload]))
                self.assertEqual(codes, [200, 409])
                state = self.a.call("state")
        self.assertEqual(state["player"]["wins"], 1)
        self.assertEqual(state["player"]["points"], 3)

    def test_live_backup_is_portable_and_has_no_valid_sessions(self):
        creds = self.a.join("Guardian", "仲夏")
        battle = self.a.call("start", {"stage": "normal"})["battle"]
        snapshot = self.a.call("turn", commands(battle))
        with closing(server.open_db(self.db)) as source:
            # Leave a pending write in the live WAL and exercise the online backup path.
            source.execute("BEGIN IMMEDIATE")
            source.execute("UPDATE accounts SET player=NULL")
            path, digest = backup_save.backup(self.db)
            source.rollback()
        self.assertEqual(hashlib.sha256(path.read_bytes()).hexdigest(), digest)
        self.assertNotEqual(path, backup_save.backup(self.db)[0])
        self.assertEqual(snapshot, self.a.call("state"))
        self.a.call("retreat", dict(id=battle["id"], round=2))
        with closing(server.open_db(path)) as clone, clone:
            self.assertEqual(clone.execute("SELECT COUNT(*) FROM sessions").fetchone()[0], 0)
            restored, _ = server.dispatch(clone, "login", creds, "")
            self.assertEqual(snapshot, restored)
        with self.assertRaises(ValueError):
            backup_save.backup(self.db, server.WEB)
        with self.assertRaises(FileNotFoundError):
            backup_save.backup(self.db.parent / "absent.sqlite3")

    def test_static_boundaries_and_request_contract(self):
        a = self.a
        for path in ["/../server.py", "/%2e%2e/rules.json", "/.git/config", "/docs/API.md"]:
            self.assertEqual(a.raw(path)[0], 404)
        self.assertEqual(a.raw("/api/state", Host="invalid.test")[0], 403)
        self.assertEqual(a.raw("/api/logout", b"{}", Origin="https://invalid.test")[0], 403)
        self.assertEqual(a.raw("/api/logout", b"{}", **{"Content-Type": "text/plain"})[0], 415)
        self.assertEqual(a.raw("/api/logout", b"[" * 2000)[0], 400)
        self.assertEqual(a.raw("/api/logout", b" " * 8200)[0], 413)
        self.assertEqual(a.raw("/api/logout", b'{"key":1,"key":2}')[0], 400)
        self.assertEqual(a.raw("/api/turn")[0], 405)
        self.assertEqual(a.raw("/api/notimplemented")[0], 404)
        with self.assertRaises(ValueError):
            server.GameServer(0, server.WEB / "test.sqlite3")


if __name__ == "__main__":
    unittest.main()

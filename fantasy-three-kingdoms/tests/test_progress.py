"""Exercise the public training menu, costs, party stats, and both combat modes."""
from concurrent.futures import ThreadPoolExecutor
from copy import deepcopy
from pathlib import Path
import tempfile
import threading
import unittest

import engine
import progress
import server
from test_game import Browser


def commands(b):
    """Fixture for the martial hero and Zhao Yun, both with hostile skills."""
    target = next(u["id"] for u in reversed(b["units"][2:]) if u["hp"])
    return dict(id=b["id"], round=b["round"], orders=[
        dict(actor=u["id"], action="skill" if u["mp"] >= u["skill"]["mp"] else "attack",
             target=target)
        for u in b["units"][:2] if u["hp"]
    ])


def act(p, op, key):
    rev = progress.init(p)["revision"]
    progress.apply(p, "progress", dict(revision=rev, op=op, key=key))


class ProgressTests(unittest.TestCase):
    def setUp(self):
        self.p = dict(level=18, job="vanguard", added={"hp": 2},
                      skill={"level": 4, "xp": 7}, unique={"level": 3, "xp": 2})
        self.q = progress.init(self.p)

    def denied(self, op, key):
        prior = deepcopy(self.p)
        with self.assertRaises(engine.Error):
            act(self.p, op, key)
        self.assertEqual(self.p, prior)

    def test_transfer_ledger_and_migration(self):
        p, q = self.p, self.q
        initial = deepcopy(p)
        self.denied("transfer", "vanguard")
        self.denied("transfer", "guanyu")
        act(p, "transfer", "scholar")
        self.assertEqual(q["history"], [{"from": "武士", "to": "文人", "level": 18}])
        act(p, "transfer", "ranger")
        self.assertEqual(p["job"], "ranger")
        self.assertEqual(q["coins"], 76)
        for k in ("added", "level", "skill", "unique"):
            self.assertEqual(p[k], initial[k])
        self.assertEqual(progress.init(p)["coins"], 76)
        self.assertEqual(len(progress.public(p)["history"]), 2)
        progress.reward(p, False)
        self.assertEqual(q["coins"], 76)
        progress.reward(p, True)
        self.assertEqual(q["coins"], 96)

    def test_stones_replacement_and_caps(self):
        p = self.p
        for _ in range(14):
            act(p, "charge", "iron")
        self.assertEqual(self.q["stones"]["iron"], dict(level=5, qi=0))
        self.denied("charge", "iron")
        self.assertEqual(progress.bonus(p, "hero")["atk"], 0)
        act(p, "slot1", "iron")
        self.denied("slot2", "iron")
        self.denied("slot3", "water")
        act(p, "slot2", "water")
        self.assertEqual(progress.bonus(p, "hero")["atk"], 15)
        self.assertEqual(progress.bonus(p, "hero")["mag"], 3)
        act(p, "slot1", "earth")
        self.assertEqual(progress.bonus(p, "hero")["atk"], 0)
        self.assertEqual(progress.bonus(p, "hero")["def"], 3)
        act(p, "remove", "water")
        self.denied("remove", "water")
        act(p, "slot2", "iron")
        self.assertEqual(progress.bonus(p, "hero")["atk"], 15)
        self.assertFalse(progress.bonus(p, "ally"))

    def test_gems_mount_and_costs(self):
        p = self.p
        for _ in range(5):
            act(p, "mount", "horse")
        self.denied("mount", "horse")
        self.assertEqual(progress.bonus(p, "hero")["hp"], 40)
        self.assertEqual(progress.bonus(p, "hero")["spd"], 10)
        for _ in range(3):
            act(p, "refine", "ruby")
        self.denied("refine", "ruby")
        self.assertEqual(progress.bonus(p, "hero")["atk"], 0)
        act(p, "socket", "ruby")
        self.assertEqual(progress.bonus(p, "hero")["atk"], 12)
        act(p, "socket", "sapphire")
        self.assertEqual(progress.bonus(p, "hero")["atk"], 0)
        self.assertEqual(progress.bonus(p, "hero")["mag"], 3)
        self.denied("unsocket", "ruby")
        act(p, "unsocket", "sapphire")
        act(p, "socket", "ruby")
        act(p, "socket", "amber")
        act(p, "socket", "jade")
        act(p, "refine", "jade")
        self.assertEqual(self.q["coins"], 0)
        self.assertEqual(progress.bonus(p, "hero"),
                         {"atk": 12, "mag": 0, "hp": 55, "def": 0, "spd": 14})
        self.denied("refine", "jade")
        self.denied("transfer", "scholar")
        self.denied("charge", "earth")
        self.denied("charge", {})
        self.denied("socket", "unknown")
        self.denied("forged", "ruby")


class ProgressHTTP(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.db = Path(self.temp.name) / "test.sqlite3"
        self.http = server.GameServer(0, self.db)
        self.worker = threading.Thread(target=self.http.serve_forever, args=(0.02,), daemon=True)
        self.worker.start()
        self.a = Browser(self.http.server_port)
        self.b = Browser(self.http.server_port)
        self.creds = self.a.join("progress_a", "临江")
        self.initial = self.a.call("state")

    def tearDown(self):
        self.http.shutdown()
        self.http.server_close()
        self.worker.join(timeout=3)
        self.temp.cleanup()

    def test_repeated_request_and_spoofed_fields(self):
        a = self.a
        payload = dict(revision=0, op="mount", key="horse")
        for patch, status in (({"revision": False}, 409), ({"revision": 0.0}, 409),
                              ({"coins": 9999}, 400), ({"key": []}, 400), ({"cost": 0}, 400)):
            a.call("progress", payload | patch, status)
        self.assertEqual(self.initial, a.call("state"))
        barrier = threading.Barrier(2)

        def double_click(_):
            barrier.wait(timeout=3)
            return a.raw("/api/progress", server.encode(payload).encode())[0]

        with ThreadPoolExecutor(max_workers=2) as pool:
            self.assertEqual(sorted(pool.map(double_click, (1, 2))), [200, 409])
        a.call("progress", payload, 409)
        current = a.call("state")
        q = current["player"]["progress"]
        self.assertEqual((q["mount"], q["coins"], q["revision"]), (1, 88, 1))
        a.call("logout", {})
        self.assertEqual(a.call("login", self.creds), current)

    def test_gear_pve_pvp_replay_and_funds(self):
        a, b = self.a, self.b
        b.join("progress_b", "春柳")
        guest_original = b.call("state")["player"]
        first = self.initial["player"]
        state = self.initial
        sequence = [("mount", "horse"), ("slot1", "iron"), ("slot2", "wood"),
                    ("charge", "iron"), ("charge", "iron"), ("socket", "ruby"),
                    ("refine", "ruby"), ("socket", "jade"), ("socket", "onyx")]
        for op, key in sequence:
            q = state["player"]["progress"]
            row = next(a for g in q["groups"] for r in g["rows"] for a in r["actions"]
                       if a["op"] == op and a["key"] == key)
            self.assertTrue(row["enabled"])
            state = a.call("progress", dict(revision=q["revision"], op=op, key=key))
        revised = state["player"]
        delta = {"hp": 22, "atk": 12, "mag": 0, "def": 3, "spd": 4}
        self.assertEqual(revised["progress"]["bonus"], delta)
        self.assertEqual(revised["progress"]["coins"], 68)
        for attr, amount in delta.items():
            self.assertEqual(revised["stats"][attr], first["stats"][attr] + amount)
        change = dict(revision=revised["progress"]["revision"], op="transfer", key="scholar")
        wait = a.call("room/create", {})
        b.call("room/join", {"code": wait["room"]["code"]})
        a.call("progress", change, 409)
        duel = a.call("state")["battle"]
        host, host_deputy, guest, guest_deputy = duel["units"]
        for attr, amount in delta.items():
            self.assertEqual(host[attr], guest[attr] + amount)
            self.assertEqual(host_deputy[attr], first["ally"]["stats"][attr])
            self.assertEqual(guest_deputy[attr], guest_original["ally"]["stats"][attr])
        self.assertEqual(b.call("state")["battle"]["units"][2]["hp"], host["hp"])
        a.call("room/turn", commands(duel))
        b.call("room/turn", commands(b.call("state")["battle"]))
        duel = a.call("state")["battle"]
        self.assertTrue(duel["log"])
        ref = dict(id=duel["id"], round=duel["round"])
        if duel["status"] == "active":
            a.call("room/leave", ref)
        self.assertEqual(a.call("room/leave", ref)["player"], revised)
        state = a.call("start", dict(stage="easy"))
        a.call("progress", change, 409)
        for attr in delta:
            self.assertEqual(state["battle"]["units"][0][attr], host[attr])
        while state["battle"]["status"] == "active":
            last = commands(state["battle"])
            state = a.call("turn", last)
        a.call("turn", last, 409)
        self.assertEqual(state["battle"]["status"], "win")
        self.assertEqual(state["player"]["progress"]["coins"], 88)
        a.call("progress", change, 409)
        change["revision"] = state["player"]["progress"]["revision"]
        migrated = a.call("progress", change)
        self.assertEqual(migrated["player"]["job"], "scholar")
        self.assertEqual(migrated["player"]["progress"]["coins"], 76)
        history = a.call("replay?id=" + state["battle"]["id"])
        self.assertTrue(history["verified"])
        self.assertEqual(history["player"], state["player"])
        a.call("logout", {})
        self.assertEqual(a.call("login", self.creds), migrated)


if __name__ == "__main__":
    unittest.main()

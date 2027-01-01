"""HTTP acceptance for roster boundaries using disposable, offline save fixtures.

Run from the project root with python tests/test_roster_http.py -v.
Only the fixture builder touches SQLite. The server runs in another process.
"""
from contextlib import closing, contextmanager
import json
from pathlib import Path
import sqlite3
import tempfile
import unittest

from test_recovery import instance
from test_game import Browser, order

TEAM = ["zhaoyun", "guanyu", "yueying"]


def lineup(deputies):
    return dict(deputies=deputies, formation="wall")


def observed(**fields):
    if __name__ == "__main__":
        print(json.dumps(fields, ensure_ascii=False), flush=True)


class RosterHTTP(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        tmp = tempfile.TemporaryDirectory()
        cls.addClassCleanup(tmp.cleanup)
        cls.original = Path(tmp.name) / "base.sqlite3"
        with instance(cls.original) as (_, port):
            clients = [Browser(port), Browser(port)]
            clients[0].join("fixture_host", "试阵")
            clients[1].join("fixture_guest", "见证")
            cls.cookies = [client.cookie for client in clients]

    @contextmanager
    def fixture(self, level, *, levels=None, transfers=None):
        """Seed boundary saves before the fresh server starts, never a live account."""
        with tempfile.TemporaryDirectory() as tmp:
            db = Path(tmp) / "roster.sqlite3"
            with closing(sqlite3.connect(self.original)) as base, closing(sqlite3.connect(db)) as conn, conn:
                base.backup(conn)
                host = ("fixture_host",)
                p = json.loads(conn.execute("SELECT player FROM accounts WHERE account=?", host).fetchone()[0])
                p["level"] = level
                ally = p["deputyData"]["zhaoyun"]
                ally.update(aptitude=94, growthRate=90, aptitudes=dict.fromkeys(ally["aptitudes"], 94))
                for key, grade in (levels or {}).items():
                    p["deputyData"][key]["level"] = grade
                if transfers is not None:
                    # The second slot has one rebirth more than the hero. Levels alone are legal.
                    p["deputies"] = TEAM[:2]
                    if transfers:
                        p["progress"]["history"] = [{"from": "文人", "to": "武士", "level": level}]
                    d = p["deputyData"]["guanyu"]
                    d["history"] = [{"from": "scholar", "to": "vanguard", "level": 60}]
                    if transfers:
                        d["history"].insert(0, {"from": "vanguard", "to": "scholar", "level": 60})
                    d["revision"] = len(d["history"])
                conn.execute("UPDATE accounts SET player=? WHERE account=?", (json.dumps(p), *host))
            with instance(db) as (_, port):
                clients = [Browser(port), Browser(port)]
                for client, cookie in zip(clients, self.cookies):
                    client.cookie = cookie
                yield clients

    def test_capacity_boundary_creates_exact_pve_lineup(self):
        for level, limit in ((19, 1), (20, 1), (29, 1), (30, 2), (39, 2), (40, 3)):
            with self.subTest(level=level), self.fixture(level) as (a, _):
                before = a.call("state")
                player = before["player"]
                self.assertEqual((player["level"], player["maxDeputies"]), (level, limit))
                # There are only three distinct templates. Check which rejection fired at 40.
                extra = (TEAM + TEAM[:1])[:limit + 1]
                message = a.call("setup", lineup(extra), 400)["error"]
                self.assertIn(f"最多携带{limit}名", message)
                self.assertEqual(a.call("state"), before)
                saved = a.call("setup", lineup(TEAM[:limit]))
                self.assertEqual(saved["player"]["deputies"], TEAM[:limit])
                units = a.call("start", {"stage": "easy"})["battle"]["units"]
                ours = [u["kind"] for u in units if u["side"] == "us"]
                self.assertEqual(ours, ["vanguard", *TEAM[:limit]])
                self.assertEqual(len(units), 2 * len(ours))
                observed(hero=level, slots=player["maxDeputies"], deployed=ours, overLimit=message)

    def test_gap_before_and_after_transfer_in_pve_and_duel(self):
        with self.fixture(30, levels=dict(zip(TEAM, (40, 41, 60)))) as (a, b):
            saved = a.call("setup", lineup(TEAM[:1]))
            message = a.call("setup", lineup(TEAM[:2]), 400)["error"]
            self.assertIn("10级", message)
            self.assertEqual(a.call("state"), saved)
            first = a.call("start", {"stage": "easy"})["battle"]
            initial = [u["level"] for u in first["units"] if u["side"] == "us"]
            self.assertEqual(initial, [30, 40])
            a.call("retreat", dict(id=first["id"], round=1))
            change = {"revision": 0, "op": "transfer", "key": "scholar"}
            transferred = a.call("progress", change)
            self.assertEqual(transferred["player"]["transferCount"], 1)
            a.call("setup", lineup(TEAM), 400)
            a.call("setup", lineup(TEAM[1:]))
            second = a.call("start", {"stage": "easy"})["battle"]
            now = [u["level"] for u in second["units"] if u["side"] == "us"]
            self.assertEqual(now, [30, 41, 60])
            a.call("retreat", dict(id=second["id"], round=1))
            room = b.call("room/create", {})["room"]
            view = a.call("room/join", {"code": room["code"]})["battle"]
            rival = b.call("state")["battle"]
            self.assertEqual([u["level"] for u in view["units"] if u["side"] == "us"], now)
            self.assertEqual([u["level"] for u in rival["units"] if u["side"] == "them"], now)
            observed(before=initial, plusEleven=message, transferredPvE=now, duelMirrored=True)

    def test_advertised_cost_matches_spend_and_replay_across_training(self):
        # Report each revision's observed cost without locking future designs to the demo price.
        with self.fixture(1) as (a, _):
            history = []
            for stage in ("initial", "max", "intellect"):
                if stage == "max":
                    a.call("maxLevel", {})
                if stage == "intellect":
                    a.call("train", {"stat": "mag"})
                    a.call("allyTrain", {"stat": "mag", "deputy": "zhaoyun"})
                first = a.call("start", {"stage": "easy"})["battle"]
                request = dict(id=first["id"], round=1,
                               orders=[order("hero", "skill", "e1"), order("ally", "skill", "e2")])
                after = a.call("turn", request)["battle"]
                measured = {}
                for unit, result in zip(first["units"][:2], after["units"][:2]):
                    self.assertEqual(unit["id"], result["id"])
                    spent = unit["mp"] - result["mp"]
                    self.assertEqual(spent, unit["skill"]["mp"])
                    measured[unit["id"]] = dict(skillLevel=unit["skill"]["level"], mag=unit["mag"],
                                                maxMp=unit["maxMp"], skillMp=spent)
                if after["status"] == "active":
                    after = a.call("retreat", dict(id=first["id"], round=after["round"]))["battle"]
                history.append(after)
                for original in history:
                    replay = a.call("replay?id=" + original["id"])
                    self.assertTrue(replay["verified"])
                    self.assertEqual(replay["battle"], original)
                self.assertEqual(set(measured), {"hero", "ally"})
                observed(stage=stage, version=replay["version"], actors=measured, replays=len(history))

    def test_extra_rebirth_in_second_slot_blocks_all_entry_points(self):
        for transfers in (0, 1):
            with self.subTest(transfers=transfers), self.fixture(30, transfers=transfers) as (a, b):
                before = a.call("state")
                p = before["player"]
                history = p["deputyData"]["guanyu"]["history"]
                self.assertEqual((p["transferCount"], len(history)), (transfers, transfers + 1))
                room = b.call("room/create", {})["room"]
                attempts = {"setup": lineup(TEAM[:2]), "start": {"stage": "easy"},
                            "maxLevel": {}, "room/create": {}, "room/join": {"code": room["code"]}}
                for route, data in attempts.items():
                    error = a.call(route, data, 400)["error"]
                    self.assertIn("转世次数", error)
                    self.assertEqual(a.call("state"), before)
                # A valid replacement still permits play. No invalid extra level-up was stored.
                fixed = a.call("setup", lineup(TEAM[:1]))
                self.assertEqual(fixed["player"]["level"], 30)
                entered = a.call("room/join", {"code": room["code"]})
                self.assertEqual(entered["room"]["status"], "active")
                observed(transfers=transfers, rebirths=len(history), http400=list(attempts),
                         unchanged=True, legalReplacementJoined=True)


if __name__ == "__main__":
    unittest.main()

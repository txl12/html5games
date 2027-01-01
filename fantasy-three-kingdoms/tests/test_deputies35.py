"""v0.3.5. Match the integrated art roster against authoritative combat and saves.

Run from project root with python -B -m unittest discover -s tests -p test_deputies35.py -v
"""
from contextlib import closing
from copy import deepcopy
import json
from pathlib import Path
import unittest
from unittest.mock import patch

import duel
import engine
import server
import techniques
import test_duel
from test_distinction import specimen
from test_game import order


ROSTER = json.loads((Path(__file__).resolve().parents[1] / "web" / "art-lab" /
                     "roster.json").read_text(encoding="utf-8"))
HEROES = ROSTER["heroes"]
PRIOR = {"guanyu", "zhaoyun", "yueying", "machao"}
SEED = 13
# Independent fixtures also cover gender-neutral techniques, whose permissions
# alone would not detect an accidental swap of the displayed character.
MALE = {"lvbu", "xiangyu", "liubang", "huangzhong", "zhugeliang", "zhouyu",
        "caocao", "zhangfei", "guanping", "sunquan", "dianwei", "simayi"}
FEMALE = {"diaochan", "sunshangxiang", "yujifei", "lvzhi"}


def first_round(battle):
    """Hold the lead unit, let each deputy use the server's equipped technique."""
    orders = [order("hero", "guard", "hero")]
    for index, unit in enumerate(battle["units"]):
        if unit["side"] == "us" and unit["id"] != "hero":
            target = {"self": unit["id"], "friend": "hero", "enemy": f"e{index+1}"}
            orders.append(order(unit["id"], "skill", target[unit["skill"]["target"]]))
    return orders


class DeputyRules(unittest.TestCase):
    def test_art_catalog_and_server_permissions(self):
        self.assertEqual(set(ROSTER["prior"]), PRIOR)
        self.assertEqual(set(HEROES), MALE | FEMALE)
        self.assertEqual(len(HEROES) + len(PRIOR), 20)
        self.assertEqual(len({a["sigil"] for a in HEROES.values()}),16)
        self.assertEqual(ROSTER["pending"],[])
        self.assertTrue(PRIOR.isdisjoint(HEROES))
        catalog = {d["id"]: d for d in engine.CATALOG["deputies"]}
        self.assertEqual(set(catalog), PRIOR | HEROES.keys())
        self.assertEqual(len(catalog), len(engine.RULES["deputies"]))
        for kind, art in HEROES.items():
            with self.subTest(deputy=kind):
                row = catalog[kind]
                spec = techniques.ITEMS[art["skill"]]
                skill, = (a for a in row["actions"] if a["id"] == "skill")
                self.assertEqual(row["name"], art["name"])
                self.assertEqual(engine.JOBS[row["job"]]["name"], art["origin"])
                self.assertIn(row["gender"], techniques.GENDERS)
                if kind in MALE | FEMALE:
                    self.assertEqual(row["gender"], "female" if kind in FEMALE else "male")
                if "gender" in art:
                    self.assertEqual(row["gender"], art["gender"])
                self.assertEqual(row["job"], spec["job"])
                self.assertIn(spec["gender"], ("any", row["gender"]))
                self.assertTrue(techniques.allowed(row, spec))
                self.assertEqual(skill["techniqueId"], spec["id"])
                self.assertEqual(skill["name"], spec["name"])
                self.assertEqual(skill["target"], spec.get("target", "enemy"))
                self.assertTrue({"unique", "ult"}.isdisjoint(a["id"] for a in row["actions"]))

    def test_each_deputy_casts_and_replays_to_settlement(self):
        for kind, art in HEROES.items():
            with self.subTest(deputy=kind), patch("distinction.roll", side_effect=lambda: specimen(93, 95)):
                p = engine.create("校阅", "vanguard", kind, "wind", "male")
                b = engine.begin(p, "easy", "roster-" + kind)
                initial = engine.battle_snapshot(p, b)
                ally = engine.public_battle(b)["units"][1]
                for data in (engine.profile(p)["ally"], ally):
                    self.assertEqual(data["gender"], engine.DEPUTIES[kind]["gender"])
                    self.assertEqual(data["skill"]["techniqueId"], art["skill"])
                self.assertEqual((ally["id"], ally["kind"]), ("ally", kind))
                self.assertNotIn("ult", ally["allowedActions"])
                first = first_round(b)
                for forged in ({"action": "ult"}, {"techniqueId": art["skill"]}):
                    with self.assertRaises(engine.Error):
                        engine.validate(b, [first[0], first[1] | forged])
                turns = [first]
                engine.step(p, b, SEED, first)
                casts = [e for e in b["log"] if e["actor"] == "ally" and e["action"] == "skill"]
                self.assertTrue(casts)
                self.assertTrue(all(e["techniqueId"] == art["skill"] for e in casts))
                self.assertIn(first[1]["target"], {e["target"] for e in casts})
                self.assertEqual(casts[0]["actorMp"], ally["mp"] - ally["skill"]["mp"])
                self.assertEqual(engine.replay(initial, "easy", b["id"], SEED, turns), (p, b))
                while b["status"] == "active":
                    self.assertLess(len(turns), engine.RULES["roundLimit"])
                    turns.append(engine.defaults(b, "attack"))
                    engine.step(p, b, SEED, turns[-1])
                self.assertEqual(p["wins"] + p["losses"], 1)
                self.assertEqual(engine.replay(initial, "easy", b["id"], SEED, turns), (p, b))
                if ally["unique"]["sourceStatus"] == "unverified":
                    self.assertEqual(ally["unique"]["chance"], 0)
                    self.assertEqual(ally["unique"]["limit"], 0)
                    self.assertFalse(any(e["actor"] == "ally" and e["action"] in ("unique", "uniqueStatus")
                                         for e in b["log"]))


class DeputyHTTP(unittest.TestCase):
    setUp = test_duel.RoomTests.setUp
    tearDown = test_duel.RoomTests.tearDown
    start = test_duel.RoomTests.start
    stop = test_duel.RoomTests.stop
    begin = test_duel.RoomTests.begin

    def test_old_four_saved_deputies_preserve_formation_and_progress(self):
        team = ["machao", "guanyu", "zhaoyun"]
        self.a.call("maxLevel", {})
        self.a.call("setup", dict(deputies=team, formation="wall"))
        self.a.call("maxLevel", {})
        self.a.call("train", dict(stat="atk"))
        self.a.call("allyTrain", dict(deputy="guanyu", stat="spd"))
        self.a.call("progress", dict(op="transfer", key="scholar", revision=0))
        self.a.call("allyRebirth", dict(deputy="zhaoyun", job="scholar", revision=0))
        # Simulate the actual v0.3.4 save shape in this test's disposable SQLite DB.
        with closing(server.open_db(self.db)) as conn, conn:
            row = conn.execute("SELECT player FROM accounts WHERE account=?", (self.ca["account"],)).fetchone()
            old = json.loads(row[0])
            old["deputyData"] = {k: d for k, d in old["deputyData"].items() if k in PRIOR}
            self.assertEqual(set(old["deputyData"]), PRIOR)
            conn.execute("UPDATE accounts SET player=? WHERE account=?", (server.encode(old), self.ca["account"]))
        self.stop()
        self.start()
        restored = self.a.call("login", self.ca)["player"]
        self.assertEqual((restored["deputies"], restored["deputy"], restored["formation"]),
                         (team, team[0], "wall"))
        self.assertEqual(set(restored["deputyData"]), PRIOR | HEROES.keys())
        for kind in HEROES:
            d = restored["deputyData"][kind]
            self.assertEqual((d["level"], d["xp"], d["points"], d["history"]), (1, 0, 0, []))
        # Camp writes persist the migration. Verify raw state, including skill books,
        # historical jobs, intrinsic rolls, spent resources, and existing stat points.
        self.a.call("setup", dict(deputies=team, formation="wall"))
        with closing(server.open_db(self.db)) as conn:
            row = conn.execute("SELECT player FROM accounts WHERE account=?", (self.ca["account"],)).fetchone()
        saved = json.loads(row[0])
        upgraded = deepcopy(saved)
        for kind in HEROES:
            del saved["deputyData"][kind]
        self.assertEqual(saved, old)
        self.assertEqual(engine.ensure(deepcopy(upgraded)), upgraded)
        self.assertEqual(self.a.call("state")["player"], restored)

    def test_four_by_four_real_room_mirror_lock_and_replay(self):
        picks = list(HEROES)
        self.assertGreaterEqual(len(picks), 6)
        host, guest = picks[:3], picks[3:6]
        for client, team in ((self.a, host), (self.b, guest)):
            client.call("maxLevel", {})
            client.call("setup", dict(deputies=team, formation="wind"))
            client.call("maxLevel", {})
        with patch("duel.secrets.randbits", return_value=SEED):
            left, right = self.begin()
        keys = ["hero", "ally", "ally2", "ally3", "e1", "e2", "e3", "e4"]
        for view, own, rival in ((left, host, guest), (right, guest, host)):
            units = view["battle"]["units"]
            self.assertEqual([u["id"] for u in units], keys)
            self.assertEqual([u["kind"] for u in units[1:4]], own)
            self.assertEqual([u["kind"] for u in units[5:]], rival)
            for unit in units[1:4] + units[5:]:
                kind = unit["kind"]
                self.assertEqual(unit["gender"], engine.DEPUTIES[kind]["gender"])
                self.assertEqual(unit["skill"]["techniqueId"], HEROES[kind]["skill"])
        self.assertEqual(left["battle"], duel.invert(right["battle"]))
        a = test_duel.ref(left) | {"orders": first_round(left["battle"])}
        b = test_duel.ref(right) | {"orders": first_round(right["battle"])}
        team = a["orders"]
        for forged in (team[:-1], team[:3] + [team[1]], team[:3] + [team[3] | {"actor": "e4"}]):
            self.a.call("room/turn", a | {"orders": forged}, 400)
        self.assertFalse(self.a.call("state")["room"]["submitted"])
        locked = self.a.call("room/turn", a)
        self.assertTrue(locked["room"]["submitted"])
        self.a.call("room/turn", a, 409)
        waiting = self.b.call("state")
        self.assertTrue(waiting["room"]["otherSubmitted"])
        self.assertEqual(waiting["battle"], right["battle"])
        for view in (locked, waiting):
            for data in (view["room"], view["battle"]):
                self.assertTrue({"history", "seed", "orders", "initial"}.isdisjoint(data))
        right = self.b.call("room/turn", b)
        left = self.a.call("state")
        self.assertEqual(left["battle"], duel.invert(right["battle"]))
        self.assertEqual(left["battle"]["round"], 2)
        self.b.call("room/turn", b, 409)
        with closing(server.open_db(self.db)) as conn:
            row = conn.execute("SELECT body FROM duel_rooms WHERE id=?", (a["id"],)).fetchone()
        body = json.loads(row[0])
        self.assertEqual(body["seed"], SEED)
        self.assertEqual(body["orders"], [None, None])
        normalized = [o | {"actor": duel.SWAP[o["actor"]], "target": duel.SWAP[o["target"]]}
                      for o in b["orders"]]
        self.assertEqual(body["history"], [dict(host=team, guest=normalized, automatic=[])])
        self.assertEqual(duel.replay(body), body["battle"])
        self.assertEqual(engine.public_battle(duel.replay(body)), left["battle"])


if __name__ == "__main__":
    unittest.main()

"""Version 6 training, combat effects and compatibility against the c8c3ce6 baseline."""
from contextlib import closing
from copy import deepcopy
import hashlib
import json
import unittest
from unittest.mock import patch

import duel
import engine
import server
import techniques
import test_duel
from test_duel import ref
from test_energy import wait, dose
from test_game import commands, order


def trained(key):
    spec = techniques.ITEMS[key]
    gender = spec["gender"] if spec["gender"] != "any" else "female"
    p = engine.create("试招", spec["job"], "guanyu", "wind", gender)
    techniques.modify(p, "learn", key, 0)
    techniques.modify(p, "equip", key, 1)
    return p


def cast(b, target="e1"):
    engine.step(None, b, 1, [order("hero", "skill", target), wait("ally")],
                opposition=[wait("e1"), wait("e2")])


class TechniqueRules(unittest.TestCase):
    def test_catalog_permissions_all_jobs_and_genders(self):
        self.assertEqual(len(techniques.CATALOG), 16)
        for job in engine.JOBS:
            for gender in ("male", "female", None):
                p = engine.create("试招", job, "guanyu", "wind", gender)
                options = engine.profile(p)["techniques"]["options"]
                n = 7 if job == "vanguard" else 6
                self.assertEqual(len(options), n)
                self.assertEqual(sum(o["allowed"] for o in options), n-1 if gender else n-2)
                for row in techniques.CATALOG:
                    candidate = deepcopy(p)
                    if row["gender"] == "any":
                        self.assertIsNone(row["sourceGender"])
                        self.assertEqual(row["accessSource"], "project")
                    if row["job"] == job and row["gender"] in ("any", gender):
                        techniques.modify(candidate, "learn", row["id"], 0)
                        techniques.modify(candidate, "equip", row["id"], 1)
                        self.assertEqual(engine.profile(candidate)["skill"]["name"], row["name"])
                    else:
                        for op in ("learn", "equip"):
                            with self.assertRaises(engine.Error):
                                techniques.modify(candidate, op, row["id"], 0)
                            self.assertEqual(candidate, p)

    def test_every_technique_frozen_in_replay(self):
        for key, spec in techniques.ITEMS.items():
            with self.subTest(key=key):
                p = trained(key)
                b = engine.begin(p, "easy", key)
                snapshot = engine.battle_snapshot(p, b)
                target = "hero" if "target" in spec else "e1"
                orders = [order("hero", "skill", target), wait("ally")]
                engine.step(p, b, 1, orders)
                event = next(e for e in b["log"] if e["actor"] == "hero")
                self.assertIn(spec["name"], event["text"])
                self.assertEqual(event["actorMp"], 36)
                self.assertIsInstance(event["targetMp"], int)
                self.assertIsInstance(event["targetHp"], int)
                with patch.dict(spec, power=1, name="后续试验"):
                    self.assertEqual(engine.replay(snapshot, "easy", key, 1, [orders]), (p, b))

    def test_physical_drain_sacrifice_and_team_ward(self):
        for key in ("cleave", "surge", "sacrifice", "bastion"):
            b = engine.begin(trained(key), "easy", key)
            hero, ally, enemy, _ = b["units"]
            hero["spd"] = 500
            enemy["def"] = 10000
            cast(b, "hero" if key == "bastion" else "e1")
            if key == "bastion":
                for unit in (hero, ally):
                    self.assertEqual(engine.effect(unit, "铁壁")["guardPct"], 20)
            elif key == "sacrifice":
                self.assertLess(hero["hp"], hero["maxHp"])
                self.assertLess(enemy["hp"], enemy["maxHp"] - 2)
            else:
                self.assertEqual(enemy["mp"], 48 if key == "cleave" else 44)
                self.assertLess(enemy["hp"], enemy["maxHp"])

    def test_control_order_constraints_release_and_waking(self):
        for key, name in (("seal", "封"), ("confuse", "乱"), ("snare", "围")):
            b = engine.begin(trained(key), "normal", key)
            b["units"][0]["spd"] = 500
            cast(b)
            victim = b["units"][2]
            self.assertEqual(techniques.control(victim), name)
            victim["mp"] = 1
            if name == "乱":
                self.assertTrue(any(e["actor"] == "e1" and e["action"] == "attack" for e in b["log"]))
            mirror = duel.invert(b)
            mirror["supplies"]["us"] = {"mp": 2}
            with self.assertRaises(engine.Error):
                engine.validate(mirror, [order("hero", "attack", "e1"), wait("ally")])
            if name == "围":
                engine.validate(mirror, [dose(), wait("ally")])
                engine.strike(b["units"][0], victim, {"type": "atk", "power": 120}, False, 100, engine.Random(1))
                self.assertIsNone(techniques.control(victim))
            else:
                with self.assertRaises(engine.Error):
                    engine.validate(mirror, [dose(), wait("ally")])
        release = engine.begin(trained("rescue"), "easy", "rescue")
        release["units"][0]["spd"] = 500
        release["units"][1]["effects"] = [dict(source="control", name="封", turns=2)]
        cast(release, "ally")
        self.assertIsNone(techniques.control(release["units"][1]))

    def test_stacked_poison_precedes_actions_and_spells_have_distinct_targets(self):
        for key in ("thunder", "rain", "blaze", "poison"):
            b = engine.begin(trained(key), "normal", key)
            b["units"][0]["spd"] = 500
            cast(b)
            hits = [e for e in b["log"] if e["action"] == "skill"]
            self.assertEqual(len(hits), 2 if key in ("rain", "blaze") else 1)
            self.assertTrue(all(e["damage"] for e in hits))
            if key != "poison":
                continue
            cast(b)
            second = [e for e in b["log"] if e["round"] == 2]
            self.assertEqual((second[0]["action"], second[0]["damage"]), ("poison", hits[0]["damage"] // 2))
            self.assertEqual(len([e for e in b["units"][2]["effects"] if e["name"] == "毒"]), 2)
            engine.step(None, b, 1, [wait("hero"), wait("ally")], opposition=[wait("e1"), wait("e2")])
            third = [e for e in b["log"] if e["round"] == 3]
            self.assertEqual([e["action"] for e in third[:2]], ["poison", "poison"])


    def test_simultaneous_last_poison_ticks_draw(self):
        b = engine.begin(trained("poison"), "normal", "draw")
        for u in b["units"]:
            u["hp"] = 1
            techniques.poison(u, {"layers": 2, "ticks": 2}, 4)
        engine.step(None, b, 1, [wait("hero"), wait("ally")], opposition=[wait("e1"), wait("e2")])
        self.assertEqual(b["status"], "draw")
        self.assertTrue(all(e["action"] == "poison" for e in b["log"]))


class TechniqueHTTP(unittest.TestCase):
    start = test_duel.RoomTests.start
    stop = test_duel.RoomTests.stop
    setUp = test_duel.RoomTests.setUp
    tearDown = test_duel.RoomTests.tearDown
    begin = test_duel.RoomTests.begin

    def change(self, op, key, status=200):
        rev = self.a.call("state")["player"]["techniques"]["revision"]
        return self.a.call("technique", dict(id=key, op=op, revision=rev), status)

    def test_legacy_gender_new_creation_and_transfer(self):
        self.assertIsNone(self.a.call("state")["player"]["gender"])
        self.change("learn", "cleave", 400)
        for gender in ("any", None, [], False):
            self.a.call("gender", {"gender": gender}, 400)
        self.a.call("gender", {"gender": "female"})
        self.a.call("gender", {"gender": "male"}, 409)
        for bad in ("cleave", "seal", "rain", "unlisted", []):
            self.change("learn", bad, 400)
        self.change("equip", "surge", 400)
        learned = self.change("learn", "surge")
        self.a.call("technique", dict(id="surge", op="equip", revision=0), 409)
        self.assertEqual(self.a.call("state"), learned)
        self.change("equip", "surge")
        after = self.a.call("progress", dict(op="transfer", key="scholar", revision=0))
        self.assertEqual(after["player"]["techniques"]["equipped"], "default")
        self.assertIn("surge", after["player"]["techniques"]["learned"])
        self.change("equip", "surge", 400)
        self.change("learn", "seal")
        self.change("equip", "seal")
        back = self.a.call("progress", dict(op="transfer", key="vanguard", revision=1))
        self.assertEqual(back["player"]["skill"]["techniqueId"], "surge")
        self.assertEqual(set(back["player"]["techniques"]["learned"]), {"surge", "seal"})
        self.stop()
        self.start()
        self.assertEqual(self.a.call("login", self.ca), back)
        self.c.call("register", {"account": "new_character", "password": "test_case"})
        data = dict(name="新将", job="scholar", deputy="guanyu", formation="wind")
        for value in ("any", None, 0, "Male"):
            self.c.call("create", data | {"gender": value}, 400)
        new = self.c.call("create", data | {"gender": "male"})
        self.assertEqual(new["player"]["gender"], "male")
        self.c.call("gender", {"gender": "female"}, 409)

    def test_deputy_gender_on_profile_transfer_and_mirrored_battle(self):
        expected = {"guanyu": "male", "zhaoyun": "male", "yueying": "female"}
        for client in (self.a, self.b):
            client.call("maxLevel", {})
            client.call("setup", dict(formation="wall", deputies=list(expected)))
            client.call("maxLevel", {})
        self.a.call("progress", dict(op="transfer", key="scholar", revision=0))
        state = self.a.call("allyRebirth", dict(deputy="guanyu", job="scholar", revision=0))
        expected["machao"] = "male"
        from pathlib import Path
        import json
        folder = Path(__file__).resolve().parents[1]/"docs/art35"
        for row in json.loads((folder/"lineup.json").read_text("utf8")):
            if (folder/(row["batch"]+".json")).is_file():
                expected[row["id"]] = row["gender"]
        self.assertEqual({x["id"]: x["gender"] for x in state["catalog"]["deputies"]}, expected)
        self.assertEqual({k: v["gender"] for k, v in state["player"]["deputyData"].items()}, expected)
        self.assertEqual(state["player"]["ally"]["gender"], "male")
        for view in self.begin():
            deputy_units = [u for u in view["battle"]["units"] if u["kind"] in expected]
            self.assertEqual(len(deputy_units), 6)
            for u in deputy_units:
                self.assertEqual(u["gender"], expected[u["kind"]])

    def test_forged_orders_and_independent_skill_xp(self):
        self.a.call("gender", {"gender": "male"})
        self.change("learn", "cleave")
        self.change("equip", "cleave")
        with patch.object(server.secrets, "randbits", return_value=13):
            state = self.a.call("start", {"stage": "easy"})
        self.change("equip", "default", 409)
        req = commands(state["battle"])
        req["orders"][0]["techniqueId"] = "surge"
        self.a.call("turn", req, 400)
        self.assertEqual(self.a.call("state"), state)
        while state["battle"]["status"] == "active":
            state = self.a.call("turn", commands(state["battle"]))
        current = state["player"]["skill"]
        self.assertGreater(current["xp"], 0)
        self.assertEqual(self.change("equip", "default")["player"]["skill"]["xp"], 0)
        self.assertEqual(self.change("equip", "cleave")["player"]["skill"], current)
        with patch.dict(techniques.ITEMS["cleave"], power=1, name="变更后"):
            check = self.a.call("replay?id=" + state["battle"]["id"])
            self.assertTrue(check["verified"])
            self.assertEqual(check["battle"], state["battle"])

    def test_v5_ongoing_save_preserves_digest_then_chooses_gender(self):
        # Snapshot and result digests from c8c3ce6 on the unmodified version 5 engine.
        def digest(battle):
            return hashlib.sha256(json.dumps(battle, sort_keys=True).encode()).hexdigest()

        with patch("distinction.roll", return_value=dict(aptitude=94, growthRate=90)):
            initial = engine.create("性别", "scholar", "guanyu", "wind")
        initial.pop("gender")
        initial.pop("techniques")
        moves = [[order("hero", "skill", "e1"), order("ally", "skill", "e1")]]
        p, b = engine.replay(initial, "normal", "v5-baseline", 13, moves, version=5)
        self.assertEqual(digest(b), "0d572db22cf0cc4160a15c3c18af7e359c17c425d2fb8753efb68507cb2facf7")
        p.pop("gender")
        p.pop("techniques")
        initial.update(_energy=b["energy"], _medicines=b["medicines"])
        with closing(server.open_db(self.db)) as conn, conn:
            uid = conn.execute("SELECT id FROM accounts WHERE account='first_player'").fetchone()[0]
            conn.execute("INSERT INTO battles VALUES(?,?,?,?,?,?,?)",
                         (b["id"], uid, 5, 13, server.encode(initial), server.encode(moves), server.encode(b)))
            conn.execute("UPDATE accounts SET player=?,current_battle=? WHERE id=?",
                         (server.encode(p), b["id"], uid))
        self.assertIsNone(self.a.call("state")["player"]["gender"])
        self.a.call("gender", {"gender": "female"}, 409)
        state = self.a.call("retreat", dict(id=b["id"], round=2))
        self.assertEqual(self.a.call("gender", {"gender": "female"})["battle"], state["battle"])
        check = self.a.call("replay?id=" + b["id"])
        self.assertTrue(check["verified"])
        self.assertEqual(check["battle"], state["battle"])
        self.assertEqual(check["version"], 5)
        with closing(server.open_db(self.db)) as conn:
            final = json.loads(conn.execute("SELECT state FROM battles WHERE id=?", (b["id"],)).fetchone()[0])
        self.assertEqual(digest(final), "849568e67461ac99641977ff3fc2b01864d9478a207899a4cb69246ea04e9e27")

    def test_v5_locked_room_resumes_before_training(self):
        a, b = self.begin()
        payload = ref(a) | {"orders": [wait("hero"), wait("ally")]}
        self.a.call("room/turn", payload)
        with closing(server.open_db(self.db)) as conn, conn:
            rid, body = conn.execute("SELECT id,body FROM duel_rooms").fetchone()
            saved = json.loads(body)
            saved["version"] = 5
            saved["battle"].pop("version")
            duel.save(conn, rid, saved)
        self.stop()
        self.start()
        a = self.a.call("login", self.ca)
        self.b.call("login", self.cb)
        self.assertTrue(a["room"]["submitted"])
        self.a.call("gender", {"gender": "male"}, 409)
        self.a.call("room/turn", payload, 409)
        resolved = self.b.call("room/turn", payload)
        self.assertEqual(resolved["battle"]["round"], 2)
        self.assertTrue(all("actorMp" not in e for e in resolved["battle"]["log"]))
        self.assertEqual(duel.invert(resolved["battle"]), self.a.call("state")["battle"])

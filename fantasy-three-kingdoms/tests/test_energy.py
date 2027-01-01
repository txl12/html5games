"""Version 5 resource, wait, medicine, private orders and historical replay boundaries."""
from contextlib import closing
from copy import deepcopy
import hashlib
import json
import unittest
from unittest.mock import patch

import duel
import engine
import medicine
import server
import test_duel
from test_duel import ref
from test_game import commands, order


def wait(uid):
    return order(uid, "guard", uid)


def dose(target="hero", item="mp", who="hero"):
    return order(who, "medicine", target) | {"item": item}


def fixture():
    with patch("distinction.roll", return_value=dict(aptitude=94, growthRate=90)):
        return engine.create("前军", "scholar", "guanyu", "wind")


def controls(battle, side):
    return [wait(u["id"]) for u in battle["units"] if u["side"] == side and u["hp"]]


class ResourceRules(unittest.TestCase):
    def setUp(self):
        self.p = fixture()
        self.b = engine.begin(self.p, "normal", "energy")
        self.hero, self.ally, self.enemy, _ = self.b["units"]

    def step(self, orders, seed=1):
        engine.step(self.p, self.b, seed, orders, opposition=controls(self.b, "them"))

    def denied(self, orders):
        before = deepcopy((self.p, self.b))
        with self.assertRaises(engine.Error):
            self.step(orders)
        self.assertEqual((self.p, self.b), before)

    def test_free_attack_skill_threshold_and_single_charge(self):
        api = engine.public_battle(self.b)["units"][0]
        actions = {a["id"]: a for a in api["actions"]}
        self.assertEqual(set(actions), {"attack", "guard", "skill", "medicine"})
        self.assertEqual((actions["attack"]["mp"], actions["attack"]["mpSource"]), (0, "user"))
        self.assertEqual(actions["attack"]["restoreMpSource"], "pending")
        self.assertEqual(actions["guard"]["restoreMp"], 0)
        self.assertEqual(api["unique"]["mp"], 0)
        self.hero["mp"] = 0
        for fake in ("unique", "ult", "skill"):
            self.denied([order("hero", fake, "e1"), wait("ally")])
        self.step([order("hero", "attack", "e1"), wait("ally")])
        self.assertEqual(self.hero["mp"], actions["attack"]["restoreMp"])
        self.hero["mp"] = self.hero["maxMp"] - 1
        self.step([order("hero", "attack", "e1"), wait("ally")])
        self.assertEqual(self.hero["mp"], self.hero["maxMp"])
        cost = actions["skill"]["mp"]
        self.hero["mp"] = cost - 1
        skill = [order("hero", "skill", "e1"), wait("ally")]
        self.denied(skill)
        self.denied([skill[0] | {"mp": 0}, skill[1]])
        self.hero["mp"] = cost
        self.step(skill)
        self.assertEqual(self.hero["mp"], 0)
        hits = [e for e in self.b["log"] if e["actor"] == "hero" and e["round"] == 3]
        self.assertEqual([e["action"] for e in hits].count("skill"), 2)
        self.assertEqual([e["action"] for e in hits].count("unique"), 1)

    def test_four_vs_four_wait_no_bonus_or_priority(self):
        self.p["level"] = 40
        engine.set_team(self.p, ["zhaoyun", "guanyu", "yueying"], "wind")
        b = engine.begin(self.p, "normal", "four")
        for i, u in enumerate(b["units"]):
            u["mp"] = i
            u["effects"] = [dict(name="迟缓", turns=1)]
        hero, enemy = b["units"][0], b["units"][4]
        enemy["spd"] = 1000
        enemy["mp"] = 0
        self.assertEqual(len(b["units"]), 8)
        opposition = controls(b, "them")
        opposition[0] = order("e1", "attack", "hero")
        reference = deepcopy(b)
        engine.step(None, b, 17, controls(b, "us"), opposition=opposition)
        actions = controls(reference, "us")
        actions[0] = order("hero", "attack", "e1")
        engine.step(None, reference, 17, actions, opposition=opposition)
        self.assertEqual(b["log"][0]["actor"], "e1")
        self.assertEqual(hero["hp"], reference["units"][0]["hp"])
        self.assertLess(hero["hp"], hero["maxHp"])
        self.assertEqual([e["action"] for e in b["log"]].count("guard"), 7)
        for i, u in enumerate(b["units"]):
            if u is not enemy:
                self.assertEqual(u["mp"], i)
            self.assertEqual(u["effects"], [])

    def test_supplies_invalid_orders_and_no_retarget(self):
        self.denied([dose(), wait("ally")])
        self.hero["mp"] = self.ally["mp"] = 0
        self.enemy["mp"] = 0
        for invalid in (dose("e1"), dose(item="bad"), dose(item=[]), dose() | {"amount": 1},
                        order("hero", "medicine", "ally"), order("hero") | {"item": "mp"}):
            self.denied([invalid, wait("ally")])
        self.denied([wait("hero"), dose(who="ally")])
        self.b["supplies"]["us"]["mp"] = 0
        self.denied([dose(), wait("ally")])
        self.b["supplies"]["us"]["mp"] = 1
        self.ally["hp"] = 1
        self.enemy["spd"] = 1000
        opposition = [order("e1", "attack", "ally"), wait("e2")]
        engine.step(None, self.b, 17, [dose("ally"), wait("ally")], opposition=opposition)
        self.assertEqual((self.ally["hp"], self.hero["mp"]), (0, 0))
        self.assertEqual(self.b["supplies"]["us"]["mp"], 1)
        event = next(e for e in self.b["log"] if e["action"] == "medicine")
        self.assertEqual((event["target"], event["restored"]), ("ally", 0))
        self.denied([dose("ally")])

    def test_hp_dose_caps_at_missing_and_does_not_cleanse(self):
        self.ally["hp"] -= 17
        self.ally["effects"] = [dict(name="破甲", turns=2)]
        stock = self.b["supplies"]["us"]["hp"]
        self.step([dose("ally", "hp"), wait("ally")])
        self.assertEqual(self.ally["hp"], self.ally["maxHp"])
        self.assertEqual(self.b["supplies"]["us"]["hp"], stock - 1)
        self.assertEqual(engine.effect(self.ally, "破甲")["turns"], 1)
        event = next(e for e in self.b["log"] if e["action"] == "medicine")
        self.assertEqual((event["heal"], event["restored"], event["item"]), (17, 17, "hp"))
        self.assertFalse(any(e["action"] == "unique" for e in self.b["log"]))

    def test_dead_actor_or_full_at_resolution_spends_nothing(self):
        self.ally["mp"] -= 1
        self.ally["spd"] = 1000
        stock = self.b["supplies"]["us"].copy()
        self.step([dose("ally"), order("ally", "attack", "e1")])
        self.assertEqual(self.b["supplies"]["us"], stock)
        self.assertEqual(self.ally["mp"], self.ally["maxMp"])
        self.hero["mp"] = 0
        self.hero["hp"] = 1
        self.enemy["spd"] = 2000
        enemy = [order("e1", "attack", "hero"), wait("e2")]
        engine.step(None, self.b, 3, [dose(), wait("ally")], opposition=enemy)
        self.assertEqual((self.hero["hp"], self.hero["mp"]), (0, 0))
        self.assertEqual(self.b["supplies"]["us"], stock)
        self.assertFalse(any(e["round"] == 2 and e["actor"] == "hero" for e in self.b["log"]))


class EnergyHTTP(unittest.TestCase):
    # Reuse temporary server helpers without inheriting unrelated tests.
    start = test_duel.RoomTests.start
    stop = test_duel.RoomTests.stop
    setUp = test_duel.RoomTests.setUp
    tearDown = test_duel.RoomTests.tearDown
    begin = test_duel.RoomTests.begin

    def test_frozen_v4_unchanged_and_no_medicine(self):
        # Both hashes were taken from e79311b, using seed 12 and the same frozen deputy rolls.
        def digest(data):
            return hashlib.sha256(json.dumps(data, sort_keys=True).encode()).hexdigest()

        initial = fixture()
        initial.pop("inventory")
        moves = [[order("hero", "skill"), order("ally", "skill")]]
        p, b = engine.replay(initial, "normal", "before-energy", 12, moves, version=4)
        self.assertEqual(digest(b), "81c5d6ea515d3fd84cb118ea1a4aeb7bc78ecae32812ab077a87092f5770d9b7")
        p.pop("inventory")
        with closing(server.open_db(self.db)) as conn, conn:
            uid = conn.execute("SELECT id FROM accounts WHERE account='first_player'").fetchone()[0]
            conn.execute("INSERT INTO battles VALUES(?,?,?,?,?,?,?)",
                         (b["id"], uid, 4, 12, server.encode(initial), server.encode(moves), server.encode(b)))
            conn.execute("UPDATE accounts SET player=?,current_battle=? WHERE id=?",
                         (server.encode(p), b["id"], uid))
        first = self.a.call("state")
        self.assertNotIn("supplies", first["battle"])
        header = dict(id=b["id"], round=2)
        self.a.call("turn", header | {"orders": [dose(), wait("ally")]}, 400)
        self.assertEqual(self.a.call("state"), first)
        guard = first["battle"]["units"][1]["actions"][1]
        self.assertEqual((guard["restoreMp"], guard["restoreMpSource"]), (30, "legacy"))
        state = self.a.call("turn", header | {"orders": [order("hero"), wait("ally")]})
        self.assertEqual([u["mp"] for u in state["battle"]["units"][:2]], [54, 60])
        while state["battle"]["status"] == "active":
            state = self.a.call("turn", commands(state["battle"]))
        record = self.a.call("replay?id=" + b["id"])
        self.assertTrue(record["verified"])
        self.assertEqual(record["version"], 4)
        self.assertEqual(record["battle"], state["battle"])
        with closing(server.open_db(self.db)) as conn:
            final = json.loads(conn.execute("SELECT state FROM battles WHERE id=?", (b["id"],)).fetchone()[0])
        self.assertEqual(digest(final), "a1e813a3b287f9e39b58f1806bafb7d6b3510a199f781015d0839d5c8d509cba")

    def test_pve_kit_restart_retry_replay_and_new_config(self):
        a = self.a
        before = a.call("state")["player"]["inventory"]
        with patch.object(server.secrets, "randbits", return_value=12):
            b = a.call("start", {"stage": "easy"})["battle"]
        first = dict(id=b["id"], round=1, orders=[order("hero", "skill", "e1"), wait("ally")])
        spent = a.call("turn", first)["battle"]
        diff = deepcopy(engine.RULES["energy"])
        diff["attack"]["restoreMp"] = 1
        diff["skill"]["mpByLevel"][0] = 9
        diff["maxMp"] = 45
        with patch.dict(engine.RULES, energy=diff), patch.dict(medicine.ITEMS["mp"], amount=1):
            self.stop()
            self.start()
            state = self.a.call("login", self.ca)
            self.assertEqual(state["battle"], spent)
            second = dict(id=b["id"], round=2, orders=[dose(), wait("ally")])
            use = self.a.call("turn", second)
            self.a.call("turn", second, 409)
            self.assertEqual(self.a.call("state"), use)
            stock = use["player"]["inventory"]
            self.assertEqual(stock["mp"], before["mp"] - 1)
            self.assertEqual(use["battle"]["supplies"], {"us": stock})
            event = next(e for e in use["battle"]["log"] if e["action"] == "medicine")
            self.assertEqual((event["item"], event["restored"], event["heal"]), ("mp", 24, 0))
            self.assertEqual(use["battle"]["units"][0]["mp"], 60)
            self.assertFalse(any(e["actor"] == "hero" and e["round"] == 2 and e["action"] == "unique"
                                 for e in use["battle"]["log"]))
            end = self.a.call("retreat", dict(id=b["id"], round=3))
            replay = self.a.call("replay?id=" + b["id"])
            self.assertTrue(replay["verified"])
            self.assertEqual(replay["battle"], end["battle"])
            self.assertEqual(replay["player"]["inventory"], stock)
            new = self.a.call("start", {"stage": "easy"})["battle"]
            hero = new["units"][0]
            self.assertEqual((hero["maxMp"], hero["skill"]["mp"], hero["actions"][0]["restoreMp"]),
                             (45, 9, 1))
            self.assertEqual(new["supplies"], {"us": stock})
            self.assertEqual(new["medicines"]["mp"]["amount"], 1)

    @patch("engine.VERSION", 6)  # Keep testing archived v6 claim semantics.
    def test_duel_four_pending_reload_timeout_and_surrender(self):
        for client in (self.a, self.b):
            client.call("maxLevel", {})
            client.call("setup", dict(deputies=["guanyu", "zhaoyun", "yueying"], formation="wall"))
            client.call("maxLevel", {})
        a, b = self.begin()
        trial = medicine.trial()
        self.assertEqual(a["battle"]["supplies"], {"us": trial})
        self.assertEqual(b["battle"]["supplies"], {"us": trial})
        cast = [order("hero", "skill", "e1"), wait("ally"), wait("ally2"), wait("ally3")]
        self.a.call("room/turn", ref(a) | {"orders": cast})
        b = self.b.call("room/turn", ref(b) | {"orders": cast})
        a = self.a.call("state")
        old = b["battle"]["units"][0]["mp"]
        self.assertLess(old, 60)
        consume = ref(b) | {"orders": [dose(), *cast[1:]]}
        with patch.object(duel, "now", return_value=2000):
            pending = self.b.call("room/turn", consume)
            self.b.call("room/turn", consume, 409)
            self.assertEqual(pending["battle"], b["battle"])
            self.assertEqual(self.a.call("state")["battle"], a["battle"])
            self.stop()
            self.start()
            self.assertEqual(self.b.call("login", self.cb), pending)
            self.a.call("login", self.ca)
        with patch.object(duel, "now", return_value=2120):
            settled = self.a.call("room/claim", ref(a))
            self.b.call("room/claim", ref(b), 409)
            self.b.call("room/turn", consume, 409)
        other = self.b.call("state")
        self.assertEqual(settled["battle"]["supplies"], {"us": trial})
        self.assertEqual(other["battle"]["supplies"], {"us": trial | {"mp": trial["mp"] - 1}})
        self.assertEqual(settled["battle"]["units"][0]["mp"], old)
        self.assertEqual(other["battle"]["units"][0]["mp"], 60)
        self.assertEqual(settled["player"]["inventory"], a["player"]["inventory"])
        self.assertEqual(other["player"]["inventory"], b["player"]["inventory"])
        self.assertEqual(sum(e["action"] == "medicine" for e in settled["battle"]["log"]), 1)
        self.a.call("room/turn", ref(settled) | {"orders": consume["orders"]})
        ended = self.b.call("room/leave", ref(other))
        host = self.a.call("state")
        self.assertEqual(host["battle"]["units"][0]["mp"], old)
        self.assertEqual(host["battle"]["supplies"], {"us": trial})
        self.assertEqual(ended["player"]["inventory"], b["player"]["inventory"])

    def test_legacy_duel_locked_before_upgrade(self):
        a, b = self.begin()
        cast = [order("hero", "skill", "e1"), wait("ally")]
        self.a.call("room/turn", ref(a) | {"orders": cast})
        b = self.b.call("room/turn", ref(b) | {"orders": cast})
        old = ref(b) | {"orders": [wait("hero"), wait("ally")]}
        self.b.call("room/turn", old)
        with closing(server.open_db(self.db)) as conn, conn:
            rid, body = conn.execute("SELECT id, body FROM duel_rooms").fetchone()
            saved = json.loads(body)
            saved["version"] = 4
            battle = saved["battle"]
            for key in ("supplies", "medicines", "energy"):
                del battle[key]
            for u in battle["units"]:
                for key in engine.MP_FIELDS:
                    u["unique"].pop(key)
                    if key != "mp":
                        u["skill"].pop(key)
            duel.save(conn, rid, saved)
        self.stop()
        self.start()
        pending = self.b.call("login", self.cb)
        self.assertTrue(pending["room"]["submitted"])
        self.assertNotIn("supplies", pending["battle"])
        self.b.call("room/turn", old, 409)
        self.a.call("login", self.ca)
        self.a.call("room/turn", old | {"orders": [dose(), wait("ally")]}, 400)
        second = self.a.call("room/turn", old)
        self.assertEqual(second["battle"]["round"], 3)
        self.assertTrue(all(u["mp"] == 60 for u in second["battle"]["units"]))
        self.assertEqual(duel.invert(second["battle"]), self.b.call("state")["battle"])

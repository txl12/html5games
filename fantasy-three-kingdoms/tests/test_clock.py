"""Round timer boundary, worker contention, offline recovery and private replay."""
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
import json
import time
import unittest
from unittest.mock import patch

import duel
import engine
import round_clock
import server
import test_duel
from test_duel import ref
from test_game import commands, order
from test_medicine import dose


def wait(u):
    return order(u,"guard",u)


class Clock(unittest.TestCase):
    setUp = test_duel.RoomTests.setUp
    tearDown = test_duel.RoomTests.tearDown
    start = test_duel.RoomTests.start
    stop = test_duel.RoomTests.stop
    begin = test_duel.RoomTests.begin

    def rows(self):
        with closing(server.open_db(self.db)) as conn:
            return list(map(dict,conn.execute("SELECT * FROM round_clocks")))

    def expired(self):
        with closing(server.open_db(self.db)) as conn,conn:
            conn.execute("UPDATE round_clocks SET due=?", (time.time()-7200,))

    def room(self):
        with closing(server.open_db(self.db)) as conn:
            return json.loads(conn.execute("SELECT body FROM duel_rooms").fetchone()[0])

    def test_one_second_before_and_exact_deadline_are_distinct(self):
        with patch("round_clock.now", return_value=1000) as t:
            data = self.a.call("start", {"stage":"normal"})
            self.assertEqual(data["timer"], {"seconds":60,"deadline":1060000,"fallback":"attack"})
            t.return_value=1059.999
            data=self.a.call("turn",commands(data["battle"]))
            self.assertEqual(data["timer"]["deadline"],1119999)
            turn=commands(data["battle"])
            t.return_value=1119.999
            self.a.call("turn",turn,409)
            round_clock.sweep(self.db)
            auto=self.a.call("state")
            self.assertEqual(auto["battle"]["round"],3)
            self.assertEqual(sum(e["action"]=="timeout" for e in auto["battle"]["log"]),1)
            self.a.call("turn",turn,409)
            self.assertEqual(self.a.call("state"),auto)
            self.a.call("retreat",{"id":turn["id"],"round":3})
            self.assertTrue(self.a.call("replay?id="+turn["id"])["verified"])
            self.assertFalse(self.rows())

    def test_restart_offline_catchup_does_not_burst(self):
        self.a.call("start", {"stage":"easy"})
        self.stop()
        self.expired()
        self.start()
        for _ in range(100):
            if self.rows()[0]["turn"]==2: break
            time.sleep(.02)
        self.assertEqual(self.rows()[0]["turn"],2)
        self.assertGreater(self.rows()[0]["due"],time.time()+55)
        self.assertEqual(self.a.call("login",self.ca)["battle"]["round"],2)

    def test_two_workers_automatic_victory_or_loss_settles_once(self):
        # Freeze background loops, then issue competing sweeps against the same SQLite file.
        self.a.call("start", {"stage":"easy"})
        self.stop()
        try:
            with ThreadPoolExecutor(max_workers=2) as pool:
                for _ in range(engine.RULES["roundLimit"]):
                    self.expired()
                    self.assertEqual(sum(pool.map(round_clock.sweep,[self.db,self.db])),1)
                    if not self.rows():break
            self.assertFalse(self.rows())
            self.assertEqual(round_clock.sweep(self.db),0)
        finally:
            self.start()
        state=self.a.call("login",self.ca)
        self.assertEqual(state["player"]["wins"]+state["player"]["losses"],1)
        replay=self.a.call("replay?id="+state["battle"]["id"])
        self.assertTrue(replay["verified"])
        self.assertEqual(replay["battle"],state["battle"])
        self.assertEqual(replay["player"]["xp"],state["player"]["xp"])

    def test_duel_first_lock_never_extends_time_and_dose_is_preserved(self):
        with patch("round_clock.now",return_value=1000) as t:
            a,b=self.begin()
            self.assertEqual(a["timer"],b["timer"])
            self.assertEqual(a["timer"]["deadline"],1060000)
            cast=[order("hero","skill","e1"),wait("ally")]
            t.return_value=1020
            self.a.call("room/turn",ref(a)|{"orders":cast})
            b=self.b.call("room/turn",ref(b)|{"orders":cast})
            self.assertEqual(b["timer"]["deadline"],1080000)
            stock=b["battle"]["supplies"]["us"]["mp"]
            req=ref(b)|{"orders":[dose("mp","hero"),wait("ally")]}
            t.return_value=1079.99
            pending=self.b.call("room/turn",req)
            self.assertEqual(pending["timer"],b["timer"])
            self.assertEqual(pending["battle"]["supplies"]["us"]["mp"],stock)
            self.stop()
            self.start()
            self.a.call("login",self.ca)
            self.b.call("login",self.cb)
            t.return_value=1080
            self.a.call("room/turn",ref(b)|{"orders":cast},409)
            round_clock.sweep(self.db)
            self.b.call("room/turn",req,409)
            b=self.b.call("state")
            self.assertEqual(b["battle"]["supplies"]["us"]["mp"],stock-1)
            self.assertEqual(b["battle"]["round"],3)
            self.assertEqual(sum(e["action"]=="medicine" for e in b["battle"]["log"]),1)
            self.assertEqual(self.room()["history"][1]["automatic"],[0])
            self.assertEqual(duel.replay(self.room()),self.room()["battle"])
            self.assertNotIn("history",b["room"])
            self.assertNotIn("seed",b["battle"])
            t.return_value=1141
            round_clock.sweep(self.db)
            self.assertEqual(self.room()["history"][-1]["automatic"],[0,1])
            self.assertEqual(duel.replay(self.room()),self.room()["battle"])
            self.b.call("room/leave",ref(self.b.call("state")))
            self.assertFalse(self.rows())

    def test_frozen_v6_and_legacy_roster(self):
        with patch("engine.VERSION",6):
            a,b=self.begin()
        self.assertNotIn("timer",a)
        self.assertFalse(self.rows())
        self.a.call("room/turn",commands(a["battle"]))
        self.b.call("room/turn",commands(b["battle"]))
        self.assertEqual(self.a.call("state")["battle"]["round"],2)
        p=engine.create("元戎","scholar","guanyu","wind")
        del p["deputyData"]["machao"]
        saved=server.encode(p["deputyData"]["guanyu"])
        engine.ensure(p)
        self.assertEqual(server.encode(p["deputyData"]["guanyu"]),saved)
        self.assertEqual(p["deputyData"]["machao"]["level"],1)
        self.assertEqual(p["deputies"],["guanyu"])

"""Version 7 additional trial techniques. Constants below are prototype balance."""
from copy import deepcopy
from random import Random
import unittest
import engine
import duel
from test_game import order
from test_energy import wait
from test_techniques import trained


def spell(key, target="hero"):
    b=engine.begin(trained(key),"normal",key)
    b["units"][0]["spd"]=500
    return b,[order("hero","skill",target),wait("ally")]


def advance(b, moves=None):
    moves=moves or [wait(u["id"]) for u in b["units"] if u["side"]=="us" and u["hp"]]
    opposition=[wait(u["id"]) for u in b["units"] if u["side"]=="them" and u["hp"]]
    engine.step(None,b,1,moves,opposition=opposition)


class TimedSkills(unittest.TestCase):
    def test_ruin_damage_delay_mirror_and_cancellation(self):
        b,cast=spell("ruin","e2")
        advance(b,cast)
        self.assertEqual(duel.invert(b)["units"][2]["effects"][0]["mark"],"ally")
        hit=next(x for x in b["log"] if x.get("techniqueId")=="ruin")
        self.assertEqual((hit["phase"],hit["damage"]),("charge",0))
        cancelled=deepcopy(b)
        cancelled["units"][0]["hp"]=0
        advance(b)
        advance(b)
        self.assertEqual(sum(x["damage"] for x in b["log"]),0)
        advance(b)
        hits=[x for x in b["log"] if x.get("phase")=="burst"]
        self.assertEqual([(x["target"],x["round"]) for x in hits],[("e2",4),("e1",4)])
        self.assertGreater(hits[0]["damage"],hits[1]["damage"])
        self.assertEqual(b["units"][0]["mp"],36)
        self.assertIsNone(engine.effect(b["units"][0],"蓄势"))
        for _ in range(4):
            advance(cancelled)
        self.assertFalse(any(x.get("phase")=="burst" for x in cancelled["log"]))

    def test_refresh_forgoes_first_charge(self):
        b,cast=spell("ruin","e1")
        advance(b,cast)
        advance(b,cast)
        self.assertEqual(len(b["units"][0]["effects"]),1)
        for _ in range(3):
            advance(b)
        self.assertEqual([x["round"] for x in b["log"] if x.get("phase")=="burst"],[5,5])

    def test_might_damage_haste_order_and_cleanse(self):
        b,cast=spell("qi","ally")
        ally=b["units"][1]
        before=deepcopy(ally)
        advance(b,cast)
        base=engine.make_action("guanyu","attack")
        def hit(u):
            return engine.strike(u,deepcopy(b["units"][2]),base,False,100,Random(3))
        self.assertGreater(hit(ally),hit(before))
        advance(b)
        self.assertEqual(hit(ally),hit(before))
        b,cast=spell("step","ally")
        b["units"][1]["spd"]=20
        b["units"][2]["spd"]=25
        advance(b,cast)
        for _ in range(2):
            advance(b)
        for turn, first in [(1,"e1"),(2,"ally"),(3,"e1")]:
            rows=[e["actor"] for e in b["log"] if e["round"]==turn and e["actor"] in ("e1","ally")]
            self.assertEqual(rows[0],first)
        b,cast=spell("shell","ally")
        b["units"][1]["effects"].append(dict(name="封",source="control",turns=5))
        advance(b,cast)
        self.assertIsNone(engine.effect(b["units"][1],"封"))

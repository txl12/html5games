"""Real HTTP contention, inventory, isolation, restart and historical replay."""
from concurrent.futures import ThreadPoolExecutor
from copy import deepcopy
import unittest
from unittest.mock import patch

import medicine
from test_game import Browser, commands, order
import test_game


def dose(item="mp", target="ally"):
    return dict(order("hero", "medicine", target), item=item)


class MedicineHTTP(unittest.TestCase):
    setUp = test_game.HTTPTests.setUp
    start = test_game.HTTPTests.start
    stop = test_game.HTTPTests.stop
    tearDown = test_game.HTTPTests.tearDown

    def test_interrupted_response_and_retry_debits_once_on_restored_account(self):
        creds = self.a.join("kit_one", "云初")
        self.b.join("kit_two", "墨竹")
        initial = self.b.call("state")["player"]["inventory"]
        with patch("server.secrets.randbits", return_value=2046):
            fresh = self.a.call("start", {"stage": "easy"})
        b = fresh["battle"]
        plan = dict(id=b["id"], round=b["round"], orders=[dose(), order("ally")])
        # Invalid preconditions must roll back the whole round.
        self.a.call("turn", plan, 400)
        self.assertEqual(fresh, self.a.call("state"))
        state = self.a.call("turn", commands(b))
        b = state["battle"]
        ally = next(t for t in b["units"] if t["id"] == "ally")
        need = ally["maxMp"] - ally["mp"]
        self.assertGreater(need, 0)
        plan.update(round=b["round"], orders=[dose(), order("ally", "guard", "ally")])
        for invalid in [dose("mp", "e1"), dose("mp", "other"), dose("missing"),
                        dose([]), dose() | {"amount": 999}, order("hero", "medicine", "ally")]:
            self.a.call("turn", plan | {"orders": [invalid, plan["orders"][1]]}, 400)
        self.b.call("turn", plan, 409)
        self.assertEqual(state, self.a.call("state"))

        def submit(_):
            client = Browser(self.http.server_port)
            client.cookie = self.a.cookie
            import server
            return client.raw("/api/turn", server.encode(plan).encode())[0]

        with ThreadPoolExecutor(max_workers=2) as pool:
            self.assertCountEqual(pool.map(submit, range(2)), [200, 409])
        saved = self.a.call("state")
        self.assertEqual(initial, self.b.call("state")["player"]["inventory"])
        self.stop()
        self.start()
        self.assertEqual(self.a.call("login", creds), saved)
        self.a.call("turn", plan, 409)
        saved = self.a.call("state")
        remaining = initial | {"mp": initial["mp"] - 1}
        self.assertEqual(saved["player"]["inventory"], remaining)
        self.assertEqual(saved["battle"]["supplies"], {"us": remaining})
        events = [e for e in saved["battle"]["log"] if e["action"] == "medicine"]
        self.assertEqual([e["restored"] for e in events], [min(need, b["medicines"]["mp"]["amount"])])
        while saved["battle"]["status"] == "active":
            saved = self.a.call("turn", commands(saved["battle"]))
        changed = deepcopy(medicine.ITEMS)
        changed["mp"].update(name="未来测试药", amount=1)
        with patch.object(medicine, "ITEMS", changed):
            result = self.a.call("replay?id=" + b["id"])
            self.assertTrue(result["verified"])
            self.assertEqual(result["battle"], saved["battle"])
        self.assertEqual(self.a.call("start", {"stage": "easy"})["battle"]["supplies"]["us"], remaining)

    def test_empty_inventory_stays_empty(self):
        data = {}
        first = medicine.inventory(data)
        self.assertGreater(first["hp"], 0)
        data["inventory"]["hp"] = 0
        self.assertEqual(medicine.inventory(data)["hp"], 0)
        self.assertNotEqual(first, data["inventory"])

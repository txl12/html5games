"""Server-only inventory rules for the v5 trial kit. Engine passes the original target."""
import json
from pathlib import Path

CONFIG = json.loads(Path(__file__).with_name("medicine.json").read_text(encoding="utf8"))
ITEMS = CONFIG["items"]
RESOURCES = {"hp": ("maxHp", "气血"), "mp": ("maxMp", "精力")}


def catalog():
    return {k: v.copy() for k, v in ITEMS.items()}


def trial():
    return {k: v["trial"] for k, v in ITEMS.items()}


def inventory(player):
    """Migrate old characters once. Never replace a zero quantity with the initial balance."""
    if "inventory" not in player:
        player["inventory"] = {k: v["initial"] for k, v in ITEMS.items()}
    return player["inventory"].copy()


def validate(b, u, v, item):
    from engine import require
    require(type(item) is str and item in ITEMS and item in b.get("medicines", {}), "请选择背包中的药品")
    require(u["id"] in ("hero", "e1") and u["hp"] > 0, "仅在场主将可用药")
    require(v["side"] == u["side"] and v["hp"] > 0, "请选择我方在场人物")
    stock = b.get("supplies", {}).get(u["side"], {}).get(item, 0)
    require(type(stock) is int and stock > 0, "该药品已用完")
    cap, name = RESOURCES[item]
    require(v[item] < v[cap], name + "已满，请更换目标")


def apply(b, u, v, item):
    """Execute only an already validated order. No retarget after death; no waste on full."""
    from engine import require
    cap, name = RESOURCES[item]
    prefix = f'{u["name"]}为{v["name"]}使用【{b["medicines"][item]["name"]}】'
    if not u["hp"] or not v["hp"]:
        return 0, prefix + "，人物已退场，未耗药。"
    amount = min(b["medicines"][item]["amount"], v[cap] - v[item])
    if amount <= 0:
        return 0, prefix + f"，{name}已满，未耗药。"
    stock = b["supplies"][u["side"]]
    require(stock[item] > 0 and u["side"] == v["side"], "用药指令已失效")
    stock[item] -= 1
    v[item] += amount
    rest = "" if b["stage"] == "duel" else f'，余{stock[item]}份'
    return amount, prefix + f"，恢复{amount}{name}{rest}。"

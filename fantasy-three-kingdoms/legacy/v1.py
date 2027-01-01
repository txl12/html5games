"""Round combat. No HTTP, clock, filesystem writes, or global random state."""
from copy import deepcopy
import json
from pathlib import Path
from random import Random

RULES = json.loads(Path(__file__).with_name("rules.json").read_text("utf-8"))
VERSION = RULES["version"]


class Error(Exception):
    def __init__(self, message, status=400):
        self.status = status
        super().__init__(message)


def require(ok, message, status=400):
    if not ok:
        raise Error(message, status)


def fields(obj, *keys):
    require(type(obj) is dict and obj.keys() == set(keys), "请检查请求字段")


def index(group):
    return {item["id"]: item for item in RULES[group]}


JOBS, DEPUTIES, ENEMIES, FORMATIONS, STAGES, STATS = (
    index(k) for k in ("jobs", "deputies", "enemies", "formations", "stages", "stats")
)
KINDS = JOBS | DEPUTIES | ENEMIES
ACTIONS = {
    kind: {aid: {"id": aid, "mp": 0, "rage": 0, **base, **info.get(aid, {})}
           for aid, base in RULES["baseActions"].items()}
    for kind, info in KINDS.items()
}


def public_action(a):
    return {k: a[k] for k in ("id", "name", "desc", "mp", "rage", "target")}


def kit(kind):
    return [public_action(a) for a in ACTIONS[kind].values()]


def catalog():
    result = {key: RULES[key] for key in ("stats", "formations", "stages")}
    for group in ("jobs", "deputies", "enemies"):
        result[group] = [
            {k: item[k] for k in ("id", "name", "desc", "stats")} | {"actions": kit(item["id"])}
            for item in RULES[group]
        ]
    return result


CATALOG = catalog()


def stats(kind, level, formation=None, added=None):
    bonus = FORMATIONS.get(formation, {}).get("bonus", {})
    return {
        k: base + (level - 1) * RULES["growth"][k] + bonus.get(k, 0)
        + (added or {}).get(k, 0) * STATS[k]["gain"]
        for k, base in KINDS[kind]["stats"].items()
    }


def set_team(p, deputy, formation):
    require(type(deputy) is str and deputy in DEPUTIES, "请选择副将")
    require(type(formation) is str and formation in FORMATIONS, "请选择阵型")
    p.update(deputy=deputy, formation=formation)


def create(name, job, deputy, formation):
    require(type(job) is str and job in JOBS, "请选择职业")
    require(type(name) is str and 2 <= len(name) <= 10 and all(
        ('\u4e00' <= c <= '\u9fff') or (c.isascii() and c.isalnum()) for c in name
    ), "角色名限2至10个汉字、英文字母或数字")
    p = dict(name=name, job=job, level=1, xp=0, nextXp=RULES["initialXp"],
             points=0, wins=0, losses=0, added=dict.fromkeys(STATS, 0))
    set_team(p, deputy, formation)
    return p


def profile(p):
    return p | {"stats": stats(p["job"], p["level"], p["formation"], p["added"])}


def train(p, stat):
    require(type(stat) is str and stat in STATS, "属性不存在")
    require(p["points"] > 0, "暂无可分配的属性点")
    p["points"] -= 1
    p["added"][stat] += 1


def unit(uid, kind, level, formation=None, added=None, name=None):
    values = stats(kind, level, formation, added)
    return dict(id=uid, kind=kind, side="us" if formation else "them",
                name=name or KINDS[kind]["name"], level=level, **values,
                maxHp=values["hp"], maxMp=RULES["maxMp"], mp=RULES["maxMp"],
                rage=RULES["initialRage"], effects=[])


def squad(p):
    return [
        unit("hero", p["job"], p["level"], p["formation"], p["added"], p["name"]),
        unit("ally", p["deputy"], p["level"], p["formation"]),
    ]


def begin(p, stage, battle_id):
    require(type(stage) is str and stage in STAGES, "请选择战场")
    level = STAGES[stage]["level"]
    units = squad(p) + [
        unit("e1", "brute", level),
        unit("e2", "mystic", level),
    ]
    return dict(id=battle_id, stage=stage, round=1, status="active",
                units=units, log=[], reward=None)


def public_battle(b):
    return b | {"units": [u | {"actions": kit(u["kind"])} for u in b["units"]]}


def effect(u, name):
    return next((e for e in u["effects"] if e["name"] == name), None)


def validate(b, orders, side="us"):
    living = {u["id"]: u for u in b["units"] if u["hp"] > 0}
    pending = {uid for uid, u in living.items() if u["side"] == side}
    require(type(orders) is list and len(orders) == len(pending), "请为每位在场武将下令")
    for o in orders:
        fields(o, "actor", "action", "target")
        require(all(type(v) is str for v in o.values()), "指令格式有误")
        uid, tid = o["actor"], o["target"]
        require(uid in pending, "武将已行动或不可操作")
        pending.remove(uid)
        u = living[uid]
        a = ACTIONS[u["kind"]].get(o["action"])
        require(a is not None, "招式不存在")
        require(a["mp"] <= u["mp"], "精力不足，请先普攻或防御")
        require(a["rage"] <= u["rage"], "怒气未满")
        require(tid in living, "请选择在场目标")
        foe = living[tid]["side"] != u["side"]
        require({"friend": not foe, "enemy": foe, "self": uid == tid}[a["target"]],
                "此招式不能指定该目标")


def enemy_order(u, us, stage, turn, rng):
    kind = KINDS[u["kind"]]
    cycle = kind["cycle"]
    action = cycle[(turn - 1) % len(cycle)]
    if u["rage"] >= ACTIONS[u["kind"]]["ult"]["rage"]:
        action = "ult"
    elif u["mp"] < ACTIONS[u["kind"]][action]["mp"]:
        action = "attack"
    if rng.random() * 100 < STAGES[stage]["focus"]:
        target = min(us, key=lambda v: v["hp"])
    else:
        target = us[int(rng.random() * len(us))]
    return dict(actor=u["id"], action=action, target=target["id"])


def strike(u, v, a, guarded, ratio, rng):
    phys = a["type"] == "atk"
    power = a["power"] * u[a["type"]] // 100
    if a.get("bonus") and effect(v, a["bonus"]):
        power = power * 125 // 100
    if effect(u, "虚弱"):
        power = power * 65 // 100
    armor = v["def"] if phys else v["mag"]
    if phys and effect(v, "破甲"):
        armor //= 2
    base = power - armor * (55 if phys else 32) // 100
    jitter = 94 + int(13 * rng.random())
    damage = max(2, base * ratio * jitter // 10000)
    if guarded:
        damage = max(1, damage * 35 // 100)
    damage = min(v["hp"], damage)
    v["hp"] -= damage
    v["rage"] = min(100, v["rage"] + RULES["onHitRage"])
    return damage


def settle(p, b, won):
    b["status"] = "win" if won else "lose"
    p["wins" if won else "losses"] += 1
    xp = STAGES[b["stage"]]["xp"] if won else 0
    p["xp"] += xp
    levels = 0
    while p["xp"] >= p["nextXp"]:
        p["xp"] -= p["nextXp"]
        p["level"] += 1
        p["nextXp"] += RULES["xpStep"]
        levels += 1
    points = levels * RULES["pointsPerLevel"]
    p["points"] += points
    b["reward"] = dict(xp=xp, levels=levels, points=points)


def step(p, b, seed, orders, *, opposition=None):
    """In-place transition. A null order set means an explicit retreat."""
    require(b["status"] == "active", "该场战斗已经结束", 409)
    turn = b["round"]

    def log(text, actor="", target="", action="", damage=0, heal=0):
        b["log"].append(dict(round=turn, text=text, actor=actor, target=target,
                             action=action, damage=damage, heal=heal))

    if orders is None:
        log("鸣金收兵，我军撤出战场。")
        settle(p, b, False)
        return

    validate(b, orders)
    rng = Random(seed * 256 + turn)
    units = {u["id"]: u for u in b["units"]}

    def living(side):
        return [u for u in units.values() if u["side"] == side and u["hp"] > 0]

    plans = {o["actor"]: o for o in orders}
    if opposition is None:
        for foe in living("them"):
            plans[foe["id"]] = enemy_order(foe, living("us"), b["stage"], turn, rng)
    else:
        validate(b, opposition, "them")
        plans.update({o["actor"]: o for o in opposition})
    guarded = set()
    fresh = set()

    def priority(u):
        guard = plans[u["id"]]["action"] == "guard"
        return guard, u["spd"] - (9 if effect(u, "迟缓") else 0)

    # Stable tie-break follows fixed unit order, never the submitted order of commands.
    queue = [u for u in units.values() if u["hp"] > 0]
    if opposition is not None and rng.random() < 0.5:
        # In a speed tie the host must not always go first.
        queue = living("them") + living("us")
    for u in sorted(queue, key=priority, reverse=True):
        if not u["hp"] or not living("us") or not living("them"):
            continue
        uid = u["id"]
        o = plans[uid]
        action = o["action"]
        a = ACTIONS[u["kind"]][action]
        dest = units[o["target"]]
        if dest["hp"] == 0:
            dest = living(dest["side"])[0]
        tid = dest["id"]
        u["mp"] = min(u["maxMp"], u["mp"] - a["mp"] + a.get("recover", 0))
        u["rage"] = min(100, u["rage"] - a["rage"] + a.get("charge", 0))
        prefix = f'{u["name"]}施展【{a["name"]}】'
        if a["type"] == "guard":
            guarded.add(uid)
            log(f'{u["name"]}架起防御，本回合减伤65%。', uid, uid, action)
        elif a["type"] == "heal":
            heal = min(dest["maxHp"] - dest["hp"], u["mag"] * a["power"] // 100)
            dest["hp"] += heal
            clean = "，净化了负面状态" if dest["effects"] else ""
            dest["effects"].clear()
            log(f'{prefix}，{dest["name"]}恢复{heal}气血{clean}。', uid, tid, action, heal=heal)
        else:
            targets = [(dest, 100)]
            if "splash" in a:
                targets.extend((v, a["splash"]) for v in living(dest["side"]) if v != dest)
            for v, ratio in targets:
                marked = v["id"] in guarded
                damage = strike(u, v, a, marked, ratio, rng)
                suffix = "（防御）" if marked else ""
                if v["hp"] == 0:
                    suffix += "，力竭退场"
                    v["effects"].clear()
                elif a.get("effect"):
                    status = a["effect"]
                    existing = effect(v, status)
                    if existing:
                        existing["turns"] = a["turns"]
                    else:
                        v["effects"].append(dict(name=status, turns=a["turns"]))
                    fresh.add((v["id"], status))
                    suffix += f'，{status}{a["turns"]}回合'
                log(f'{prefix}，{v["name"]}受到{damage}伤害{suffix}。', uid,
                    v["id"], action, damage=damage)

    for v in units.values():
        for e in v["effects"]:
            if (v["id"], e["name"]) not in fresh:
                e["turns"] -= 1
        v["effects"] = [e for e in v["effects"] if e["turns"]]
    if opposition is not None:
        if not living("them") or not living("us"):
            b["status"] = "win" if living("us") else "lose"
        elif turn >= RULES["roundLimit"]:
            b["status"] = "draw"
        else:
            b["round"] += 1
    elif not living("them"):
        settle(p, b, True)
    elif not living("us") or turn >= RULES["roundLimit"]:
        if living("us"):
            log("久战未决，军粮耗尽，我军撤退。")
        settle(p, b, False)
    else:
        b["round"] += 1


def replay(snapshot, stage, battle_id, seed, turns):
    p = deepcopy(snapshot)
    b = begin(p, stage, battle_id)
    for orders in turns:
        step(p, b, seed, orders)
    return p, b

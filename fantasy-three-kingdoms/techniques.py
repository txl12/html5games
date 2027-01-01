"""Hero-only technique book. Generic battle orders resolve to the server's saved slot."""
from copy import deepcopy
import json
from pathlib import Path

CONFIG = json.loads(Path(__file__).with_suffix(".json").read_text("utf-8"))
ITEMS = {item["id"]: item for item in CONFIG["items"]}
GENDERS = ("male", "female")


def init(p):
    p.setdefault("gender", None)
    return p.setdefault("techniques", {"revision": 0, "slots": {}, "mastery": {}})


def choose(p, gender):
    from engine import require
    require(gender in GENDERS, "请选择男或女")
    require(p["gender"] is None, "性别已确定", 409)
    p["gender"] = gender
    p["techniques"]["revision"] += 1


def allowed(p, spec):
    return spec["job"] == p["job"] and spec["gender"] in ("any", p["gender"])


def equipped(p):
    return p["techniques"]["slots"].get(p["job"], "default")


def modify(p, op, id, revision):
    from engine import require, mastery
    book = p["techniques"]
    require(type(revision) is int and revision == book["revision"], "技能记录已更新", 409)
    require(type(id) is str and op in ("learn", "equip"), "技能指令错误")
    require(id == "default" or id in ITEMS and allowed(p, ITEMS[id]), "当前职业或性别不可选择此招式")
    learned = id == "default" or id in book["mastery"]
    if op == "learn":
        require(not learned, "已学习此招式", 409)
        book["mastery"][id] = mastery()
    else:
        require(learned, "请先学习该招式")
        require(equipped(p) != id, "已装备此招式", 409)
        book["slots"][p["job"]] = id
    book["revision"] += 1


def active(p):
    from engine import require
    key = equipped(p)
    if key == "default":
        return None
    spec = ITEMS.get(key)
    require(spec and allowed(p, spec) and key in p["techniques"]["mastery"], "请重新装备合法技能")
    return deepcopy(spec)


def training(p):
    return p["techniques"]["mastery"].get(equipped(p), p["skill"])


def metadata(spec):
    fixed = spec["gender"] != "any"
    return {key: spec[key] for key in ("id", "job", "gender", "name", "desc")} | dict(
        source=spec.get("source","B3"), sourceGender=spec["gender"] if fixed else None, access="exclusive" if fixed else "shared",
        accessSource="B3" if fixed else "project", valuesSource="pending")


CATALOG = [metadata(item) for item in ITEMS.values()]


def public(p, policy=None):
    from engine import make_action, public_action, mastery
    job = p["job"]
    book = p["techniques"]
    current = equipped(p)
    options = []
    for key, spec in [("default", None), *ITEMS.items()]:
        if spec and spec["job"] != job:
            continue
        learned = not spec or key in book["mastery"]
        trained = book["mastery"].get(key, mastery()) if spec else p["skill"]
        skill = public_action(make_action(job, "skill", trained, policy, spec))
        info = metadata(spec) if spec else dict(id="default", job=job, gender="any", source="project",
                                                sourceGender=None, access="shared", accessSource="project",
                                                valuesSource="pending")
        options.append(skill | info | dict(desc=skill["desc"], learned=learned, equipped=key == current,
                                           allowed=not spec or allowed(p, spec)))
    return dict(revision=book["revision"], equipped=current, learned=list(book["mastery"]),
                options=options)


def control(u):
    return next((e["name"] for e in u["effects"] if e.get("source") == "control"), None)


def clear_control(u):
    u["effects"] = [e for e in u["effects"] if e.get("source") != "control"]


def available(u, aid):
    status = control(u)
    return not status or aid == "guard" or status == "围" and aid == "medicine"


def utility(a, u, dest, party, fresh, log):
    """Return true for support and control spells that do not enter the damage formula."""
    style = a.get("style")
    head = f'{u["name"]}施展【{a["name"]}】'
    actor, target = u["id"], dest["id"]
    if style in ("might", "haste"):
        label = "斗志" if style=="might" else "凌波"
        dest["effects"] = [e for e in dest["effects"] if e.get("source") != style]
        dest["effects"].append(dict(source=style, name=label, turns=1, value=a["power"], aim=a.get("aim",0)))
        fresh.add((target, label))
        log(f'{head}，{dest["name"]}获得【{label}】至下轮末。', actor, target, "skill")
    elif style == "charge":
        u["effects"] = [e for e in u["effects"] if e.get("source") != "charge"]
        u["effects"].append(dict(source="charge", name="蓄势", turns=a["delay"], mark=target,
                                 power=a["power"], splash=a["splash"]))
        log(f'{head}，锁定{dest["name"]}，{a["delay"]}轮后爆发。', actor, target, "skill")
    elif style == "ward":
        for ally in party:
            ally["effects"] = [e for e in ally["effects"] if e.get("source") != "ward"]
            ally["effects"].append(dict(source="ward", name="铁壁", turns=1, guardPct=a["power"]))
            fresh.add((ally["id"], "铁壁"))
            log(f'{head}，{ally["name"]}获得铁壁，减伤{a["power"]}%至下回合末。', actor, ally["id"], "skill")
    elif style == "control":
        clear_control(dest)
        dest["effects"].append(dict(source="control", name=a["control"], turns=1))
        fresh.add((target, a["control"]))
        log(f'{head}，{dest["name"]}陷入【{a["control"]}】至下回合末。', actor, target, "skill")
    elif style == "release":
        prior = control(dest)
        clear_control(dest)
        text = f'{dest["name"]}解除【{prior}】。' if prior else "目标未受计策影响。"
        log(f'{head}，{text}', actor, target, "skill")
    else:
        return False
    return True


def poison(v, a, damage):
    layers = [e for e in v["effects"] if e.get("source") == "poison"]
    if len(layers) >= a["layers"]:
        v["effects"].remove(layers[0])
    v["effects"].append(dict(source="poison", name="毒", turns=a["ticks"], damage=max(1, damage // 2)))


def pulse(units, log, cancel_duration):
    for u in units:
        for e in list(u["effects"]):
            if e.get("source") != "poison":
                continue
            loss = min(u["hp"], e["damage"])
            u["hp"] -= loss
            e["turns"] -= 1
            if not e["turns"]:
                u["effects"].remove(e)
            end = "，力竭退场" if not u["hp"] else ""
            log(f'{u["name"]}毒发，失去{loss}气血{end}。', target=u["id"], action="poison", damage=loss)
            if not u["hp"]:
                cancel_duration(u, "death", log)
                u["effects"].clear()
                break

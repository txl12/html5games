"""Character development. All calls run in the owner's SQLite transaction."""
import json
from pathlib import Path

CATALOG = json.loads(Path(__file__).with_name("progress.json").read_text(encoding="utf-8"))
ROUTES = {"progress": ("revision", "op", "key")}
JOBS = CATALOG["jobs"]
HORSE = CATALOG["mount"]
STONES = CATALOG["stones"]
GEMS = CATALOG["gems"]
LABELS = {"hp": "气血", "atk": "武力", "mag": "智谋", "def": "防御", "spd": "速度"}


def init(p):
    """Migrate saves without granting additional resources on existing characters."""
    if "progress" not in p:
        p["progress"] = {
            "revision": 0, "coins": CATALOG["initial"], "mount": 0, "history": [],
            "stones": {k: {"level": 1, "qi": 0} for k in STONES["items"]},
            "equipped": [None] * STONES["slots"],
            "gems": dict.fromkeys(GEMS["items"], 1),
            "sockets": dict.fromkeys(GEMS["slots"]),
        }
    return p["progress"]


def bonus(p, uid):
    """Only the main character receives equipment bonuses."""
    if uid != "hero":
        return {}
    q = init(p)
    total = dict.fromkeys(LABELS, 0)

    def add(values, level):
        for key, value in values.items():
            total[key] += value * level

    add(HORSE["perLevel"], q["mount"])
    for key in q["equipped"]:
        if key:
            add(STONES["items"][key]["stats"], q["stones"][key]["level"])
    for key in q["sockets"].values():
        if key:
            add(GEMS["items"][key]["stats"], q["gems"][key])
    return total


def reward(p, won):
    """Call once when a PvE victory is settled, never in a duel."""
    if won:
        q = init(p)
        q["coins"] += CATALOG["victory"]
        q["revision"] += 1


def effects(stats, n=1):
    return "、".join(f"{LABELS[k]} +{amount*n}" for k, amount in stats.items())


def groups(p):
    """The UI offers precisely those actions that are validated by apply()."""
    q = init(p)

    def option(label, op, key, cost=0):
        return dict(label=label, op=op, key=key, cost=cost, enabled=q["coins"] >= cost)

    def row(name, detail, actions):
        return dict(name=name, detail=detail, actions=actions)

    recent = " / ".join(f'{h["level"]}级 {h["from"]} → {h["to"]}' for h in q["history"][-3:])
    transfer = row("当前 · " + JOBS[p["job"]], recent or "尚未转职", [
        option("转为" + name, "transfer", key, CATALOG["transfer"])
        for key, name in JOBS.items() if key != p["job"]
    ])
    level = q["mount"]
    horse = row(HORSE["name"] + (f" · {level}级" if level else " · 未驯服"),
                effects(HORSE["perLevel"], level) if level else "驯服后自动骑乘",
                [option("培养" if level else "驯服", "mount", "horse", HORSE["cost"])]
                if level < HORSE["max"] else [])

    stones = []
    for key, item in STONES["items"].items():
        stone = q["stones"][key]
        lvl = stone["level"]
        slots = q["equipped"]
        ops = []
        if key in slots:
            state = f"已装入槽{slots.index(key)+1}"
            ops.append(option("卸下", "remove", key))
        else:
            state = "未装备"
            for i, current in enumerate(slots):
                name = STONES["items"][current]["name"] if current else f"槽{i+1}"
                ops.append(option(("替换" if current else "装入") + name, f"slot{i+1}", key))
        qi = "已满级"
        if lvl <= len(STONES["thresholds"]):
            qi = f'元气 {stone["qi"]}/{STONES["thresholds"][lvl-1]}'
            ops.append(option(f'注元 +{STONES["charge"]}', "charge", key, STONES["cost"]))
        stones.append(row(f'{item["name"]} · {lvl}级',
                          f'{state} · {effects(item["stats"], lvl)} · {qi}', ops))

    gems = []
    for key, item in GEMS["items"].items():
        lvl = q["gems"][key]
        current = q["sockets"][item["slot"]]
        ops = []
        if key == current:
            state = "已镶嵌"
            ops.append(option("取下", "unsocket", key))
        else:
            state = "未镶嵌"
            label = "替换" + GEMS["items"][current]["name"] if current else "镶嵌"
            ops.append(option(label, "socket", key))
        if lvl < GEMS["max"]:
            ops.append(option("淬炼", "refine", key, GEMS["cost"]))
        gems.append(row(f'{GEMS["slots"][item["slot"]]} · {item["name"]} {lvl}级',
                        f'{state} · {effects(item["stats"], lvl)}', ops))
    return [
        dict(id="transfer", name="转职", desc="保留等级、加点与技能熟练度。显示最近三次转职。",
             rows=[transfer]),
        dict(id="mount", name="坐骑", desc=f'每级{effects(HORSE["perLevel"])}，最高{HORSE["max"]}级。',
             rows=[horse]),
        dict(id="stones", name="天赋石", desc="元气满时升级。两槽各装一颗，只有装备后才有加成。",
             rows=stones),
        dict(id="gems", name="宝石", desc="同一部位可镶嵌一颗。替换和取下保留宝石等级。",
             rows=gems),
    ]


def public(p):
    q = init(p)
    return dict(**q, bonus=bonus(p, "hero"), groups=groups(p))


def apply(p, route, data):
    from engine import fields, require
    require(route == "progress", "未知培养操作")
    fields(data, *ROUTES[route])
    q = init(p)
    rev, op, key = (data[k] for k in ROUTES[route])
    require(type(rev) is int and rev == q["revision"], "军籍已变化，请刷新后再试", 409)
    require(type(op) is str and type(key) is str, "培养指令格式错误")
    chosen = next((a for group in groups(p) for r in group["rows"] for a in r["actions"]
                   if a["op"] == op and a["key"] == key), None)
    require(chosen is not None, "当前无法执行此培养操作")
    require(chosen["enabled"], "军资不足，可通过演武获胜补充")
    if op == "transfer":
        q["history"].append({"from": JOBS[p["job"]], "to": JOBS[key], "level": p["level"]})
        p["job"] = key
    elif op == "mount":
        q["mount"] += 1
    elif op.startswith("slot"):
        q["equipped"][int(op[4:])-1] = key
    elif op == "remove":
        q["equipped"][q["equipped"].index(key)] = None
    elif op == "charge":
        stone = q["stones"][key]
        stone["qi"] += STONES["charge"]
        threshold = STONES["thresholds"][stone["level"]-1]
        if stone["qi"] >= threshold:
            stone["level"] += 1
            stone["qi"] -= threshold
    elif op in ("socket", "unsocket"):
        q["sockets"][GEMS["items"][key]["slot"]] = key if op == "socket" else None
    elif op == "refine":
        q["gems"][key] += 1
    else:
        raise AssertionError("progress option has no effect")
    q["coins"] -= chosen["cost"]
    q["revision"] += 1

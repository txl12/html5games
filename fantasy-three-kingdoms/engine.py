"""Round combat. No HTTP, clock, filesystem writes, or global random state."""
from copy import deepcopy
import json
from pathlib import Path
from random import Random

import progress
import distinction
import medicine
import techniques

RULES = json.loads(Path(__file__).with_name("rules.json").read_text("utf-8"))
VERSION = RULES["version"]
SUPPORTED = (1, 2, 3, 4, 5, 6, VERSION)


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
    kind: {aid: {"id": aid, **base, **info.get(aid, {})}
           for aid, base in RULES["baseActions"].items()}
    for kind, info in KINDS.items()
}


MAX_LEVEL, MAX_SKILL = RULES["maxLevel"], RULES["maxSkill"]


def mastery(level=1):
    return dict(level=level, xp=0)


# V2–4 had no saved energy policy. Keep those values independent of future tuning.
LEGACY_ENERGY = {
    "maxMp": 60,
    "attack": {"mp": 0, "restoreMp": 18},
    "guard": {"mp": 0, "restoreMp": 30},
    "skill": {"mpByLevel": [24, 24, 23, 23, 22, 22, 21, 21, 20, 20], "restoreMp": 0},
    "unique": {"mp": 0, "restoreMp": 0},
}
MP_FIELDS = ("mp", "restoreMp", "mpSource", "restoreMpSource")


def check_energy(policy):
    ceiling = policy["maxMp"]
    require(type(ceiling) is int and ceiling > 0, "精力上限配置无效")
    for key in ("attack", "guard", "skill", "unique", "medicine"):
        spec = policy[key]
        costs = spec["mpByLevel"] if key == "skill" else [spec["mp"]]
        require(type(costs) is list and len(costs) == (MAX_SKILL if key == "skill" else 1)
                and all(type(v) is int and 0 <= v <= ceiling for v in costs)
                and type(spec["restoreMp"]) is int and spec["restoreMp"] >= 0,
                "招式消耗或恢复配置无效")
        require(key == "skill" or not costs[0], "普攻、不动、用药及无双不可扣精力")
        require(key in ("attack", "skill") or not spec["restoreMp"], "此行动不可自带精力回复")
        for source in ("mpSource", "restoreMpSource"):
            require(spec[source] in ("user", "pending", "project"), "精力来源配置无效")


def energy_terms(policy, aid, level=1):
    spec = policy[aid]
    cost = spec["mpByLevel"][level - 1] if aid == "skill" else spec["mp"]
    return dict(mp=cost, restoreMp=spec["restoreMp"], mpSource=spec.get("mpSource", "legacy"),
                restoreMpSource=spec.get("restoreMpSource", "legacy"))


def make_action(kind, aid, trained=None, policy=None, spec=None):
    policy = RULES["energy"] if policy is None else policy
    a = ACTIONS[kind][aid]
    if policy is LEGACY_ENERGY and aid == "guard":
        a = a | dict(name="防御", desc="旧战局先手减伤65%，回复精力。")
    if aid != "skill":
        return a | energy_terms(policy, aid)
    if spec:
        a = dict(target="enemy", hit=96) | spec | dict(id="skill", techniqueId=spec["id"])
    trained = trained or mastery()
    level = trained["level"]
    style = a.get("style")
    power = a["power"] + (level - 1) * (1 if style == "drain" else 5)
    result = a | trained | energy_terms(policy, aid, level) | dict(
        nextXp=RULES["skillThreshold"] if level < MAX_SKILL else 0, power=power,
        hit=min(100, a["hit"] + level - 1)
    )
    if style == "might":
        result["desc"] = f'鼓舞一名友军，物攻提升{power}%，物理专技命中增加{a["aim"]}个百分点，持续至下轮末。'
    elif style == "haste":
        result["desc"] = f'为一名友军加速{power}点。下轮按新速度行动，轮末解除。'
    elif style == "ward":
        result["desc"] = f'全队获得铁壁，受到物理与法术伤害降低{power}%，至下轮末。'
    elif style == "drain":
        result["desc"] = f'削去单个敌人当前气血的{power}%与精力的{a["drain"]}%。'
    return result


check_energy(RULES["energy"])


DURATION_KEYS = ("durationKind", "durationRounds", "startAt", "tickAt", "stacking",
                 "maxStacks", "effectName", "guardPct", "onDeath", "onRevive",
                 "onTransform", "source", "sourceStatus")


def timing(rule):
    """All duration parameters are local trial values, independent of official descriptions."""
    data = {k: rule[k] for k in DURATION_KEYS}
    mode, n = data["durationKind"], data["durationRounds"]
    if mode == "timed":
        require(type(n) is int and n > 0 and data["tickAt"] == "roundEndIncludingTrigger",
                "限时无双计时配置无效")
        label = f'持续{n}回合（含本轮）'
    elif mode == "permanent" and n is None:
        label = "触发后本场常驻"
    elif mode == "instant" and n == 0:
        label = "单次生效"
    elif mode == "pending" and n is None:
        label = "时长待核，暂按单次"
    else:
        raise Error("无双持续形态配置无效")
    policies = {"refresh": "刷新", "replace": "覆盖", "keep": "不叠加",
                "stack": f'上限{data["maxStacks"]}层'}
    if mode in ("timed", "permanent"):
        require(data["stacking"] in policies and data["maxStacks"] >= 1
                and 0 < data["guardPct"] < 100 and data["effectName"], "无双层数配置无效")
        label = f'{data["effectName"]}减伤{data["guardPct"]}% · {label} · {policies[data["stacking"]]}'
    return data | dict(durationText=label)


def ability(kind, trained=None, policy=None):
    base = KINDS[kind]["unique"]
    trained = trained or mastery()
    power = base["power"] + 4 * (trained["level"] - 1)
    effect = dict(atk="武力的{}%物理追击", mag="智谋的{}%法术追击",
                  heal="智谋的{}%额外治疗")[base["type"]].format(power)
    return dict(name=base["name"], trigger=base["trigger"], chance=base["chance"],
                limit=base["limit"], desc=effect, power=power, **timing(base), **trained,
                **energy_terms(RULES["energy"] if policy is None else policy, "unique"),
                nextXp=RULES["skillThreshold"] if trained["level"] < MAX_SKILL else 0)


def public_action(a):
    return {k: a[k] for k in ("id", "name", "desc", *MP_FIELDS, "target", "level", "xp",
                             "nextXp", "hit", "power", "techniqueId") if k in a}


def kit(kind, trained=None, policy=None, *, medicine_allowed=False, spec=None):
    return [public_action(make_action(kind, aid, trained, policy, spec)) for aid in ACTIONS[kind]
            if aid != "medicine" or medicine_allowed]


def catalog():
    result = {key: RULES[key] for key in ("stats", "formations", "stages", "maxLevel", "maxSkill")}
    for group in ("jobs", "deputies", "enemies"):
        result[group] = [
            {k: item[k] for k in ("id", "name", "desc", "stats", "growth", "job", "gender", "tierNote", "tierEvidence") if k in item}
            | {"actions": kit(item["id"]), "unique": ability(item["id"]),
               "resist": JOBS[item["job"]]["resist"] if group != "enemies" else 0}
            for item in RULES[group]
        ]
    result["techniques"] = techniques.CATALOG
    return result


CATALOG = catalog()


def make_deputy(kind, level, xp, next_xp):
    return dict(name=DEPUTIES[kind]["name"], job=DEPUTIES[kind]["job"], level=level,
                xp=xp, nextXp=next_xp, points=(level - 1)*RULES["pointsPerLevel"],
                trueGeneral=False, added=dict.fromkeys(STATS, 0), skill=mastery(), unique=mastery())


def ensure(p):
    """Upgrade original hero saves without removing previously acquired stats or progress."""
    if "deputyData" not in p:
        p.update(skill=mastery(), unique=mastery(), deputyData={
            k: make_deputy(k, p["level"], p["xp"], p["nextXp"]) for k in DEPUTIES
        })
    # Existing captains keep every acquired deputy and get new templates at level one.
    for kind in DEPUTIES.keys() - p["deputyData"].keys():
        p["deputyData"][kind] = make_deputy(kind, 1, 0, RULES["initialXp"])
    for kind, d in p["deputyData"].items():
        d["gender"] = DEPUTIES[kind]["gender"]
        d.setdefault("revision", 0)
        d.setdefault("history", [])
        d.setdefault("skillBook", {})
        if d["level"] >= MAX_LEVEL:
            d["nextXp"] = 0
    if p["level"] >= MAX_LEVEL:
        p["nextXp"] = 0
    progress.init(p)
    medicine.inventory(p)
    techniques.init(p)
    p.setdefault("deputies", [p["deputy"]])
    distinction.ensure(p)
    return p


def capacity(level):
    return 1 + sum(level >= threshold for threshold in RULES["party"]["breakpoints"])


def check_party(p, picks=None):
    selected = p["deputies"] if picks is None else picks
    require(type(selected) is list and 1 <= len(selected) <= capacity(p["level"]),
            f'当前最多携带{capacity(p["level"])}名副将，至少选择一名')
    require(all(type(k) is str and k in DEPUTIES for k in selected), "副将不存在")
    require(len(set(selected)) == len(selected), "不可重复上阵同一副将")
    count = len(p["progress"]["history"])
    for key in selected:
        d = p["deputyData"][key]
        require(len(d["history"]) <= count, "副将转世次数不能高于主将转职次数")
        require(count > 0 or d["level"] <= p["level"] + RULES["party"]["maxGap"],
                "主将首次转职前，副将不能高于主将10级")


def set_team(p, deputy, formation):
    require(type(formation) is str and formation in FORMATIONS, "请选择阵型")
    selected = [deputy] if type(deputy) is str else deputy
    check_party(p, selected)
    p.update(deputy=selected[0], deputies=selected[:], formation=formation)


def create(name, job, deputy, formation, gender=None):
    require(gender is None or gender in techniques.GENDERS, "性别无效")
    require(type(job) is str and job in JOBS, "请选择职业")
    require(type(name) is str and 2 <= len(name) <= 10 and all(
        ('\u4e00' <= c <= '\u9fff') or (c.isascii() and c.isalnum()) for c in name
    ), "角色名限2至10个汉字、英文字母或数字")
    p = dict(name=name, job=job, gender=gender, level=1, xp=0, nextXp=RULES["initialXp"],
             points=0, wins=0, losses=0, added=dict.fromkeys(STATS, 0))
    require(type(deputy) is str and deputy in DEPUTIES, "请选择副将")
    p["deputy"] = deputy
    ensure(p)
    for d in p["deputyData"].values():
        d.update(distinction.roll())
    set_team(p, deputy, formation)
    return p


def member(p, ally=False):
    return p["deputyData"][p["deputy"]] if ally else p


def rebirth(p, deputy, job, revision):
    require(type(deputy) is str and deputy in p["deputyData"], "副将不存在")
    d = p["deputyData"][deputy]
    require(type(revision) is int and revision == d["revision"],
            "副将历程已变化，请刷新后再试", 409)
    require(len(d["history"]) < len(p["progress"]["history"]), "请先让主将完成下一次转职")
    require(d["level"] >= MAX_LEVEL, "副将满级后才能转世")
    require(type(job) is str and job in JOBS and job != d["job"], "请选择不同的新职业")
    d["history"].append({"from": d["job"], "to": job, "level": d["level"]})
    d["skillBook"][d["job"]] = d["skill"]
    d.update(job=job, revision=revision+1, level=1, xp=0, nextXp=RULES["initialXp"],
             points=0, added=dict.fromkeys(STATS, 0), skill=d["skillBook"].pop(job, mastery()))


def skill_source(kind, job):
    return kind if KINDS[kind]["job"] == job else job


def detail(p, kind, data, policy=None):
    ally = kind in DEPUTIES
    source = skill_source(kind, data["job"])
    growth_table = JOBS[data["job"]]["growth"]
    unique = ability(kind, data["unique"], policy)
    if source != kind:
        unique["trigger"] = "新职业专技命中"
    aptitude = data["aptitude"] if ally else 100
    growth_rate = data["growthRate"] if ally else 100
    base = {k: v*data.get("aptitudes", {}).get(k, aptitude)//100
            for k, v in KINDS[kind]["stats"].items()}
    growth = {k: round(v*growth_rate/100, 2) for k, v in growth_table.items()}
    formation = FORMATIONS[p["formation"]]["bonus"]
    bonus = progress.bonus(p, "ally" if ally else "hero")
    values = {
        k: base[k] + (data["level"] - 1)*growth_table[k]*growth_rate//100
        + data["added"][k]*STATS[k]["gain"] + formation.get(k, 0) + bonus.get(k, 0)
        for k in base
    }
    spec = None if ally else techniques.active(p)
    study = data["skill"] if ally else techniques.training(p)
    return dict(stats=values, base=base, growth=growth, aptitude=aptitude, growthRate=growth_rate,
                skill=public_action(make_action(source, "skill", study, policy, spec)),
                unique=unique, resist=JOBS[data["job"]]["resist"] + bonus.get("resist", 0))


def profile(p, *, policy=None):
    ensure(p)
    deputies = {k: d | detail(p, k, d, policy) for k, d in p["deputyData"].items()}
    return p | detail(p, p["job"], p, policy) | dict(deputyData=deputies, ally=deputies[p["deputy"]],
                                            progress=progress.public(p), maxDeputies=capacity(p["level"]),
                                            techniques=techniques.public(p, policy),
                                            transferCount=len(p["progress"]["history"]))


def train(p, stat):
    require(type(stat) is str and stat in STATS, "属性不存在")
    require(p["points"] > 0, "暂无可分配的属性点")
    p["points"] -= 1
    p["added"][stat] += 1


def max_level(p):
    check_party(p)
    for learned in p["techniques"]["mastery"].values():
        learned.update(mastery(MAX_SKILL))
    for actor in [p] + [p["deputyData"][key] for key in p["deputies"]]:
        if actor["level"] < MAX_LEVEL:
            actor["points"] += (MAX_LEVEL - actor["level"])*RULES["pointsPerLevel"]
            actor.update(level=MAX_LEVEL, xp=0, nextXp=0)
        actor.update(skill=mastery(MAX_SKILL), unique=mastery(MAX_SKILL))


def unit(uid, kind, level, data=None):
    template = KINDS[kind]
    stats = data["stats"] if data else {
        k: v + (level - 1)*template["growth"][k] for k, v in template["stats"].items()
    }
    return dict(id=uid, kind=kind, side="us" if data else "them",
                name=data["name"] if data else template["name"],
                job=data["job"] if data else template["job"], trueGeneral=bool(data and data.get("trueGeneral")),
                level=level, **stats, maxHp=stats["hp"], maxMp=RULES["energy"]["maxMp"], mp=RULES["energy"]["maxMp"],
                skill=data["skill"] if data else public_action(make_action(kind, "skill")),
                unique=data["unique"] if data else ability(kind),
                resist=data["resist"] if data else 0, effects=[])


ALLY_IDS = ("ally", "ally2", "ally3")


def squad(p, *, historical=False, version=VERSION):
    view = profile(p)
    if not historical:
        check_party(p)
    units = [unit("hero", p["job"], p["level"], view)]
    if version >= 6:
        units[0]["gender"] = p["gender"]
    if spec := techniques.active(p):
        units[0]["technique"] = spec
    for uid, kind in zip(ALLY_IDS, p["deputies"]):
        d = view["deputyData"][kind]
        units.append(unit(uid, kind, d["level"], d))
        if version >= 6:
            units[-1]["gender"] = d["gender"]
    return units


def freeze_energy(b, policy=None, *, preserve_mp=False):
    """Bind prices once. Old rounds keep the exact V2–4 serialized structure."""
    if policy is None:
        policy = RULES["energy"]
    legacy = policy is LEGACY_ENERGY
    if not legacy:
        check_energy(policy)
        b["energy"] = deepcopy(policy)
    for u in b["units"]:
        if not preserve_mp:
            u["mp"] = u["maxMp"] = policy["maxMp"]
        u["skill"].update(energy_terms(policy, "skill", u["skill"]["level"]))
        u["unique"].update(energy_terms(policy, "unique"))
        if legacy:
            for key in MP_FIELDS:
                if key != "mp":
                    u["skill"].pop(key)
                u["unique"].pop(key)
    return b


def upgrade_battle(b, *, policy=LEGACY_ENERGY):
    """Preserve live v1 HP, energy and orders already executed, changing only future moves."""
    for u in b["units"]:
        if "unique" in u:
            continue
        kind = u["kind"]
        u.pop("rage", None)
        u.update(job=KINDS[kind]["job"], trueGeneral=False, resist=0,
                 skill=public_action(make_action(kind, "skill")), unique=ability(kind))
    return freeze_energy(b, policy, preserve_mp=True)


def begin(p, stage, battle_id, *, historical=False, policy=None, medicines=None, version=VERSION, spec=None):
    require(type(stage) is str and stage in STAGES, "请选择战场")
    level = STAGES[stage]["level"]
    units = squad(p, historical=historical, version=version)
    size = len(units)
    for i in range(size):
        enemy = unit(f"e{i+1}", "brute" if i % 2 == 0 else "mystic", level)
        if i > 1:
            enemy["name"] = "黄巾先锋" if i == 2 else "黄巾方士"
        units.append(enemy)
    b = dict(id=battle_id, stage=stage, round=1, status="active",
             units=units, log=[], reward=None)
    if version >= 6:
        b["version"] = version
        if spec is not None:
            hero = units[0]
            hero["technique"] = deepcopy(spec)
            hero["skill"] = public_action(make_action(p["job"], "skill", techniques.training(p), policy, spec))
    if policy is not LEGACY_ENERGY:
        b["medicines"] = deepcopy(medicines if medicines is not None else medicine.catalog())
        b["supplies"] = {"us": medicine.inventory(p), "them": {}}
    return freeze_energy(b, policy)


def battle_snapshot(p, b):
    """Only PvE needs an initial-state record. Duel rooms persist the battle itself."""
    return deepcopy(p | dict(_energy=b["energy"], _medicines=b["medicines"],
                             _technique=b["units"][0].get("technique")))


def public_battle(b):
    view = b.copy()
    policy = view.pop("energy", LEGACY_ENERGY)
    if "supplies" in b:
        view["supplies"] = {"us": b["supplies"]["us"].copy()}
    view["units"] = []
    for u in b["units"]:
        actions = kit(skill_source(u["kind"], u["job"]), u["skill"], policy,
                      spec=u.get("technique"), medicine_allowed="supplies" in b and (u["id"] == "hero" or
                          b["stage"] == "duel" and u["id"] == "e1"))
        skill = next(a for a in actions if a["id"] == "skill")
        passive = u["unique"] | energy_terms(policy, "unique")
        copy = u | dict(actions=actions, skill=skill, unique=passive)
        copy.pop("technique", None)
        if u["kind"] in DEPUTIES:
            copy.setdefault("gender", DEPUTIES[u["kind"]]["gender"])
        if b.get("version", 0) >= 6:
            copy["allowedActions"] = [a["id"] for a in actions
                                      if u["hp"] and techniques.available(u, a["id"])]
        view["units"].append(copy)
    return view


def effect(u, name):
    return next((e for e in u["effects"] if e["name"] == name), None)


def validate(b, orders, side="us"):
    living = {u["id"]: u for u in b["units"] if u["hp"] > 0}
    pending = {uid for uid, u in living.items() if u["side"] == side}
    require(type(orders) is list and len(orders) == len(pending), "请为每位在场武将下令")
    for o in orders:
        using_item = type(o) is dict and o.get("action") == "medicine"
        fields(o, "actor", "action", "target", *(["item"] if using_item else []))
        require(all(type(v) is str for v in o.values()), "指令格式有误")
        uid, tid = o["actor"], o["target"]
        require(uid in pending, "武将已行动或不可操作")
        pending.remove(uid)
        u = living[uid]
        a = ACTIONS[u["kind"]].get(o["action"])
        require(a is not None, "招式不存在")
        require(techniques.available(u, o["action"]), "受控期间不能选择此行动")
        if using_item:
            require("supplies" in b and (uid == "hero" if side == "us" else uid == "e1"),
                    "仅当前战局的主将可用药")
            require(tid in living and living[tid]["side"] == side, "请选择己方存活武将")
            medicine.validate(b, u, living[tid], o["item"])
            continue
        a = make_action(skill_source(u["kind"], u["job"]), a["id"], u["skill"],
                        b.get("energy", LEGACY_ENERGY), u.get("technique"))
        require(a["mp"] <= u["mp"], "精力不足，请重新选择行动")
        require(tid in living, "请选择在场目标")
        foe = living[tid]["side"] != u["side"]
        require({"friend": not foe, "enemy": foe, "self": uid == tid}[a["target"]],
                "此招式不能指定该目标")


def enemy_order(u, us, stage, turn, rng, policy):
    kind = KINDS[u["kind"]]
    cycle = kind["cycle"]
    action = cycle[(turn - 1) % len(cycle)]
    if u["mp"] < energy_terms(policy, action, u["skill"]["level"])["mp"]:
        action = "attack"
    if rng.random() * 100 < STAGES[stage]["focus"]:
        target = min(us, key=lambda v: v["hp"])
    else:
        target = us[int(rng.random() * len(us))]
    return dict(actor=u["id"], action=action, target=target["id"])


def activate_duration(u, log):
    """Only a successful passive may install a self-only modifier."""
    skill = u["unique"]
    if skill.get("durationKind") not in ("timed", "permanent") or not u["hp"]:
        return
    status = next((e for e in u["effects"] if e.get("source") == "unique"), None)
    policy = skill["stacking"]
    stacks, change = 1, "获得"
    if status:
        if policy == "keep":
            return
        if policy == "stack":
            stacks = min(skill["maxStacks"], status["stacks"] + 1)
            change = "叠加" if stacks > status["stacks"] else "刷新"
        else:
            change = "刷新" if policy == "refresh" else "覆盖"
        u["effects"].remove(status)
    status = dict(name=skill["effectName"], turns=skill["durationRounds"], source="unique",
                  stacks=stacks, guardPct=skill["guardPct"] * stacks)
    u["effects"].append(status)
    span = "本场常驻" if status["turns"] is None else f'{status["turns"]}回合含本轮'
    log(f'{u["name"]}{change}【{status["name"]}】{stacks}层，减伤{status["guardPct"]}%，{span}。',
        actor=u["id"], action="uniqueStatus")


def cancel_duration(u, reason, log):
    """Called on defeat. Future revive and transform events use the same cleanup path."""
    transitions = {"death": ("onDeath", "退场"), "revive": ("onRevive", "复活"),
                   "transform": ("onTransform", "变身")}
    key, label = transitions[reason]
    if u["unique"].get(key) not in ("clear", "reset"):
        return
    for e in list(u["effects"]):
        if e.get("source") == "unique":
            u["effects"].remove(e)
            log(f'{u["name"]}{label}，【{e["name"]}】解除。', actor=u["id"], action="uniqueStatus")


def tick_effects(u, fresh, log):
    """Ordinary statuses skip the installation round. Timed passives count it."""
    keep = []
    for e in u["effects"]:
        if e.get("source") in ("poison","charge"):
            keep.append(e)
            continue
        special = e.get("source") == "unique"
        if e["turns"] is not None and (special or (u["id"], e["name"]) not in fresh):
            e["turns"] -= 1
        if e["turns"] != 0:
            keep.append(e)
        elif special:
            log(f'{u["name"]}的【{e["name"]}】到期。', actor=u["id"], action="uniqueStatus")
    u["effects"] = keep


def strike(u, v, a, guarded, ratio, rng):
    phys = a["type"] == "atk"
    power = a["power"] * u[a["type"]] // 100
    if phys and (might := effect(u, "斗志")):
        power = power * (100 + might["value"]) // 100
    if a.get("bonus") and effect(v, a["bonus"]):
        power = power * 125 // 100
    if effect(u, "虚弱"):
        power = power * 65 // 100
    armor = v["def"] if phys else v["mag"]
    if a.get("style") == "sacrifice":
        armor = 0
    if phys and effect(v, "破甲"):
        armor //= 2
    base = power - armor * (55 if phys else 32) // 100
    jitter = 94 + int(13 * rng.random())
    damage = max(2, base * ratio * jitter // 10000)
    if a.get("style") == "drain":
        damage = max(1, v["hp"] * a["power"] // 100)
    if not phys:
        damage = max(1, damage * (100 - min(80, v.get("resist", 0))) // 100)
    protection = sum(e.get("guardPct", 0) for e in v["effects"] if e.get("source") in ("unique", "ward"))
    if protection:
        damage = max(1, damage * (100 - min(80, protection)) // 100)
    if guarded:
        damage = max(1, damage * 35 // 100)
    damage = min(v["hp"], damage)
    v["hp"] -= damage
    if techniques.control(v) == "围":
        techniques.clear_control(v)
    return damage


def gain_experience(data, xp):
    before = data["level"]
    if before >= MAX_LEVEL:
        return 0
    data["xp"] += xp
    while data["level"] < MAX_LEVEL and data["xp"] >= data["nextXp"]:
        data["xp"] -= data["nextXp"]
        data["level"] += 1
        data["nextXp"] += RULES["xpStep"]
    if data["level"] == MAX_LEVEL:
        data.update(xp=0, nextXp=0)
    levels = data["level"] - before
    data["points"] += levels * RULES["pointsPerLevel"]
    return levels


def gain_skill(data, xp):
    if data["level"] >= MAX_SKILL:
        return
    data["xp"] += xp
    while data["level"] < MAX_SKILL and data["xp"] >= RULES["skillThreshold"]:
        data["level"] += 1
        data["xp"] -= RULES["skillThreshold"]
    if data["level"] == MAX_SKILL:
        data["xp"] = 0


def settle(p, b, won, retreat=False):
    b["status"] = "win" if won else "lose"
    p["wins" if won else "losses"] += 1
    xp = STAGES[b["stage"]]["xp"] if won else 0 if retreat else 20
    training = 0 if retreat else 5 if won else 3
    deputy = member(p, True)
    hero_xp = xp if p["level"] < MAX_LEVEL else 0
    ally_xp = xp if deputy["level"] < MAX_LEVEL else 0
    levels = gain_experience(p, hero_xp)
    ally_levels = gain_experience(deputy, ally_xp)
    gains = {}
    for key, actor in (("", p), ("ally", deputy)):
        for slot in ("skill", "unique"):
            record = techniques.training(p) if actor is p and slot == "skill" else actor[slot]
            points = training if record["level"] < MAX_SKILL else 0
            gains[(key + slot.capitalize() if key else slot) + "Xp"] = points
            gain_skill(record, points)
    for uid, key in zip(ALLY_IDS[1:], p["deputies"][1:]):
        ally = p["deputyData"][key]
        amount = xp if ally["level"] < MAX_LEVEL else 0
        gains[uid+"Xp"] = amount
        gains[uid+"Levels"] = gain_experience(ally, amount)
        for slot in ("skill", "unique"):
            gain_skill(ally[slot], training)
    if not retreat:
        progress.reward(p, won)
    b["reward"] = dict(xp=hero_xp, levels=levels, points=levels * RULES["pointsPerLevel"],
                       allyXp=ally_xp, allyLevels=ally_levels, **gains)


def defaults(b, strategy, side="us"):
    """Only a legal free basic attack or wait. Never spend a consumable or skill."""
    target = next(u["id"] for u in b["units"] if u["hp"] and u["side"] != side)
    orders = []
    for u in b["units"]:
        if u["side"] != side or not u["hp"]:
            continue
        attack = strategy == "attack" and techniques.available(u, "attack")
        orders.append(dict(actor=u["id"], action="attack" if attack else "guard",
                           target=target if attack else u["id"]))
    validate(b, orders, side)
    return orders


def step(p, b, seed, orders, *, opposition=None, automatic=False):
    """In-place transition. A null order set means an explicit retreat."""
    require(b["status"] == "active", "该场战斗已经结束", 409)
    turn = b["round"]
    policy = b.get("energy", LEGACY_ENERGY)

    def log(text, actor="", target="", action="", damage=0, heal=0):
        event = dict(round=turn, text=text, actor=actor, target=target,
                     action=action, damage=damage, heal=heal)
        if b.get("version", 0) >= 6:
            if actor:
                event["actorMp"] = units[actor]["mp"]
                event["actorHp"] = units[actor]["hp"]
            if target:
                event.update(targetHp=units[target]["hp"], targetMp=units[target]["mp"])
        if b.get("version", 0) >= 7 and action == "skill":
            event.update(techniqueId=units[actor]["skill"].get("techniqueId"), miss=False)
        b["log"].append(event)

    if automatic:
        label = "双方" if opposition is not None and len(automatic) == 2 else "未下令方"
        log(f"下令超时，服务器已为{label}自动出招。", action="timeout")
    if orders is None:
        log("鸣金收兵，我军撤出战场。")
        settle(p, b, False, retreat=True)
        return

    validate(b, orders)
    rng = Random(seed * 256 + turn)
    units = {u["id"]: u for u in b["units"]}

    def living(side):
        return [u for u in units.values() if u["side"] == side and u["hp"] > 0]

    plans = {o["actor"]: o for o in orders}
    if opposition is None:
        for foe in living("them"):
            plans[foe["id"]] = enemy_order(foe, living("us"), b["stage"], turn, rng, policy)
    else:
        validate(b, opposition, "them")
        plans.update({o["actor"]: o for o in opposition})
    techniques.pulse(units.values(), log, cancel_duration)
    guarded = set()
    fresh = set()
    triggered = {}

    def passive(u, v, action, hit_type):
        uid = u["id"]
        skill = u["unique"]
        rule = KINDS[u["kind"]]["unique"]
        converted = u["job"] != KINDS[u["kind"]]["job"]
        trigger = "skill" if converted else rule["event"]
        if triggered.get(uid, 0) >= skill["limit"]:
            return
        applies = {"skill": action == "skill", "heal": hit_type == "heal",
                   "spell": hit_type == "mag"}.get(trigger, bool(effect(v, trigger)))
        if not applies or not v["hp"] or rng.random()*100 >= skill["chance"]:
            return
        triggered[uid] = triggered.get(uid, 0) + 1
        prefix = f'【无双】{u["name"]}·{skill["name"]}'
        if rule["type"] == "heal":
            if converted:
                v = min(living(u["side"]), key=lambda x: x["hp"] - x["maxHp"])
            heal = min(v["maxHp"] - v["hp"], max(1, u["mag"]*skill["power"]//100))
            if heal:
                v["hp"] += heal
                log(f'{prefix}，{v["name"]}额外恢复{heal}气血。', uid, v["id"], "unique", heal=heal)
        else:
            hit = dict(type=rule["type"], power=skill["power"])
            damage = strike(u, v, hit, v["id"] in guarded, 100, rng)
            suffix = ""
            if v["hp"] == 0:
                suffix = "，力竭退场"
            log(f'{prefix}，追击{v["name"]}造成{damage}伤害{suffix}。', uid, v["id"],
                "unique", damage=damage)
            if not v["hp"]:
                cancel_duration(v, "death", log)
                v["effects"].clear()
        activate_duration(u, log)

    # Countdown is on the caster, so KO also cancels the pending spell.
    for u in units.values():
        charge = effect(u, "蓄势")
        if not charge or not u["hp"]:
            continue
        charge["turns"] -= 1
        if charge["turns"]:
            continue
        u["effects"].remove(charge)
        side = "them" if u["side"] == "us" else "us"
        foes = living(side)
        if not foes or not living(u["side"]):
            continue
        main = units[charge["mark"]]
        if not main["hp"]:
            main = foes[0]
        for v in [main] + [v for v in foes if v is not main]:
            ratio = 100 if v is main else charge["splash"]
            damage = strike(u, v, dict(type="mag",power=charge["power"]), False, ratio, rng)
            log(f'{u["name"]}的【毁天灭地】爆发，{v["name"]}损失{damage}气血。', u["id"], v["id"], "skill", damage)
            b["log"][-1]["phase"]="burst"
            if not v["hp"]:
                cancel_duration(v, "death", log)
                v["effects"].clear()

    def priority(u):
        guard = policy is LEGACY_ENERGY and plans[u["id"]]["action"] == "guard"
        return guard, u["spd"] + (effect(u,"凌波") or {}).get("value",0) - (9 if effect(u, "迟缓") else 0)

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
        control = techniques.control(u)
        if control == "乱":
            victims = [v for v in units.values() if v["hp"] and v is not u]
            o = dict(target=rng.choice(victims)["id"])
            action = "attack"
            log(f'{u["name"]}心神错乱，被迫普攻。', uid, uid, "control")
        elif control == "封" or control == "围" and action != "medicine":
            log(f'{u["name"]}受【{control}】影响，本轮不动。', uid, uid, "guard")
            continue
        a = make_action(skill_source(u["kind"], u["job"]), action, u["skill"], policy, u.get("technique"))
        dest = units[o["target"]]
        if action == "medicine":
            amount, text = medicine.apply(b, u, dest, o["item"])
            if opposition is None and amount:
                p["inventory"] = b["supplies"]["us"].copy()
            log(text, uid, dest["id"], action, heal=amount if o["item"] == "hp" else 0)
            b["log"][-1].update(item=o["item"], restored=amount)
            continue
        if action == "guard" and policy is not LEGACY_ENERGY:
            log(f'{u["name"]}本轮不动。', uid, uid, action)
            continue
        if dest["hp"] == 0:
            dest = living(dest["side"])[0]
        tid = dest["id"]
        if u["mp"] < a["mp"]:
            log(f'{u["name"]}精力受损，无法施展【{a["name"]}】。', uid, uid, "guard")
            continue
        u["mp"] = min(u["maxMp"], u["mp"] - a["mp"] + a["restoreMp"])
        if action == "skill" and a["type"] == "atk" and (boost := effect(u,"斗志")):
            a["hit"] = min(100, a["hit"] + boost["aim"])
        prefix = f'{u["name"]}施展【{a["name"]}】'
        if action == "skill" and a["type"] != "heal" and rng.random()*100 >= a["hit"]:
            log(f'{prefix}，{dest["name"]}闪避。', uid, tid, action)
            if b.get("version", 0) >= 7:
                b["log"][-1]["miss"] = True
            continue
        if techniques.utility(a, u, dest, living(u["side"]), fresh, log):
            if a.get("style") == "charge":
                b["log"][-1]["phase"] = "charge"
            continue
        if a.get("style") == "sacrifice":
            loss = min(u["hp"] - 1, max(1, u["hp"] * (a["risk"] + a["level"] - 1) // 100))
            u["hp"] -= loss
            prefix += f'，自损{loss}气血'
        if a["type"] == "guard":
            guarded.add(uid)
            log(f'{u["name"]}架起防御，本回合减伤65%。', uid, uid, action)
        elif a["type"] == "heal":
            heal = min(dest["maxHp"] - dest["hp"], u["mag"] * a["power"] // 100)
            dest["hp"] += heal
            buffs = [e for e in dest["effects"] if e.get("source") in ("unique", "control", "ward", "charge", "might", "haste")]
            clean = "，净化了负面状态" if len(buffs) < len(dest["effects"]) else ""
            dest["effects"] = buffs
            log(f'{prefix}，{dest["name"]}恢复{heal}气血{clean}。', uid, tid, action, heal=heal)
            passive(u, dest, action, a["type"])
        else:
            targets = [(dest, 100)]
            if "splash" in a:
                targets.extend((v, a["splash"]) for v in living(dest["side"]) if v != dest)
            for v, ratio in targets:
                marked = v["id"] in guarded
                damage = strike(u, v, a, marked, ratio, rng)
                suffix = "（防御）" if marked else ""
                if a.get("style") == "drain":
                    loss = min(v["mp"], max(1, v["mp"] * a["drain"] // 100))
                    v["mp"] -= loss
                    suffix += f'，失去{loss}精力'
                if v["hp"] and a.get("style") == "poison":
                    techniques.poison(v, a, damage)
                    suffix += "，中毒"
                if v["hp"] == 0:
                    suffix += "，力竭退场"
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
                if not v["hp"]:
                    cancel_duration(v, "death", log)
                    v["effects"].clear()
                passive(u, v, action, a["type"])

    for v in units.values():
        tick_effects(v, fresh, log)
    if opposition is not None:
        if not living("them") and not living("us"):
            b["status"] = "draw"
        elif not living("them") or not living("us"):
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


def replay(snapshot, stage, battle_id, seed, turns, *, version=VERSION):
    p = ensure(deepcopy(snapshot))
    policy = p.pop("_energy", None) if version >= 5 else LEGACY_ENERGY
    medicines = p.pop("_medicines", None)
    spec = p.pop("_technique", None)
    legacy = p.pop("_legacy", None)
    if legacy is not None:
        from legacy import v1
        _, b = v1.replay(legacy["initial"], stage, battle_id, seed, legacy["turns"])
        upgrade_battle(b, policy=policy)
    else:
        b = begin(p, stage, battle_id, historical=True, policy=policy, medicines=medicines,
                  version=version, spec=spec)
    # V2 and V3 fights already froze their kits without timed modifiers.
    # Preserve the old snapshots and log for exact replay verification.
    if version in (2, 3):
        for u in b["units"]:
            for key in (*DURATION_KEYS, "durationText"):
                u["unique"].pop(key, None)
    for orders in turns:
        auto = isinstance(orders, dict) and "auto" in orders
        step(p, b, seed, orders["auto"] if auto else orders, automatic=auto)
    return p, b

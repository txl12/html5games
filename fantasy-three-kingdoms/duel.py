"""Private two-player rooms. A single canonical battle, two independent views."""
from copy import deepcopy
import json
import re
import secrets
import time

import engine
import round_clock
import distinction
import medicine
from engine import require

SCHEMA = """
CREATE TABLE IF NOT EXISTS duel_rooms(
    id TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE, body TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS duel_seats(
    owner INTEGER PRIMARY KEY REFERENCES accounts,
    room TEXT NOT NULL REFERENCES duel_rooms ON DELETE CASCADE,
    seat INTEGER NOT NULL CHECK(seat IN (0,1)),
    UNIQUE(room,seat)
);
"""
ROUTES = {
    "room/create": (),
    "room/join": ("code",),
    "room/turn": ("id", "round", "orders"),
    "room/leave": ("id", "round"),
    "room/claim": ("id", "round")
}
WAIT_SECONDS = 600
MOVE_SECONDS = 120
SWAP = {uid: f"e{i}" for i, uid in enumerate(("hero", *engine.ALLY_IDS), 1)}
SWAP.update({enemy: us for us, enemy in SWAP.items()})
SWAP[""] = ""


def now():
    return int(time.time())


def encode(data):
    return json.dumps(data, ensure_ascii=False, separators=(",", ":"))


def current(conn, owner):
    row = conn.execute(
        """SELECT r.id,r.code,r.body,s.seat FROM duel_seats s
           JOIN duel_rooms r ON s.room=r.id WHERE s.owner=?""", (owner,)
    ).fetchone()
    if not row:
        return None
    state = json.loads(row["body"])
    if state["version"] in (2, 3):
        state["version"] = 4
    if state["version"] == 1:
        state["version"] = 4
        if state["battle"]:
            engine.upgrade_battle(state["battle"])
        if any(o["action"] == "ult" for orders in state["orders"] for o in (orders or [])):
            state.update(orders=[None, None], deadline=None)
    return dict(id=row["id"], code=row["code"], seat=row["seat"], body=state)


def invert(battle):
    """Flip public IDs, result and sides. Never mutate the room's canonical battle."""
    b = deepcopy(battle)
    if "them" in b.get("supplies", {}):
        supply = b["supplies"]
        supply["us"], supply["them"] = supply["them"], supply["us"]
    b["units"].sort(key=lambda u: u["side"] == "us")
    for u in b["units"]:
        for effect in u["effects"]:
            if "mark" in effect:
                effect["mark"] = SWAP[effect["mark"]]
        u["id"] = SWAP[u["id"]]
        u["side"] = "us" if u["side"] == "them" else "them"
    for e in b["log"]:
        for key in ("actor", "target"):
            e[key] = SWAP[e[key]]
    b["status"] = {"win": "lose", "lose": "win"}.get(b["status"], b["status"])
    return b


def view(room):
    seat, state = room["seat"], room["body"]
    battle = state["battle"]
    if battle and seat:
        battle = invert(battle)
    deadline = state["deadline"]
    # Whitelist only public fields. Pending orders and the seed must never leave the server.
    info = dict(
        id=room["id"], code=room["code"], host=seat == 0, status=state["status"],
        rival=next(u["name"] for u in battle["units"] if u["id"] == "e1") if battle else "",
        submitted=state["orders"][seat] is not None,
        otherSubmitted=state["orders"][1-seat] is not None,
        remaining=max(0, deadline-now()) if deadline is not None else None,
        reason=state["reason"]
    )
    return battle, info


def create(conn, owner):
    rid = secrets.token_hex(16)
    state = dict(version=engine.VERSION, status="waiting", seed=secrets.randbits(52),
                 battle=None, orders=[None, None], reason="", deadline=now()+WAIT_SECONDS)
    for _ in range(20):
        code = f"{secrets.randbelow(1000000):06d}"
        if not conn.execute("SELECT 1 FROM duel_rooms WHERE code=?", (code,)).fetchone():
            conn.execute("INSERT INTO duel_rooms VALUES (?,?,?)", (rid, code, encode(state)))
            conn.execute("INSERT INTO duel_seats VALUES (?,?,0)", (owner, rid))
            return
    raise engine.Error("暂时没有可用房号", 503)


def join(conn, owner, player, code):
    require(type(code) is str and re.fullmatch("[0-9]{6}", code), "请输入六位房号")
    row = conn.execute(
        """SELECT r.id,r.body,a.id AS owner,a.player FROM duel_rooms r
           JOIN duel_seats s ON s.room=r.id AND s.seat=0
           JOIN accounts a ON a.id=s.owner WHERE r.code=?""", (code,)
    ).fetchone()
    require(row is not None, "房间不存在或已关闭", 404)
    state = json.loads(row["body"])
    require(state["status"] == "waiting" and now() < state["deadline"], "房间已满或已过期", 409)
    if state["version"] in (1, 2, 3, 4, 5, 6):
        state["version"] = engine.VERSION
    require(state["version"] == engine.VERSION, "战斗规则已更新，请重建房间", 409)
    host = engine.ensure(json.loads(row["player"]))
    distinction.refresh(conn, row["owner"], host)
    units = engine.squad(host)
    for u in engine.squad(player):
        units.append(u | {"id": SWAP[u["id"]], "side": "them"})
    battle = dict(id=row["id"], version=engine.VERSION, stage="duel", round=1, units=units, log=[], reward=None,
                  status="active")
    engine.freeze_energy(battle)
    battle["medicines"] = deepcopy(medicine.catalog())
    battle["supplies"] = {"us": medicine.trial(), "them": medicine.trial()}
    state.update(status="active", battle=battle, deadline=None, initial=deepcopy(battle), history=[])
    round_clock.reset(conn, "pvp", battle)
    conn.execute("INSERT INTO duel_seats VALUES (?,?,1)", (owner, row["id"]))
    save(conn, row["id"], state)


def save(conn, rid, state):
    conn.execute("UPDATE duel_rooms SET body=? WHERE id=?", (encode(state), rid))


def remove(conn, owner, rid):
    conn.execute("DELETE FROM duel_seats WHERE room=? AND owner=?", (rid, owner))
    conn.execute("""DELETE FROM duel_rooms WHERE id=? AND NOT EXISTS
                    (SELECT 1 FROM duel_seats WHERE room=?)""", (rid, rid))


def finish(state, reason, winner=None):
    b = state["battle"]
    if winner is not None:
        b["status"] = "win" if winner == 0 else "lose"
    b["reward"] = dict(xp=0, levels=0, points=0)
    b["log"].append(dict(round=b["round"], actor="", target="", action="",
                         text=reason, damage=0, heal=0))
    state.update(status="finished", deadline=None, reason=reason, orders=[None, None])


def submit(state, seat, orders, clock):
    require(state["version"] in (4, 5, 6, engine.VERSION), "战斗规则已更新，请结束本场约战", 409)
    require(state["orders"][seat] is None, "本回合已经下令", 409)
    b = state["battle"]
    engine.validate(invert(b) if seat else b, orders)
    if seat:
        orders = [o | {"actor": SWAP[o["actor"]], "target": SWAP[o["target"]]} for o in orders]
    state["orders"][seat] = orders
    if state["orders"][1-seat] is None:
        if state["version"] < 7:
            state["deadline"] = clock + MOVE_SECONDS
        return
    resolve(state, *state["orders"])


def resolve(state, host, guest, automatic=()):
    b = state["battle"]
    if state["version"] >= 7:
        state["history"].append(dict(host=host, guest=guest, automatic=list(automatic)))
    engine.step(None, b, state["seed"], host, opposition=guest, automatic=automatic)
    state.update(orders=[None, None], deadline=None)
    if b["status"] != "active":
        finish(state, "鏖战至回合上限，双方握手言和。" if b["status"] == "draw"
               else "一方武将全部退场，约战结束。")


def replay(state):
    """Server-only. Never reveal pending orders or seed."""
    b = deepcopy(state["initial"])
    for item in state["history"]:
        engine.step(None, b, state["seed"], item["host"], opposition=item["guest"],
                    automatic=item["automatic"])
    return b


def expire(conn, row):
    record = conn.execute("SELECT body FROM duel_rooms WHERE id=?", (row["bid"],)).fetchone()
    if not record:
        return 0
    state = json.loads(record[0])
    b = state["battle"]
    if (state["version"] < 7 or state["status"] != "active" or b["round"] != row["turn"]):
        return 0
    missing = []
    for seat, side in enumerate(("us", "them")):
        if state["orders"][seat] is None:
            missing.append(seat)
            state["orders"][seat] = engine.defaults(b, row["strategy"], side)
    resolve(state, *state["orders"], automatic=missing)
    save(conn, row["bid"], state)
    round_clock.reset(conn, "pvp", b)
    return 1


def change(conn, route, data, owner, player, room):
    """Called only within the same BEGIN IMMEDIATE transaction as the account lookup."""
    if route in ("room/create", "room/join"):
        require(room is None, "请先离开当前房间", 409)
        if route == "room/create":
            create(conn, owner)
        else:
            join(conn, owner, player, data["code"])
        return
    require(room and room["id"] == data["id"], "房间已变更，请刷新", 409)
    rid, state, seat = room["id"], room["body"], room["seat"]
    b = state["battle"]
    require(type(data["round"]) is int and data["round"] == (b["round"] if b else 0),
            "回合已变更，请刷新", 409)
    if state["status"] != "active":
        require(route == "room/leave", "该房间当前无法下令", 409)
        remove(conn, owner, rid)
        return
    before = b["round"]
    if state["version"] >= 7:
        round_clock.require_open(conn, "pvp", b)
    clock = now()
    expired = state["deadline"] is not None and clock >= state["deadline"]
    if route == "room/leave":
        finish(state, "一方主动认输，约战结束。", 1-seat)
    elif expired:
        require(route == "room/claim", "已超时，请结算本轮", 409)
        missing = 0 if state["orders"][0] is None else 1
        side = "us" if missing == 0 else "them"
        ids = [SWAP[u["id"]] if missing else u["id"] for u in b["units"]
               if u["side"] == side and u["hp"]]
        defaults = [dict(actor=uid, target=uid, action="guard") for uid in ids]
        b["log"].append(dict(round=b["round"], actor="", target="", action="",
                             text=("下令超时，未提交一方的存活武将本轮不动。" if "energy" in b
                                   else "下令超时，未提交一方的存活武将自动防御。"), damage=0, heal=0))
        submit(state, missing, defaults, clock)
    elif route == "room/turn":
        submit(state, seat, data["orders"], clock)
    else:
        raise engine.Error("尚未到达结算时间", 409)
    save(conn, rid, state)
    if b["round"] != before or b["status"] != "active":
        round_clock.reset(conn, "pvp", b)

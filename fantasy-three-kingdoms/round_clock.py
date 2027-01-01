"""Durable deadlines. All mutations happen in the same transaction as the battle."""
from contextlib import closing
import logging
import sqlite3
import threading
import time

import engine

SCHEMA = """
CREATE TABLE IF NOT EXISTS round_clocks(
    mode TEXT NOT NULL, bid TEXT NOT NULL, turn INTEGER NOT NULL,
    due REAL NOT NULL, strategy TEXT NOT NULL,
    PRIMARY KEY(mode,bid)
);
CREATE INDEX IF NOT EXISTS round_due ON round_clocks(due);
"""
SECONDS = engine.RULES["roundClock"]["seconds"]


def now():
    return time.time()


def reset(conn, mode, battle):
    key = (mode, battle["id"])
    if battle.get("version", 0) < 7 or battle["status"] != "active":
        conn.execute("DELETE FROM round_clocks WHERE mode=? AND bid=?", key)
        return
    conn.execute("INSERT OR REPLACE INTO round_clocks VALUES(?,?,?,?,?)",
                 (*key, battle["round"], now()+SECONDS, engine.RULES["roundClock"]["fallback"]))


def read(conn, mode, b):
    return conn.execute("SELECT * FROM round_clocks WHERE mode=? AND bid=? AND turn=?",
                        (mode, b["id"], b["round"])).fetchone()


def require_open(conn, mode, b):
    if b.get("version", 0) >= 7:
        clock = read(conn, mode, b)
        engine.require(clock and now() < clock["due"], "本轮已截止，服务器正在自动出招", 409)


def expose(conn, result):
    b = result.get("battle")
    if b and b.get("version", 0) >= 7 and b["status"] == "active":
        clock = read(conn, "pvp" if result["room"] else "pve", b)
        if clock:
            result["timer"] = dict(deadline=round(clock["due"]*1000), seconds=SECONDS,
                                   fallback=clock["strategy"])


def sweep(db, *, limit=8):
    # Indexed read, no writer lock when idle. Recheck token after BEGIN IMMEDIATE.
    import server
    import duel
    advanced = 0
    with closing(server.open_db(db)) as conn:
        rows = conn.execute("SELECT * FROM round_clocks WHERE due<=? ORDER BY due LIMIT ?",
                            (now(),limit)).fetchall()
        for row in rows:
            with conn:
                conn.execute("BEGIN IMMEDIATE")
                got = conn.execute("DELETE FROM round_clocks WHERE mode=? AND bid=? AND turn=? AND due=? AND due<=?",
                                   (row["mode"], row["bid"], row["turn"], row["due"], now()))
                if not got.rowcount:
                    continue
                resolve = server.expire_solo if row["mode"] == "pve" else duel.expire
                advanced += resolve(conn, row)
    return advanced


class Worker:
    def __init__(self, db):
        self.stop = threading.Event()
        self.thread = threading.Thread(target=self.run, args=(db,), name="round-clock", daemon=True)

    def run(self, db):
        while not self.stop.is_set():
            try:
                count = sweep(db)
            except (sqlite3.Error, engine.Error, ValueError, KeyError, TypeError):
                logging.exception("Round clock transaction failed")
                count = 0
            # Resume one overdue turn per match. Never simulate hours of offline play at once.
            self.stop.wait(.1 if count >= 8 else .5)

    def __enter__(self):
        self.thread.start()
        return self

    def __exit__(self, *_):
        self.stop.set()
        self.thread.join(timeout=6)

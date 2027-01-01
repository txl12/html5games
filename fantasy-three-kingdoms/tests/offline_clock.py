"""Real wall-clock, no traffic after setup. Run python3 -B tests/offline_clock.py (~63s)."""
from contextlib import closing
from http.client import HTTPConnection
import json
import os
from pathlib import Path
import secrets
import socket
import sqlite3
import subprocess
import sys
from tempfile import TemporaryDirectory
import time

ROOT = Path(__file__).resolve().parents[1]
PREFIX = "/fantasy-three-kingdoms/"
HOST = "127.0.0.1"
PROOF = ROOT / "proof" / "offline34.json"


def now_ms():
    return time.time_ns() // 1_000_000


def check(ok, message):
    if not ok:
        raise AssertionError(message)


def setup(port, proc):
    origin = f"http://{HOST}:{port}"
    cookies = {}

    def call(seat, path, data=None):
        headers = {"Connection": "close", "Content-Type": "application/json", "Origin": origin}
        if seat in cookies:
            headers["Cookie"] = cookies[seat]
        with closing(HTTPConnection(HOST, port, timeout=5)) as conn:
            conn.request("GET" if data is None else "POST", PREFIX + path,
                         None if data is None else json.dumps(data), headers)
            with conn.getresponse() as resp:
                check(resp.status == 200, f"{path} returned {resp.status}")
                if resp.getheader("Set-Cookie"):
                    cookies[seat] = resp.getheader("Set-Cookie").split(";", 1)[0]
                return json.loads(resp.read())

    for _ in range(120):
        check(proc.poll() is None, "gateway exited during startup")
        try:
            health = call(None, "healthz")
            break
        except ConnectionRefusedError:
            time.sleep(.05)
    else:
        raise TimeoutError("gateway not ready")
    check(health["status"] == "ok", "health check failed")
    for seat, name in enumerate(("青松", "素云", "岩竹")):
        call(seat, "api/register", dict(account="clock_" + secrets.token_hex(6),
                                        password=secrets.token_urlsafe(16)))
        call(seat, "api/create", dict(name=name, job="vanguard", gender="male",
                                      deputy="zhaoyun", formation="wind"))
    check(len(set(cookies.values())) == 3, "expected three independent sessions")
    waiting = call(0, "api/room/create", {})
    timers = {}
    for mode, seat, path, body in (
            ("pvp", 1, "api/room/join", {"code": waiting["room"]["code"]}),
            ("pve", 2, "api/start", {"stage": "easy"})):
        sent = now_ms()
        initial = call(seat, path, body)
        received = now_ms()
        timer = initial["timer"]
        due = timer["deadline"]
        check(timer["seconds"] == 60 and type(due) is int and
              sent + 59999 <= due <= received + 60001, f"{mode} invalid absolute deadline")
        timers[mode] = dict(seconds=timer["seconds"], deadline=due,
                            requestMs=sent, responseMs=received)
    for seat, mode in enumerate(("pvp", "pvp", "pve")):
        state = call(seat, "api/state")
        check(state["catalog"]["testTools"] is False, "test tools unexpectedly enabled")
        check(state["battle"]["round"] == 1 and state["battle"]["status"] == "active"
              and bool(state["room"]) == (mode == "pvp"), f"{mode} invalid initial state")
        check(state["timer"]["seconds"] == 60 and
              state["timer"]["deadline"] == timers[mode]["deadline"], "inconsistent timer")
    # Every response and connection has been closed. No client escapes this function.
    return dict(rules=health["rules"], timers=timers, disconnectMs=now_ms())


def sample(db, timers):
    with closing(sqlite3.connect(db.as_uri() + "?mode=ro", uri=True)) as con:
        con.execute("PRAGMA query_only=ON")
        con.execute("BEGIN")
        check(con.execute("SELECT count(*) FROM accounts").fetchone()[0] == 3, "wrong account count")
        at = now_ms()
        ((solo,),) = con.execute("SELECT state FROM battles")
        ((room,),) = con.execute("SELECT body FROM duel_rooms")
        clocks = con.execute("SELECT mode, bid, turn, due FROM round_clocks").fetchall()
    battles = {"pve": json.loads(solo), "pvp": json.loads(room)["battle"]}
    check(len(clocks) == 2, "expected two clocks")
    result = dict(observedMs=at)
    for mode, battle in battles.items():
        ((turn, due),) = [(t, d) for m, bid, t, d in clocks if m == mode and bid == battle["id"]]
        events = [e["round"] for e in battle["log"] if e.get("action") == "timeout"]
        result[mode] = dict(elapsedMs=at - timers[mode]["deadline"] + 60000,
                            status=battle["status"], round=battle["round"], clockTurn=turn,
                            deadline=round(due * 1000), timeoutCount=len(events), timeoutRounds=events)
    return result


def observe(db, proc, port):
    report = setup(port, proc)
    report.update(prefix=PREFIX, gateway="Uvicorn on 127.0.0.1", testTools=False, sessions=3,
                  observation="SQLite mode=ro, query_only, one transaction per sample",
                  httpRequestsAfterDisconnect=0, samples=[], passed=False)
    print("Three sessions disconnected. Beginning read-only observations.", flush=True)
    deadlines = [t["deadline"] for t in report["timers"].values()]
    for target in (min(deadlines) - 2000, max(deadlines) + 1500):
        time.sleep(max(0, target - now_ms()) / 1000)
        check(proc.poll() is None, "gateway exited early")
        snap = sample(db, report["timers"])
        report["samples"].append(snap)
        print(json.dumps(snap), flush=True)
    passed = True
    for mode, timer in report["timers"].items():
        before, after = (s[mode] for s in report["samples"])
        passed &= (abs(before["elapsedMs"] - 58000) < 1000 and
                   abs(after["elapsedMs"] - 61500) < 1000 and
                   before["status"] == after["status"] == "active" and
                   before["clockTurn"] == before["round"] == 1 and
                   before["timeoutRounds"] == [] and before["deadline"] == timer["deadline"] and
                   after["clockTurn"] == after["round"] == 2 and
                   after["timeoutRounds"] == [1] and after["deadline"] >= timer["deadline"] + 59999)
    report["passed"] = passed
    return report


def main():
    with TemporaryDirectory(prefix="offline34-") as tmp:
        db = Path(tmp).resolve() / "test.sqlite3"
        with closing(socket.socket()) as sock:
            sock.bind((HOST, 0))
            port = sock.getsockname()[1]
        env = dict(os.environ, TK_ORIGIN=f"http://{HOST}:{port}", TK_DATABASE=str(db),
                   TK_PORT=str(port), TK_TEST_TOOLS="0", PYTHONDONTWRITEBYTECODE="1")
        proc = subprocess.Popen([sys.executable, "-B", "gateway.py"], cwd=ROOT, env=env)
        try:
            report = observe(db, proc, port)
        finally:
            if proc.poll() is None:
                proc.terminate()
                try:
                    proc.wait(timeout=8)
                except subprocess.TimeoutExpired:
                    proc.kill()
                    proc.wait()
    PROOF.parent.mkdir(exist_ok=True)
    PROOF.write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    check(report["passed"], "offline clock failed, see proof/offline34.json")


if __name__ == "__main__":
    main()

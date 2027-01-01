"""Cross-process recovery drill against an isolated SQLite save.

python tests/test_recovery.py
python tests/test_recovery.py --browser --keep-backup

The optional browser check uses Playwright + Chromium, never a user's browser.
"""
from contextlib import contextmanager
import hashlib
import http.client
import json
import os
from pathlib import Path
import secrets
import shutil
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.path.insert(1, str(Path(__file__).resolve().parent))
import backup_save
import distinction
import server
from test_game import Browser
from test_progress import commands


SEED = 184208
AFTER_COMMIT = 23


def run_fault_server(db):
    """Only this subprocess injects a game seed and a fault. No production flags."""
    original = server.Handler.send_json

    def drop_victory(request, data, status=200, cookie=None):
        if request.path == "/api/turn" and (data.get("battle") or {}).get("status") == "win":
            # Handler.handle_path has already exited the SQLite transaction.
            # Terminate this isolated server before even the HTTP status is sent.
            os._exit(AFTER_COMMIT)
        return original(request, data, status, cookie)

    server.Handler.send_json = drop_victory
    server.secrets.randbits = lambda bits: SEED
    # Keep the fixture stable across runs without changing random live characters.
    distinction.roll = lambda: dict(aptitude=94, growthRate=90,
                                    aptitudes=dict.fromkeys(distinction.ATTRS, 94))
    with server.GameServer(0, db) as service:
        print(f"http://127.0.0.1:{service.server_port}/", flush=True)
        service.serve_forever()


@contextmanager
def instance(db, fault=False):
    cmd = ([sys.executable, __file__, "--fault-server", str(db)] if fault else
           [sys.executable, str(ROOT / "server.py"), "--db", str(db), "--port", "0"])
    with subprocess.Popen(cmd, stdout=subprocess.PIPE, text=True) as process:
        try:
            addr = process.stdout.readline().strip()
            if not addr.startswith("http://127.0.0.1:"):
                raise RuntimeError("local test server did not start")
            yield process, int(addr.rstrip("/").rsplit(":", 1)[1])
        finally:
            if process.poll() is None:
                process.terminate()
                try:
                    process.wait(timeout=5)
                except subprocess.TimeoutExpired:
                    process.kill()
                    process.wait(timeout=5)


def clean_browser(port, credentials, expected):
    from playwright.sync_api import sync_playwright
    with sync_playwright() as pw:
        executable = os.environ.get("CHROMIUM_PATH")
        local = ROOT / ".cache" / "browser" / "chromium"
        if not executable and local.is_file():
            executable = str(local)
        browser = pw.chromium.launch(executable_path=executable)
        try:
            ctx = browser.new_context()
            page = ctx.new_page()
            url = f"http://127.0.0.1:{port}/api/state"
            anonymous = page.goto(url).json()
            if anonymous["account"] or ctx.cookies() or page.evaluate("localStorage.length"):
                raise AssertionError("browser already had local state")
            restored = page.evaluate("""async creds => {
                const r = await fetch('/api/login', {method:'POST',
                    headers:{'Content-Type':'application/json'}, body:JSON.stringify(creds)})
                if (!r.ok) throw new Error('Login failed')
                return await r.json()
            }""", credentials)
            if restored != expected or page.reload().json() != expected:
                raise AssertionError("fresh browser did not recover identical server state")
        finally:
            browser.close()


class RecoveryTest(unittest.TestCase):
    browser = False
    keep = False

    def test_after_commit_without_ack(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            db = root / "original.sqlite3"
            folder = (ROOT / "data" / "recovery") if self.keep else (root / "snapshots")
            with instance(db, fault=True) as (fault_server, port):
                client = Browser(port)
                creds = dict(account="fixture_" + secrets.token_hex(4),
                             password=secrets.token_urlsafe(24))
                client.call("register", creds)
                client.call("create", dict(name="试锋", job="vanguard",
                                           deputy="zhaoyun", formation="wind"))
                state = client.call("start", dict(stage="easy"))
                for _ in range(30):
                    last = commands(state["battle"])
                    try:
                        state = client.call("turn", last)
                    except (http.client.RemoteDisconnected, ConnectionResetError):
                        break
                    self.assertEqual(state["battle"]["status"], "active")
                else:
                    self.fail("the victory response should have been lost")
                self.assertEqual(fault_server.wait(timeout=5), AFTER_COMMIT)

            with instance(db) as (_, port):
                # The first authenticated POST after restart repeats the lost request.
                client.port = port
                client.call("turn", last, 409)
                won = client.call("state")
                battle, player = won["battle"], won["player"]
                self.assertEqual((battle["id"], battle["round"]), (last["id"], last["round"]))
                self.assertEqual(battle["status"], "win")
                self.assertEqual({k: battle["reward"][k] for k in ("xp", "levels", "points")},
                                 dict(xp=100, levels=1, points=3))
                self.assertEqual([player[k] for k in ("wins", "losses", "level", "xp", "points")],
                                 [1, 0, 2, 0, 3])
                replay_route = "replay?id=" + battle["id"]
                recorded = client.call(replay_route)
                self.assertEqual(recorded["seed"], SEED)
                self.assertEqual(len(recorded["turns"]), last["round"])
                self.assertEqual(recorded["turns"][-1], last["orders"])
                self.assertTrue(recorded["verified"])
                self.assertEqual((recorded["player"], recorded["battle"]), (player, battle))
                if self.browser:
                    clean_browser(port, creds, won)
                snapshot, checksum = backup_save.backup(db, folder)
                self.assertEqual(hashlib.sha256(snapshot.read_bytes()).hexdigest(), checksum)

            restored = root / "restored.sqlite3"
            shutil.copyfile(snapshot, restored)
            with instance(restored) as (_, port):
                client.port = port
                self.assertIsNone(client.call("state")["account"])
                client.call("turn", last, 401)
                fresh = Browser(port)
                self.assertEqual(fresh.call("login", creds), won)
                fresh.call("turn", last, 409)
                self.assertEqual(fresh.call("state"), won)
                self.assertEqual(fresh.call(replay_route), recorded)
                if self.browser:
                    clean_browser(port, creds, won)
                self.assertEqual(fresh.call("train", {"stat": "atk"})["player"]["points"], 2)
            self.assertEqual(hashlib.sha256(snapshot.read_bytes()).hexdigest(), checksum)
            if self.keep:
                print(json.dumps(dict(seed=SEED, round=battle["round"], reward=battle["reward"],
                                      wins=player["wins"], playerLevel=player["level"],
                                      playerXP=player["xp"], points=player["points"],
                                      lostResponse=True, retryHTTP=409, oldSessionHTTP=401,
                                      replayVerified=True, freshChromiumLogins=2 if self.browser else 0,
                                      snapshotSHA256=checksum), indent=2))


if __name__ == "__main__":
    if sys.argv[1:2] == ["--fault-server"]:
        run_fault_server(Path(sys.argv[2]))
    else:
        for flag, attr in (("--browser", "browser"), ("--keep-backup", "keep")):
            if flag in sys.argv:
                setattr(RecoveryTest, attr, True)
                sys.argv.remove(flag)
        unittest.main()

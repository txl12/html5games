"""烽火将星 · local-only HTTP and SQLite service. Run python server.py."""
import argparse
from contextlib import closing
import hashlib
import hmac
from http.cookies import CookieError, SimpleCookie
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import mimetypes
from pathlib import Path
import re
import secrets
import sqlite3
import time
from urllib.parse import parse_qs, unquote, urlsplit

import duel
import round_clock
import distinction
import progress
import medicine
import techniques
import engine
from engine import Error, fields, require

ROOT = Path(__file__).resolve().parent
WEB = (ROOT / "web").resolve()
DEFAULT_DB = ROOT / "data" / "game.sqlite3"
COOKIE = "fj_session"
LIFETIME = 7 * 86400
ROUTES = {
    **duel.ROUTES,
    **progress.ROUTES,
    "gender": ("gender",),
    "technique": ("revision", "op", "id"),
    "maxLevel": (),
    "quality": ("trueGeneral",),
    "allyTrain": ("stat",),
    "allyRebirth": ("deputy", "job", "revision"),
    "login": ("account", "password"),
    "register": ("account", "password"),
    "logout": (),
    "create": ("name", "job", "deputy", "formation"),
    "setup": ("deputy", "formation"),
    "train": ("stat",),
    "start": ("stage",),
    "turn": ("id", "round", "orders"),
    "retreat": ("id", "round"),
}
SCHEMA = """
CREATE TABLE IF NOT EXISTS accounts(
    id INTEGER PRIMARY KEY, account TEXT NOT NULL UNIQUE,
    salt BLOB NOT NULL, password_hash BLOB NOT NULL,
    player TEXT, current_battle TEXT
);
CREATE TABLE IF NOT EXISTS sessions(
    digest BLOB PRIMARY KEY, owner INTEGER NOT NULL REFERENCES accounts,
    expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS session_expiry ON sessions(expires);
CREATE TABLE IF NOT EXISTS battles(
    id TEXT PRIMARY KEY, owner INTEGER NOT NULL REFERENCES accounts,
    version INTEGER NOT NULL, seed INTEGER NOT NULL, snapshot TEXT NOT NULL,
    turns TEXT NOT NULL, state TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS owner_battles ON battles(owner);
"""


def encode(obj):
    return json.dumps(obj, ensure_ascii=False, separators=(",", ":"), allow_nan=False)


def open_db(db):
    conn = sqlite3.connect(db, timeout=5)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys=ON")
    return conn


def initialize(db):
    db.parent.mkdir(parents=True, exist_ok=True)
    with closing(open_db(db)) as conn:
        conn.execute("PRAGMA journal_mode=WAL")
        conn.executescript(SCHEMA + duel.SCHEMA + round_clock.SCHEMA)


def digest_session(token):
    return hashlib.sha256(token.encode("ascii")).digest()


def authenticate(conn, register, data, digest):
    account, password = data["account"], data["password"]
    require(type(account) is str and re.fullmatch(r"[A-Za-z0-9_]{3,24}", account),
            "账号限3至24个英文字母、数字或下划线")
    require(type(password) is str and 6 <= len(password) <= 72 and password.strip(),
            "口令须为6至72个字符且不能全为空格")
    normalized = account.lower()
    row = conn.execute("SELECT * FROM accounts WHERE account=?", (normalized,)).fetchone()
    salt = secrets.token_bytes(16) if register or row is None else row["salt"]
    key = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, 600_000)
    if register:
        require(row is None, "该账号已注册", 409)
        owner = conn.execute(
            "INSERT INTO accounts(account,salt,password_hash) VALUES(?,?,?)",
            (normalized, salt, key)
        ).lastrowid
    else:
        require(row is not None and hmac.compare_digest(row["password_hash"], key),
                "账号或口令不正确", 401)
        owner = row["id"]
    now = int(time.time())
    token = secrets.token_urlsafe(32)
    conn.execute("DELETE FROM sessions WHERE expires<=? OR digest=?", (now, digest))
    conn.execute("INSERT INTO sessions VALUES(?,?,?)",
                 (digest_session(token), owner, now + LIFETIME))
    return token


def current(conn, digest):
    return conn.execute(
        """SELECT a.id,a.account,a.player,a.current_battle FROM sessions s
           JOIN accounts a ON a.id=s.owner WHERE s.digest=? AND s.expires>?""",
        (digest, int(time.time()))
    ).fetchone()


def get_fight(conn, owner, bid):
    row = conn.execute("SELECT * FROM battles WHERE id=? AND owner=?", (bid, owner)).fetchone()
    require(row is not None, "未找到该场战斗", 404)
    return row


def replay(conn, user, bid):
    require(user is not None, "请重新登录", 401)
    row = get_fight(conn, user["id"], bid)
    battle = json.loads(row["state"])
    require(battle["status"] != "active", "战斗结束后才能查看回放", 409)
    require(row["version"] in engine.SUPPORTED, "回放需要对应版本的战斗规则", 409)
    initial, turns = json.loads(row["snapshot"]), json.loads(row["turns"])
    if row["version"] == 1:
        from legacy import v1
        player, result = v1.replay(initial, battle["stage"], bid, row["seed"], turns)
        verified = result == battle
        engine.upgrade_battle(result)
    else:
        player, result = engine.replay(initial, battle["stage"], bid, row["seed"], turns, version=row["version"])
        verified = result == battle
    return dict(version=row["version"], seed=row["seed"], initial=initial, turns=turns,
                battle=engine.public_battle(result), player=engine.profile(player, policy=result.get("energy")),
                verified=verified)


def respond(user=None, player=None, battle=None, room=None):
    return dict(account=user["account"] if user else None, room=room,
                player=engine.profile(player) if player else None,
                battle=engine.public_battle(battle) if battle else None,
                catalog=engine.CATALOG | dict(progress=progress.CATALOG, medicines=medicine.catalog()))


def resolve_solo(conn, fight, p, b, orders, *, automatic=False):
    engine.step(p, b, fight["seed"], orders, automatic=automatic)
    turns = [] if fight["version"] == 1 else json.loads(fight["turns"])
    turns.append({"auto": orders} if automatic else orders)
    conn.execute("UPDATE battles SET turns=?,state=? WHERE id=? AND owner=?",
                 (encode(turns), encode(b), fight["id"], fight["owner"]))
    round_clock.reset(conn, "pve", b)


def expire_solo(conn, row):
    fight = conn.execute("""SELECT b.*,a.player FROM battles b JOIN accounts a
                          ON a.id=b.owner AND a.current_battle=b.id WHERE b.id=?""",
                         (row["bid"],)).fetchone()
    if not fight or fight["version"] < 7:
        return 0
    b = json.loads(fight["state"])
    if b["status"] != "active" or b["round"] != row["turn"]:
        return 0
    p = engine.ensure(json.loads(fight["player"]))
    resolve_solo(conn, fight, p, b, engine.defaults(b, row["strategy"]), automatic=True)
    distinction.refresh(conn, fight["owner"], p)
    conn.execute("UPDATE accounts SET player=? WHERE id=?", (encode(p), fight["owner"]))
    return 1


def dispatch(conn, route, data, token, *, test_tools=True):
    result, cookie = _dispatch(conn, route, data, token, test_tools)
    if "catalog" in result:
        result["catalog"]["testTools"] = test_tools
        round_clock.expose(conn, result)
    return result, cookie


def _dispatch(conn, route, data, token, test_tools):
    """Caller holds a transaction through validation, transition and persistence."""
    digest = digest_session(token)
    new_cookie = None
    if route == "create" and type(data) is dict and "gender" in data:
        fields(data, *ROUTES["create"], "gender")
        require(data["gender"] in techniques.GENDERS, "性别无效")
    elif route == "setup" and type(data) is dict and "deputies" in data:
        fields(data, "deputies", "formation")
        require(type(data["deputies"]) is list, "请按顺序选择副将")
        data = dict(deputy=data["deputies"], formation=data["formation"])
    elif route == "allyTrain" and type(data) is dict and "deputy" in data:
        fields(data, "deputy", "stat")
    elif route in ROUTES:
        fields(data, *ROUTES[route])
    if route == "logout":
        conn.execute("DELETE FROM sessions WHERE digest=?", (digest,))
        return respond(), ""
    if route in ("login", "register"):
        new_cookie = authenticate(conn, route == "register", data, digest)
        digest = digest_session(new_cookie)
        route = "state"
    user = current(conn, digest)
    if not user:
        require(route == "state", "请先登录", 401)
        return respond(), None
    if route == "replay":
        return replay(conn, user, data["id"]), None
    owner, bid = user["id"], user["current_battle"]
    p = engine.ensure(json.loads(user["player"])) if user["player"] else None
    if p:
        distinction.refresh(conn, owner, p)
    fight = get_fight(conn, owner, bid) if bid else None
    b = json.loads(fight["state"]) if fight else None
    if b and fight["version"] == 1:
        engine.upgrade_battle(b)
    active = b is not None and b["status"] == "active"
    room = duel.current(conn, owner)
    if route in duel.ROUTES:
        require(p is not None, "请先创建角色", 409)
        require(not active, "请先结束当前单人战斗", 409)
        if route in ("room/create", "room/join"):
            engine.check_party(p)
        duel.change(conn, route, data, owner, p, room)
        room = duel.current(conn, owner)
        route = "state"
    if route == "state":
        if room:
            battle, info = duel.view(room)
            return respond(user, p, battle, info), new_cookie
        return respond(user, p, b), new_cookie
    require(room is None, "请先离开约战房间", 409)
    if route == "create":
        require(not p, "每个账号只能创建一名主将", 409)
        p = engine.create(**data)
    else:
        require(p is not None, "请先创建角色", 409)
        if route in ("turn", "retreat"):
            require(active and data["id"] == bid and type(data["round"]) is int
                    and data["round"] == b["round"], "战况已变化，请刷新后下令", 409)
            require(fight["version"] in engine.SUPPORTED, "请使用本场的规则版本", 409)
            if fight["version"] == 1:
                # The first migration preserves the v1 prefix and uses a v4 suffix.
                legacy = dict(initial=json.loads(fight["snapshot"]), turns=json.loads(fight["turns"]))
                conn.execute("UPDATE battles SET version=?, snapshot=? WHERE id=? AND owner=?",
                             (4, encode(p | {"_legacy": legacy}), bid, owner))
            orders = data.get("orders")
            require(route == "retreat" or type(orders) is list, "请为每位在场武将下令")
            round_clock.require_open(conn, "pve", b)
            resolve_solo(conn, fight, p, b, orders)
        else:
            require(not active, "请先结束当前战斗", 409)
            if route == "gender":
                techniques.choose(p, **data)
            elif route == "technique":
                techniques.modify(p, **data)
            elif route == "setup":
                engine.set_team(p, **data)
            elif route == "train":
                engine.train(p, data["stat"])
            elif route == "allyTrain":
                deputy = data.get("deputy", p["deputy"])
                require(type(deputy) is str and deputy in p["deputyData"], "副将不存在")
                engine.train(p["deputyData"][deputy], data["stat"])
            elif route == "quality":
                raise Error("真副将由同名副将的数据库排名决定", 409)
            elif route == "allyRebirth":
                engine.rebirth(p, **data)
            elif route == "maxLevel":
                require(test_tools, "测试满级功能已关闭", 403)
                engine.max_level(p)
            elif route in progress.ROUTES:
                progress.apply(p, route, data)
                if data["op"] == "transfer":
                    p["techniques"]["revision"] += 1
            elif route == "start":
                bid = secrets.token_hex(16)
                b = engine.begin(p, data["stage"], bid)
                round_clock.reset(conn, "pve", b)
                conn.execute(
                    "INSERT INTO battles(id,owner,version,seed,snapshot,turns,state) "
                    "VALUES(?,?,?,?,?,'[]',?)",
                    (bid, owner, engine.VERSION, secrets.randbits(52),
                     encode(engine.battle_snapshot(p, b)), encode(b))
                )
            else:
                raise Error("未知指令", 404)
    distinction.refresh(conn, owner, p)
    conn.execute("UPDATE accounts SET player=?,current_battle=? WHERE id=?",
                 (encode(p), bid, owner))
    return respond(user, p, b), None


def unique_object(pairs):
    obj = dict(pairs)
    require(len(obj) == len(pairs), "请求字段重复")
    return obj


class Handler(BaseHTTPRequestHandler):
    server_version = "Fenghuo/1"
    sys_version = ""

    def log_message(self, fmt, *args):
        # Do not log requests, credentials, cookie values or private replay IDs.
        pass

    def send_body(self, body, content_type, status=200, cookie=None):
        self.send_response(status)
        self.send_header("X-Server-Time", str(round(time.time()*1000)))
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Content-Type", content_type)
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Cache-Control", "no-store" if content_type.startswith("application/json")
                         else "no-cache")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Content-Security-Policy",
                         "default-src 'self'; img-src 'self' data: blob:; "
                         "style-src 'self' 'unsafe-inline'; connect-src 'self'; "
                         "frame-ancestors 'none'; base-uri 'none'; object-src 'none'")
        if cookie is not None:
            age = LIFETIME if cookie else 0
            self.send_header("Set-Cookie",
                             f"{COOKIE}={cookie}; Max-Age={age}; HttpOnly; Path=/; SameSite=Strict")
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def send_json(self, data, status=200, cookie=None):
        self.send_body(encode(data).encode("utf-8"), "application/json; charset=utf-8",
                       status, cookie)

    def session(self):
        jar = SimpleCookie()
        try:
            jar.load(self.headers.get("Cookie", ""))
        except CookieError:
            return ""
        token = jar[COOKIE].value if COOKIE in jar else ""
        return token if re.fullmatch(r"[\w-]{43}", token, re.ASCII) else ""

    def read_payload(self):
        require(self.headers.get_content_type() == "application/json",
                "请提交 JSON 数据", 415)
        size = self.headers.get("Content-Length", "")
        require(not self.headers.get("Transfer-Encoding") and re.fullmatch(r"[0-9]{1,8}", size),
                "请求长度无效", 411)
        require(0 < int(size) <= 8192, "请求长度错误", 413)
        raw = self.rfile.read(int(size))
        return json.loads(raw.decode("utf-8"), object_pairs_hook=unique_object)

    def static(self, path):
        rel = unquote(path[1:] or "index.html")
        require(rel and not any(x in rel for x in ("\\", ":", "\x00"))
                and not any(x.startswith(".") for x in rel.split("/")), "文件不存在", 404)
        target = (WEB / rel).resolve()
        require(target.is_relative_to(WEB) and target.is_file(), "文件不存在", 404)
        content_type = {
            ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css",
            ".html": "text/html", ".webp": "image/webp", ".svg": "image/svg+xml",
            ".woff2": "font/woff2"
        }.get(target.suffix.lower()) or mimetypes.guess_type(target.name)[0]
        content_type = content_type or "application/octet-stream"
        if content_type.startswith("text/"):
            content_type += "; charset=utf-8"
        self.send_body(target.read_bytes(), content_type)

    def handle_path(self):
        host = self.headers.get("Host", "").lower()
        port = self.server.server_port
        allowed = {f"127.0.0.1:{port}", f"localhost:{port}"}
        if port == 80:
            allowed.update(("localhost", "127.0.0.1"))
        require(host in allowed, "仅限本机访问", 403)
        origin = self.headers.get("Origin")
        require(origin is None or origin.lower() == f"http://{host}", "仅限同源操作", 403)
        url = urlsplit(self.path)
        require(not url.scheme and not url.netloc and url.path.startswith("/"), "请求地址错误")
        write = self.command == "POST"
        if not url.path.startswith("/api/"):
            require(not write, "文件无法写入", 405)
            return self.static(url.path)
        route = url.path[5:]
        require(route in ROUTES or route in ("state", "replay"), "接口不存在", 404)
        require(write == (route in ROUTES), "请求方法不符", 405)
        if route == "replay":
            qs = parse_qs(url.query, strict_parsing=True)
            require(qs.keys() == {"id"} and len(qs["id"]) == 1, "请提供一场战斗的编号")
            data = {"id": qs["id"][0]}
        else:
            require(not url.query, "请求参数错误")
            data = self.read_payload() if write else {}
        with closing(open_db(self.server.db_path)) as conn, conn:
            conn.execute("BEGIN IMMEDIATE" if write else "BEGIN")
            result, cookie = dispatch(conn, route, data, self.session(), test_tools=self.server.test_tools)
        self.send_json(result, cookie=cookie)

    def serve(self):
        try:
            self.handle_path()
        except Error as exc:
            self.send_json({"error": str(exc)}, exc.status)
        except (ValueError, UnicodeError, RecursionError):
            self.send_json({"error": "数据格式错误"}, 400)
        except sqlite3.OperationalError:
            self.send_json({"error": "暂时无法读取或写入存档，请稍后重试"}, 503)
        except (BrokenPipeError, ConnectionResetError, TimeoutError):
            pass
        except OSError:
            self.send_json({"error": "文件无法读取"}, 404)

    do_GET = do_POST = do_HEAD = serve


class GameServer(ThreadingHTTPServer):
    def __init__(self, port, db=DEFAULT_DB, *, test_tools=True):
        self.test_tools = test_tools
        self.db_path = Path(db).resolve()
        if self.db_path.is_relative_to(WEB):
            raise ValueError("Save files must be outside web/")
        initialize(self.db_path)
        super().__init__(("127.0.0.1", port), Handler)

    def serve_forever(self, poll_interval=0.5):
        with round_clock.Worker(self.db_path):
            super().serve_forever(poll_interval)

    def get_request(self):
        client, addr = super().get_request()
        client.settimeout(10)
        return client, addr


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description="烽火将星 · 本机游戏服务")
    cli.add_argument("--port", type=int, default=8765)
    cli.add_argument("--db", type=Path, default=DEFAULT_DB)
    cli.add_argument("--no-test-tools", action="store_true", help="关闭测试满级功能")
    args = cli.parse_args()
    with GameServer(args.port, args.db, test_tools=not args.no_test_tools) as server:
        print(f"http://127.0.0.1:{server.server_port}/", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass

"""Dedicated loopback ASGI service behind the /fantasy-three-kingdoms/ HTTPS route."""
import asyncio
from contextlib import closing
from http.cookies import SimpleCookie, CookieError
import json
import os
from pathlib import Path
import re
import sqlite3
from urllib.parse import parse_qs, urlsplit
import server
import round_clock
import time

ROOT = "/fantasy-three-kingdoms/"
COOKIE = "tk_rpg_v1"
TYPES = {".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8",
         ".js": "text/javascript; charset=utf-8", ".webp": "image/webp", ".svg": "image/svg+xml"}
HEADERS = [(b"x-content-type-options", b"nosniff"), (b"cache-control", b"no-store"),
           (b"referrer-policy", b"no-referrer"),
           (b"content-security-policy", b"default-src 'self'; img-src 'self' data:; "
            b"style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; "
            b"object-src 'none'; form-action 'self'")]


def response(value, code=200, extra=()):
    return code, b"application/json; charset=utf-8", server.encode(value).encode(), extra


class Game:
    def __init__(self, origin, db, tools=False):
        url = urlsplit(origin)
        local = url.hostname in ("127.0.0.1", "localhost")
        if (not url.hostname or url.username or url.password or url.path or url.query or url.fragment
                or (url.scheme != "https" and not (local and url.scheme == "http"))):
            raise ValueError("Specify TK_ORIGIN as an HTTPS origin without a trailing slash")
        self.host, self.origin = url.netloc.lower(), origin
        self.db, self.tools = Path(db).resolve(), tools
        if self.db.is_relative_to(server.WEB):
            raise ValueError("Keep database outside web/")
        self.secure = url.scheme == "https"
        self.files = {p.relative_to(server.WEB).as_posix():p for p in server.WEB.rglob("*")
                      if p.suffix in TYPES and p.is_file() and p.resolve().is_relative_to(server.WEB)}
        server.initialize(self.db)

    def query(self, method, path, query, headers, raw):
        check = server.require
        check(headers.get("host","").lower() == self.host, "站点不匹配", 403)
        check(path.startswith(ROOT), "未找到页面", 404)
        rel = path[len(ROOT):] or "index.html"
        write = method == "POST"
        check(method in ("GET", "POST", "HEAD"), "请求方法错误", 405)
        if write or "origin" in headers:
            check(headers.get("origin") == self.origin, "仅限同源", 403)
        if not write and rel in self.files:
            file = self.files[rel]
            return 200, TYPES[file.suffix].encode(), file.read_bytes(), ()
        if not write and rel == "healthz":
            with closing(server.open_db(self.db)) as conn:
                conn.execute("SELECT 1 FROM accounts LIMIT 1")
            return response({"status": "ok", "rules": server.engine.VERSION})
        check(rel.startswith("api/"), "未找到接口", 404)
        route = rel[4:]
        check(route in server.ROUTES or route in ("state", "replay"), "未找到接口", 404)
        check(write == (route in server.ROUTES), "请求方法错误", 405)
        data = {}
        if write:
            check(not query and headers.get("content-type","").split(";")[0].lower() == "application/json",
                  "请使用 JSON", 415)
            data = json.loads(raw.decode("utf-8"), object_pairs_hook=server.unique_object)
            check(type(data) is dict, "请求格式错误")
        elif route == "replay":
            qs = parse_qs(query.decode("ascii"), max_num_fields=1, strict_parsing=True)
            check("id" in qs and len(qs["id"]) == 1, "请提供一场战斗的编号")
            data = {"id": qs["id"][0]}
        jar = SimpleCookie()
        jar.load(headers.get("cookie", ""))
        token = jar[COOKIE].value if COOKIE in jar else ""
        if not re.fullmatch(r"[a-zA-Z0-9_-]{43}", token):
            token = ""
        with closing(server.open_db(self.db)) as conn, conn:
            conn.execute("BEGIN IMMEDIATE" if write else "BEGIN")
            result, new = server.dispatch(conn, route, data, token, test_tools=self.tools)
        extra = []
        if new is not None:
            cookie = (f"{COOKIE}={new}; Path={ROOT}; HttpOnly; SameSite=Strict; "
                      f"Max-Age={server.LIFETIME if new else 0}" + ("; Secure" if self.secure else ""))
            extra.append((b"set-cookie", cookie.encode()))
        return response(result, extra=extra)

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return
        try:
            headers = {}
            for k, v in scope["headers"]:
                name=k.decode("ascii").lower()
                if name in ("host","origin","content-type","cookie") and name in headers:
                    raise server.Error("请求头重复")
                headers[name]=v.decode("latin1")
            raw=bytearray()
            while True:
                part=await receive()
                if part["type"]=="http.disconnect":
                    return
                raw.extend(part.get("body",b""))
                server.require(len(raw)<=8192, "请求过大",413)
                if not part.get("more_body",False):
                    break
            result=await asyncio.to_thread(self.query,scope["method"],scope["path"],
                                           scope.get("query_string",b""),headers,raw)
        except server.Error as exc:
            result=response({"error":str(exc)},exc.status)
        except (ValueError, UnicodeError, CookieError, RecursionError):
            result=response({"error":"请求格式错误"},400)
        except (sqlite3.Error,OSError):
            result=response({"error":"服务暂时不可用"},503)
        code, mime, body, more=result
        await send({"type":"http.response.start","status":code,
                    "headers":[*HEADERS,(b"x-server-time",str(round(time.time()*1000)).encode()),(b"content-type",mime),
                               (b"content-length",str(len(body)).encode()),*more]})
        await send({"type":"http.response.body","body":b"" if scope["method"]=="HEAD" else body})


if __name__=="__main__":
    import uvicorn
    app=Game(os.environ["TK_ORIGIN"], os.environ["TK_DATABASE"], os.getenv("TK_TEST_TOOLS")=="1")
    with round_clock.Worker(app.db):
        uvicorn.run(app, host="127.0.0.1", port=int(os.getenv("TK_PORT","18793")),
                access_log=False, lifespan="off", ws="none", proxy_headers=False,
                limit_concurrency=32, timeout_keep_alive=5)


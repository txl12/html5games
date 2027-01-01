"""Two isolated Chromium contexts, real form input and button clicks, fresh SQLite save.

From project root: python tests/browser_duel.py [--proof proof] [--chromium PATH]
Requires the optional Playwright Python package and a Chromium browser for QA only.
"""
import argparse
from contextlib import contextmanager
import json
from pathlib import Path
import re
import secrets
import shutil
import sys
import tempfile
import threading
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import server
import duel


@contextmanager
def service():
    with tempfile.TemporaryDirectory() as tmp, server.GameServer(
            0, Path(tmp) / "browser.sqlite3") as http:
        thread = threading.Thread(target=http.serve_forever, args=(0.05,), daemon=True)
        thread.start()
        try:
            yield f"http://127.0.0.1:{http.server_port}/"
        finally:
            http.shutdown()
            thread.join(timeout=3)


def action(name):
    return f'button[data-do="{name}"]'


def request(page, route, selector):
    with page.expect_response(lambda r: urlsplit(r.url).path == "/api/" + route and
                              r.request.method == "POST") as pending:
        page.locator(selector).click()
    response = pending.value
    data = response.json()
    assert response.ok, (route, response.status, data.get("error"))
    return data


def register(page, url, role, job, name, errors):
    page.goto(url)
    assert not errors, errors
    page.locator("#auth input[name=account]").fill(role + "_" + secrets.token_hex(4))
    page.locator("#auth input[name=password]").fill(secrets.token_urlsafe(16))
    request(page, "register", "#auth button:not([type])")
    if job != "vanguard":
        page.locator(action("job") + f'[data-value="{job}"]').click()
    page.locator("#create input[name=name]").fill(name)
    data = request(page, "create", "#create button:not([type])")
    page.locator(action("rooms")).wait_for()
    assert data["player"]["name"] == name and data["player"]["job"] == job
    assert data["room"] is None
    return data["player"]


def ready(page):
    page.locator('#screen:not([aria-busy="true"]) ' + action("go") + ":enabled").wait_for()


def capture(page, folder, name):
    if folder:
        folder.mkdir(parents=True, exist_ok=True)
        page.screenshot(path=folder / (name + ".png"), animations="disabled", full_page=True)


def full_team(page, team=("guanyu","zhaoyun","yueying")):
    for iteration in range(2):
        page.locator(action("train")).click()
        page.locator(action("max")).click()
        data = request(page, "maxLevel", action("maxConfirm"))
        assert data["player"]["level"] == 60
        page.locator('#popup[open] ' + action("close")).first.click()
        if iteration == 0:
            page.locator(action("setup")).click()
            for kind in (("guanyu",) if "guanyu" not in team else ()) + tuple(k for k in team if k!="guanyu"):
                page.locator(action("deputy") + f'[data-value="{kind}"]').click()
            arranged = request(page, "setup", action("saveSetup"))
            assert arranged["player"]["deputies"] == list(team)
    assert all(d["level"] == 60 for k,d in data["player"]["deputyData"].items() if k in data["player"]["deputies"])


def play(browser, url, folder, full=False, showcase=False):
    desktop = browser.new_context(viewport={"width": 1366, "height": 820})
    mobile = browser.new_context(viewport={"width": 390, "height": 844}, is_mobile=True,
                                 has_touch=True, device_scale_factor=1)
    a, b = desktop.new_page(), mobile.new_page()
    errors, missing_assets = [], set()
    for page in (a, b):
        page.set_default_timeout(40000)
        page.on("pageerror", lambda exc: errors.append(str(exc)))
        page.on("response", lambda r: missing_assets.add(urlsplit(r.url).path)
                if r.status >= 400 and "/api/" not in r.url else None)
    pa = register(a, url, "host", "vanguard", "长风", errors)
    pb = register(b, url, "guest", "scholar", "流萤", errors)
    if showcase:
        full_team(a, ("guanyu", "lvbu", "xiangyu"))
        full_team(b, ("diaochan", "liubang", "huangzhong"))
    elif full:
        full_team(a)
        full_team(b)
    a.locator(action("rooms")).click()
    created = request(a, "room/create", action("roomCreate"))
    pa = created["player"]  # Guest registration may have changed the shared quality rank.
    code = a.locator(".waiting-card h1").inner_text().strip()
    assert re.fullmatch("[0-9]{6}", code) and created["room"]["code"] == code
    b.locator(action("rooms")).click()
    b.locator("#join input[name=code]").fill(code)
    joined = request(b, "room/join", "#join button:not([type])")
    pb = joined["player"]
    assert len(joined["battle"]["units"]) == (8 if full else 4)
    assert joined["room"]["rival"] == pa["name"]
    assert joined["room"]["id"] == created["room"]["id"]
    ready(a)
    ready(b)
    for page in (a, b):
        body = page.locator("#screen").inner_text()
        assert pa["name"] in body and pb["name"] in body
        assert "被动无双" in body and "怒气" not in body
        assert page.locator(action("action")).count() == 4
        assert page.locator(action("actor")).count() == (4 if full else 2)
        if full:
            page.locator(action("speed")).click()
        page.wait_for_load_state("networkidle")
        if page.evaluate("document.querySelector('link[rel=stylesheet]').sheet !== null"):
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
        else:
            missing_assets.add("/style.css")
    if folder:
        assert not missing_assets, missing_assets
    # Change the guest's target before the host acts. Polling must keep that selection.
    pick = action("target") + '[data-value="e1"]'
    b.locator(pick).click()
    b.locator(pick + ".on").wait_for()
    capture(a, folder, "duel-desktop")
    capture(b, folder, "duel-mobile")
    timeline = []
    for turn in range(1, 31):
        ready(a)
        pending = request(a, "room/turn", action("go"))
        assert pending["battle"]["round"] == turn
        assert pending["room"]["submitted"] and not pending["room"]["otherSubmitted"]
        assert "orders" not in pending["room"] and "seed" not in pending["room"]
        if turn == 1:
            assert duel.invert(joined["battle"]) == pending["battle"]
            # The host refreshes after sending orders. The guest has not yet acted.
            with a.expect_response(lambda r: urlsplit(r.url).path == "/api/state") as state:
                a.reload()
            restored = state.value.json()
            assert restored["room"]["submitted"]
            assert restored["battle"] == pending["battle"]
            a.locator(action("go") + ":disabled").wait_for()
            if full:
                a.locator(action("speed")).click()
            b.locator("#line").filter(has_text="对方已下令").wait_for()
            assert b.locator(pick + ".on").count() == 1, "polling lost guest target"
        ready(b)
        resolved = request(b, "room/turn", action("go"))
        assert not resolved["room"]["submitted"] and not resolved["room"]["otherSubmitted"]
        battle = resolved["battle"]
        events = [e for e in battle["log"] if e["round"] == turn]
        assert events and battle["stage"] == "duel"
        if turn == 1:
            assert any(event["actor"] == "hero" and event["target"] == "e1"
                       for event in events), events
        timeline.append(dict(round=turn, events=len(events),
                             hp=[u["hp"] for u in battle["units"]]))
        if battle["status"] != "active":
            break
        assert battle["round"] == turn + 1
    assert battle["status"] in ("win", "lose")
    passives = [e for e in battle["log"] if e["action"] == "unique"]
    assert passives and all("【无双】" in e["text"] for e in passives)
    headings = [page.locator(".result h1").inner_text() for page in (a, b)]
    assert headings[0] != headings[1], headings
    capture(a, folder, "duel-result")
    for page, player in ((a, pa), (b, pb)):
        left = request(page, "room/leave", action("leave"))
        assert left["room"] is None and left["battle"] is None and left["player"] == player
        page.locator(action("rooms")).wait_for()
    assert not errors, errors
    result = dict(browser=browser.version, unitsPerSide=4 if full else 2, desktop=[1366, 820], mobile=[390, 844],
                  deputies=[u["kind"] for u in battle["units"] if u["kind"] in server.engine.DEPUTIES],
                  guestResult=battle["status"], headings=headings, turns=timeline,
                  resumedPending=True, unchangedProfiles=True, passiveEvents=len(passives),
                  javascriptErrors=errors,
                  missingFiles=sorted(missing_assets))
    if folder:
        assert not missing_assets, missing_assets
        (folder / "duel-browser.json").write_text(json.dumps(result, ensure_ascii=False, indent=2)
                                                 + "\n", encoding="utf-8")
    desktop.close()
    mobile.close()
    return result


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--proof", type=Path, help="Optional screenshots and test result directory")
    cli.add_argument("--chromium", type=Path, help="Path to the installed Chromium executable")
    cli.add_argument("--full", action="store_true", help="Use the max-level test option to play 4v4")
    cli.add_argument("--showcase", action="store_true", help="Play 4v4 with all five priority deputies")
    args = cli.parse_args()
    cached = ROOT / ".cache" / "browser" / "chromium"
    executable = args.chromium or (cached if cached.is_file() else shutil.which("chromium"))
    with service() as url, sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=str(executable) if executable else None,
                                     headless=True)
        try:
            result = play(browser, url, args.proof, args.full or args.showcase, args.showcase)
            print(json.dumps(result, ensure_ascii=False, indent=2))
        finally:
            browser.close()


if __name__ == "__main__":
    main()

"""Verify mobile controls and deployed artwork from a disposable loopback server."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import secrets
from unittest.mock import patch
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

from browser_duel import ROOT, action, ready, request, service
import engine
from test_game import Browser
from test_distinction import specimen


def click(page, cmd, value):
    page.locator(action(cmd) + f'[data-value="{value}"]').click()


def inspect(page, stage, images, folder, details):
    page.evaluate("document.fonts.ready")
    m = page.evaluate("""() => {
        const d = document.documentElement;
        const style = n => getComputedStyle(n);
        const imgs = [...document.querySelectorAll('.face,.sprite')].map(el => {
            const s = style(el), before = getComputedStyle(el, '::before')
            return [el.className, s.backgroundImage+' '+before.backgroundImage,
                    Math.round(el.getBoundingClientRect().width)]
        })
        const clipped = [...document.querySelectorAll('.commands button')].filter(el => {
            const b = el.getBoundingClientRect()
            return b.width && (b.left < -1 || b.right > innerWidth+1)
        }).map(el=>el.dataset.do || el.textContent.trim())
        const blocked = [...document.querySelectorAll('#screen button:enabled')].filter(el => {
            const b=el.getBoundingClientRect()
            const x=b.left+b.width/2, y=b.top+b.height/2
            if(!b.width || !b.height || y<0 || y>=innerHeight) return false
            return !el.contains(document.elementFromPoint(x,y))
        }).map(el=>el.dataset.do || el.textContent.trim())
        return {width:innerWidth, height:innerHeight, docWidth:d.scrollWidth, docHeight:d.scrollHeight,
                blocked, clipped, imgs}
    }""")
    report = dict(stage=stage, **m)
    details.append(report)
    if folder:
        page.screenshot(path=folder / (stage + ".png"), animations="disabled", full_page=True)
    assert m["docWidth"] <= m["width"] + 1, (stage, "horizontal overflow", m)
    assert not m["blocked"], (stage, m["blocked"])
    assert not m["clipped"], (stage, m["clipped"])
    assert len(m["imgs"]) >= images, (stage, m["imgs"])
    for kind, bg, width in m["imgs"]:
        if width:
            atlas = "leaders.webp" if "captain" in kind else "heroes.webp" if "illustration" in kind else "portraits.webp" if kind == "face" else "sprites.webp"
            assert atlas in bg, (kind, bg)


def verify_guide(browser, folder):
    evidence = json.loads((ROOT / "proof" / "guide-battle.json").read_text(encoding="utf-8"))
    b = evidence["battle"]
    context = browser.new_context(viewport=dict(width=320, height=568))
    try:
        page = context.new_page()
        failures = []
        page.on("requestfailed", lambda r: failures.append(r.url))
        page.goto((ROOT / "docs" / "guide.html").as_uri())
        assert not failures, failures
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        buttons = page.locator("#rounds button")
        assert buttons.count() == len(evidence["turns"]) + 1
        for i in range(buttons.count()):
            buttons.nth(i).click()
            _, battle = engine.replay(evidence["initial"], b["stage"], b["id"],
                                      evidence["seed"], evidence["turns"][:i],
                                      version=evidence["version"])
            expected = [f'{u["hp"]} / {u["maxHp"]}' for u in battle["units"]]
            assert page.locator("#lineup small").all_inner_texts() == expected
            assert page.locator("#hits li").all_inner_texts() == [
                entry["text"] for entry in battle["log"] if entry["round"] == i
            ]
        if folder:
            page.set_viewport_size(dict(width=1200, height=900))
            buttons.nth(3).click()
            page.screenshot(path=folder / "guide.png", full_page=True)
        return buttons.count()
    finally:
        context.close()


def verify(page, url, folder):
    broken, errors, loaded, details = [], [], set(), []

    def response(r):
        if r.status >= 400:
            broken.append((r.status, r.url.split("?")[0]))
        elif "/assets/" in r.url or "/art-lab/" in r.url:
            loaded.add(r.url.rsplit("/", 1)[-1])

    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.on("response", response)
    page.set_default_timeout(18000)
    page.goto(url)
    page.locator("#auth").wait_for()
    page.locator("input[name=account]").fill("art_" + secrets.token_hex(5))
    page.locator("input[name=password]").fill(secrets.token_urlsafe(18))
    request(page, "register", "#auth button:not([type])")
    page.locator("#create").wait_for()
    title = "大汉飞骑镇北冠军将军"
    page.locator("input[name=name]").fill(title)
    for job in ("scholar", "vanguard", "ranger"):
        click(page, "job", job)
        assert page.locator("input[name=name]").input_value() == title
    inspect(page, "create", 4, folder, details)
    with patch("distinction.roll", side_effect=lambda: specimen(93, 95)):
        created = request(page, "create", "#create button:not([type])")
    assert created["player"]["name"] == title and created["player"]["job"] == "ranger"
    page.locator(action("setup")).wait_for()
    inspect(page, "camp", 2, folder, details)
    # The test server shares this process. These fixed server-side rolls never
    # expose a new input field to either the browser or a real game account.
    def inspect_rank(expected, stage):
        page.locator(action("train")).click()
        click(page, "growth", "yueying")
        assert page.locator(".rank-info b").inner_text().startswith(expected)
        assert page.locator(action("quality")).count() == 0
        if folder:
            page.screenshot(path=folder / (stage + ".png"), animations="disabled")
        page.locator('dialog button[data-do="close"]').first.click()

    inspect_rank("真副将", "first")
    other = Browser(urlsplit(url).port)
    with patch("distinction.roll", side_effect=lambda: specimen(90, 96)):
        other.join("other_" + secrets.token_hex(4), "云海")
    page.reload()
    inspect_rank("普通副将", "later")
    page.locator(action("setup")).click()
    for deputy in ("zhaoyun", "guanyu", "yueying"):
        click(page, "deputy", deputy)
    click(page, "formation", "wind")
    inspect(page, "team", 4, folder, details)
    team = request(page, "setup", action("saveSetup"))
    assert team["player"]["formation"] == "wind" and team["player"]["deputy"] == "yueying"
    request(page, "start", action("start"))
    ready(page)
    click(page, "actor", "ally")
    click(page, "action", "skill")
    click(page, "target", "hero")
    selected = page.locator(action("target") + '[data-value="hero"]')
    assert selected.get_attribute("title") == title and selected.get_attribute("aria-label") == title
    assert selected.evaluate("""el => {
        const s = getComputedStyle(el);
        return s.display === 'block' && s.textOverflow === 'ellipsis';
    }""")
    inspect(page, "fight320", 6, folder, details)
    for w, h in ((568, 320), (360, 800), (430, 932)):
        page.set_viewport_size({"width": w, "height": h})
        inspect(page, f"fight{w}", 6, folder, details)
    turn = request(page, "turn", action("go"))
    assert any(e["actor"] == "ally" and e["target"] == "hero" and e["action"] == "skill"
               for e in turn["battle"]["log"])
    assert not broken and not errors, (broken, errors)
    assert {"portraits.webp", "sprites.webp", "pass.webp", "leaders.webp", "heroes.webp"} <= loaded, loaded
    m = page.request.get(url + "assets/manifest.json").json()
    for row in m["files"]:
        response = page.request.get(url + "assets/" + row["file"])
        data = response.body()
        assert response.ok and len(data) == row["bytes"]
        assert hashlib.sha256(data).hexdigest() == row["sha256"]
    report = [{k: v for k, v in item.items() if k != "imgs"} for item in details]
    return dict(layout=report, assets=sorted(loaded), manifestVerified=len(m["files"]),
                pageErrors=errors, httpErrors=broken, longNameLabel=True, verifiedAllyTarget=True,
                verifiedRankChange=True)


if __name__ == "__main__":
    cli = argparse.ArgumentParser()
    cli.add_argument("--proof", type=Path)
    cli.add_argument("--chromium", default=os.getenv("CHROMIUM_PATH"))
    opts = cli.parse_args()
    if opts.proof:
        opts.proof.mkdir(parents=True, exist_ok=True)
    local = ROOT / ".cache" / "browser" / "chromium"
    exe = opts.chromium or (str(local) if local.exists() else None)
    with service() as addr, sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=exe)
        try:
            verified = verify_guide(browser, opts.proof)
            context = browser.new_context(viewport=dict(width=320, height=568),
                                          is_mobile=True, has_touch=True, device_scale_factor=1)
            results = verify(context.new_page(), addr, opts.proof)
            results["guideStepsVerified"] = verified
            summary = json.dumps(results, indent=2, ensure_ascii=False)
            if opts.proof:
                (opts.proof / "layout.json").write_text(summary + "\n", "utf-8")
            print(summary)
        finally:
            browser.close()

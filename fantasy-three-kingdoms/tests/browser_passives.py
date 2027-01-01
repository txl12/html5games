"""Verify passive timing labels and live battle counters on a disposable local server."""
import argparse
import json
import os
from pathlib import Path
import secrets
from unittest.mock import patch

from playwright.sync_api import sync_playwright

from browser_duel import ROOT, action, ready, request, service
from browser_art import click
from test_distinction import specimen


def measure(locator, minimum):
    locator.scroll_into_view_if_needed()
    details = locator.evaluate("""el => {
      const rect = el.getBoundingClientRect(), s = getComputedStyle(el);
      const range = document.createRange();
      range.selectNodeContents(el);
      const lines = [...range.getClientRects()].filter(b => b.width && b.height);
      const visible = lines.every(b => b.left >= -1 && b.right <= innerWidth+1 &&
        b.top >= -1 && b.bottom <= innerHeight+1 &&
        [b.left+1,(b.left+b.right)/2,b.right-1].every(x =>
          el.contains(document.elementFromPoint(x,(b.top+b.bottom)/2))));
      return {text:el.innerText, fontPx:parseFloat(s.fontSize), lines:lines.length,
        clipped:rect.width < 1 || !visible || document.documentElement.scrollWidth > innerWidth+1}
    }""")
    assert not details["clipped"] and details["fontPx"] >= minimum, details
    return details


def run(page, url, folder):
    def screenshot(name):
        if folder:
            page.screenshot(path=folder / (name + ".png"), animations="disabled")

    failures = []
    page.on("pageerror", lambda exc: failures.append(str(exc)))
    page.on("response", lambda r: failures.append(r.status) if r.status >= 400 else None)
    page.set_default_timeout(20000)
    page.goto(url)
    page.locator("#auth input[name=account]").fill("timing_" + secrets.token_hex(4))
    page.locator("#auth input[name=password]").fill(secrets.token_urlsafe(20))
    response = request(page, "register", "#auth button:not([type])")
    templates = {u["id"]: u["unique"] for group in ("jobs", "deputies", "enemies")
                 for u in response["catalog"][group]}
    assert len(templates) == 8
    assert all(t["sourceStatus"] == "unverified" for t in templates.values())
    entries = []
    def label(screen, kind):
        container = "#popup[open]" if screen == "training" else "#screen"
        item = measure(page.locator(container + " .passive-detail"), 13)
        assert templates[kind]["durationText"] in item["text"], (kind, item)
        assert "试验" in item["text"] and "待核" in item["text"], item
        entries.append(dict(screen=screen, kind=kind, width=page.viewport_size["width"], **item))

    page.locator("#create input[name=name]").fill("云川")
    for job in ("vanguard", "scholar", "ranger"):
        click(page, "job", job)
        label("create", job)
    screenshot("ranger")
    with patch("distinction.roll", side_effect=lambda: specimen(93, 95)):
        request(page, "create", "#create button:not([type])")
    page.locator(action("train")).click()
    for deputy in ("guanyu", "yueying", "zhaoyun"):
        click(page, "growth", deputy)
        label("training", deputy)
    screenshot("zhaoyun")
    page.locator("dialog " + action("close")).first.click()
    page.locator(action("setup")).click()
    click(page, "deputy", "zhaoyun")
    for w, h in ((568, 320), (1366, 820), (320, 568)):
        page.set_viewport_size(dict(width=w, height=h))
        label("setup", "zhaoyun")
        if w == 1366:
            screenshot("formation")
    request(page, "setup", action("saveSetup"))
    click(page, "stage", "normal")
    with patch("server.secrets.randbits", return_value=184208):
        first = request(page, "start", action("start"))
    ready(page)
    assert first["battle"]["units"][0]["unique"]["durationRounds"] == 3
    assert first["battle"]["units"][1]["unique"]["durationKind"] == "permanent"
    counters = []
    for turn in range(1, 5):
        # Rules 5 no longer reduce damage while waiting. The original public
        # seed now defeats Zhao Yun in round 3. Only the living may act.
        actors = ("hero", "ally") if turn <= 3 else ("hero",)
        assert page.locator(action("actor")).count() == len(actors)
        for actor in actors:
            click(page, "actor", actor)
            if turn <= 2:
                label_expected = "3回合" if actor == "hero" else "常驻"
                assert label_expected in measure(page.locator(".passive"), 10)["text"]
                click(page, "action", "skill")
                click(page, "target", f"e{turn}")
            else:
                click(page, "action", "guard")
        result = request(page, "turn", action("go"))
        ready(page)
        if turn == 2:
            page.reload()
            ready(page)
        snapshot = []
        for u in result["battle"]["units"][:2]:
            buffs = [e for e in u["effects"] if e.get("source") == "unique"]
            tags = page.locator(".unit." + u["id"] + " .effects small")
            if buffs:
                e, = buffs
                mark = e["name"] + ("×" + str(e["stacks"]) if e["stacks"] > 1 else "")
                mark += "·" + (str(e["turns"]) + "轮" if e["turns"] is not None else "常驻")
                assert mark in tags.all_inner_texts(), tags.all_inner_texts()
                assert not tags.filter(has_text=mark).evaluate("el=>el.scrollWidth>el.clientWidth+1")
                snapshot.append(mark)
            else:
                assert not tags.filter(has_text=u["unique"]["effectName"]).count()
        counters.append(snapshot)
        if turn == 2:
            screenshot("stack")
            for w, h in ((568, 320), (1366, 820), (320, 568)):
                page.set_viewport_size(dict(width=w, height=h))
                measure(page.locator(".passive"), 10)
                for tag in page.locator(".unit .effects small").all():
                    assert tag.evaluate("el=>el.scrollWidth<=el.clientWidth+1")
                if w == 568:
                    screenshot("landscape")
    assert counters == [["灵障·2轮", "枪围·常驻"], ["灵障×2·2轮", "枪围·常驻"],
                        ["灵障×2·1轮"], []], counters
    page.locator(action("report")).click()
    report = page.locator(".logbook").inner_text()
    assert all(t in report for t in ("灵障", "叠加", "到期", "枪围", "退场", "解除")), report
    screenshot("log")
    assert not failures, failures
    return dict(labels=entries, afterRounds=counters, secondRoundReload=True, errors=failures)


if __name__ == "__main__":
    cli = argparse.ArgumentParser()
    cli.add_argument("--proof", type=Path)
    cli.add_argument("--chromium", default=os.getenv("CHROMIUM_PATH"))
    args = cli.parse_args()
    if args.proof:
        args.proof.mkdir(parents=True, exist_ok=True)
    local = ROOT / ".cache" / "browser" / "chromium"
    exe = args.chromium or (str(local) if local.exists() else None)
    with service() as addr, sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=exe)
        try:
            ctx = browser.new_context(viewport=dict(width=320, height=568), is_mobile=True,
                                      has_touch=True, device_scale_factor=1, reduced_motion="reduce")
            result = run(ctx.new_page(), addr, args.proof)
            summary = json.dumps(result, ensure_ascii=False, indent=2)
            if args.proof:
                (args.proof / "passives.json").write_text(summary + "\n", "utf-8")
            print(summary)
        finally:
            browser.close()

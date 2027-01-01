"""Play a five-round PvE encounter using the real client and a temporary SQLite DB.

python -B tests/browser_medicine.py --proof .cache/medicine-v32
Only the public test fixtures for deputy stats and the fight seed are fixed.
"""
import argparse
import json
import os
from pathlib import Path
import re
import secrets
from unittest.mock import patch

from playwright.sync_api import sync_playwright

from browser_duel import ROOT, action, ready, request, service
from browser_art import click
from test_distinction import specimen

SEED = 184209
SIZES = ((320, 568), (568, 320), (390, 844), (1366, 820))
KIT = {"hp": ("回春散", 80), "mp": ("凝神饮", 40)}


def unit(state, uid):
    return next(u for u in state["battle"]["units"] if u["id"] == uid)


def stock(state, hp, mp):
    expected = {"hp": hp, "mp": mp}
    assert state["player"]["inventory"] == expected, state["player"]["inventory"]
    if state.get("battle"):
        assert state["battle"]["supplies"]["us"] == expected


def controls(page, name, folder):
    """Test button geometry, actual hit testing and each line of text, without auto-scroll."""
    report = []
    for w, h in SIZES:
        page.set_viewport_size({"width": w, "height": h})
        page.evaluate("document.fonts.ready")
        page.evaluate("new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))")
        result = page.locator(".commands").evaluate("""box => {
          const problems=[];
          const visible = r => r.width > 0 && r.height > 0 &&
            r.left >= -1 && r.top >= -1 && r.right <= innerWidth+1 && r.bottom <= innerHeight+1;
          const all=[...box.querySelectorAll("button")];
          for (const el of all) {
            const r=el.getBoundingClientRect(), reason=[];
            if (!visible(r)) reason.push("bounds");
            if (!el.disabled && !el.contains(document.elementFromPoint(
                (r.left+r.right)/2, (r.top+r.bottom)/2))) reason.push("blocked");
            const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
            while (walker.nextNode()) {
              const t=walker.currentNode;
              if (!t.textContent.trim()) continue;
              const range=document.createRange();
              range.selectNodeContents(t);
              for (const b of range.getClientRects()) {
                if (!visible(b) || b.left<r.left-1 || b.right>r.right+1 ||
                    b.top<r.top-1 || b.bottom>r.bottom+1) reason.push("text bounds");
                if (!el.disabled && ![b.left+1,b.right-1].every(x =>
                    el.contains(document.elementFromPoint(x,(b.top+b.bottom)/2)))) reason.push("text clipped");
              }
            }
            if (reason.length) problems.push([el.dataset.do,el.dataset.value,reason]);
          }
          if (document.documentElement.scrollWidth>innerWidth+1) problems.push("horizontal overflow");
          if (!visible(box.getBoundingClientRect())) problems.push("commands off screen");
          return {size:[innerWidth,innerHeight],buttons:all.length,problems};
        }""")
        if folder:
            page.screenshot(path=folder / f"{name}-{w}.png", animations="disabled")
        assert not result["problems"] and result["buttons"] >= 8, (name, result)
        report.append(result)
    page.set_viewport_size(dict(width=320, height=568))
    return report


def run(browser, url, folder):
    account, password = "med_" + secrets.token_hex(5), secrets.token_urlsafe(18)
    errors = []
    summary = {"seed": SEED, "rounds": [], "controls": {}, "errors": errors}

    def fresh(mode):
        p = browser.new_page(viewport=dict(width=320, height=568), is_mobile=True,
                             has_touch=True, reduced_motion="reduce", locale="zh-CN")
        p.set_default_timeout(10000)
        p.on("pageerror", lambda exc: errors.append(str(exc)))
        p.on("response", lambda r: errors.append(r.status) if r.status >= 400 else None)
        p.goto(url)
        p.locator("#auth").wait_for()
        if mode == "login":
            click(p, "auth", mode)
        p.fill("#auth input[name=account]", account)
        p.fill("#auth input[name=password]", password)
        return p, request(p, mode, "#auth button:not([type])")

    page, _ = fresh("register")
    page.fill("#create input[name=name]", "霁川")
    with patch("distinction.roll", side_effect=lambda: specimen(93, 95)):
        created = request(page, "create", "#create button:not([type])")
    stock(created, 5, 5)

    def close():
        page.locator("#popup[open] " + action("close")).first.click()

    def tab(item, count):
        click(page, "medicineTab", item)
        popup = page.locator("#popup[open]")
        assert "试验" in popup.inner_text()
        vial = popup.locator(".vial." + item)
        name, amount = KIT[item]
        assert re.sub(r"\s+", "", vial.locator("h3").inner_text()) == f"{name}×{count}"
        assert str(amount) in vial.locator("p").inner_text()

    page.locator(action("bag")).click()
    for item in KIT:
        tab(item, 5)
        assert not page.locator(action("useItem")).count()
    close()
    with patch("server.secrets.randbits", return_value=SEED):
        start = request(page, "start", action("start"))
    ready(page)
    stock(start, 5, 5)
    assert start["battle"]["stage"] == "easy"
    click(page, "actor", "hero")
    click(page, "action", "medicine")
    for item in KIT:
        tab(item, 5)
        assert page.locator(action("useItem")).is_disabled()
    close()
    page.reload()
    ready(page)
    summary["campViewOnlyAndFullTargetsDisabled"] = True

    def order(actor, move):
        click(page, "actor", actor)
        if actor == "ally":
            assert not page.locator(action("action") + "[data-value=medicine]").count()
        click(page, "action", move)
        if move == "skill":
            click(page, "target", "e1")

    def go(turn):
        result = request(page, "turn", action("go"))
        ready(page)
        assert result["battle"]["round"] == turn + 1
        snapshot = dict(turn=turn, inventory=result["player"]["inventory"])
        for uid in ("hero", "ally"):
            u = unit(result, uid)
            snapshot[uid] = {"hp": u["hp"], "mp": u["mp"]}
            hud = page.locator(".unit." + uid + " .hud")
            assert f'{u["hp"]}/{u["maxHp"]}' in hud.inner_text()
            assert f'精 {u["mp"]}/{u["maxMp"]}' in hud.inner_text()
        summary["rounds"].append(snapshot)
        return result

    order("hero", "skill")
    order("ally", "skill")
    state = go(1)
    stock(state, 5, 5)
    assert all(unit(state, who)["mp"] < unit(state, who)["maxMp"] for who in ("hero", "ally"))

    order("hero", "medicine")
    tab("mp", 5)
    assert page.locator(action("useItem")).is_enabled()
    close()
    page.reload()
    ready(page)
    summary["cancelBeforeChoosingNoCharge"] = True

    for turn, (item, target, expected) in enumerate((("mp", "hero", 24), ("hp", "ally", 80)), 2):
        order("ally", "guard")
        order("hero", "medicine")
        tab(item, 5)
        if folder:
            page.screenshot(path=folder / f"tab-{item}.png", animations="disabled")
        if item == "hp":
            page.set_viewport_size(dict(width=568, height=320))
            page.evaluate("new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))")
            if folder:
                page.screenshot(path=folder / "tab-hp-landscape.png", animations="disabled")
            submit = page.locator(action("useItem"))
            assert page.locator("#popup[open]").evaluate("""dialog => {
                const vial=dialog.querySelector('.vial').getBoundingClientRect();
                const fits=el=>{const r=el.getBoundingClientRect();
                  return r.top>=-1 && r.left>=-1 && r.bottom<=innerHeight+1 &&
                    r.right<=innerWidth+1 && el.contains(document.elementFromPoint(
                      (r.left+r.right)/2,(r.top+r.bottom)/2));
                };
                return [...dialog.querySelectorAll('button, h2')].every(fits) &&
                  [...dialog.querySelectorAll('.vial h3, .vial p')].every(el=>{
                    const r=el.getBoundingClientRect();
                    return fits(el) && r.top>=vial.top-1 && r.bottom<=vial.bottom+1;
                  });
            }""")
            summary["landscapeDialogFits"] = True
            assert submit.evaluate("""el=>{const r=el.getBoundingClientRect();return r.top>=-1 &&
              r.bottom<=innerHeight+1 && el.contains(document.elementFromPoint(
                (r.left+r.right)/2,(r.top+r.bottom)/2))}""")
        click(page, "useItem", item)
        click(page, "target", target)
        assert KIT[item][0] in page.locator(".actions ~ .action-desc").inner_text()
        assert KIT[item][0] in page.locator(".roster [data-value=hero]").inner_text()
        assert not page.locator(".targets [data-value^=e]").count()
        summary["controls"][item] = controls(page, item, folder)
        before = state
        state = go(turn)
        stock(state, 5 if turn == 2 else 4, 4)
        entries = [e for e in state["battle"]["log"] if e["round"] == turn]
        event, = [e for e in entries if e["actor"] == "hero"]
        assert (event["action"], event["target"], event["item"]) == ("medicine", target, item)
        assert event["restored"] == expected and KIT[item][0] in event["text"], event
        row = summary["rounds"][-1]
        row.update(item=item, target=target, restored=event["restored"])
        damage = sum(e["damage"] for e in entries if e["target"] == target) if item == "hp" else 0
        assert unit(state, target)[item] == unit(before, target)[item] - damage + expected
        assert unit(state, "ally")["mp"] == unit(before, "ally")["mp"]
        if item == "mp":
            assert unit(state, target)["mp"] == unit(state, target)["maxMp"]

    page.locator(action("menu")).click()
    request(page, "logout", action("logout"))
    page.close()
    page, loaded = fresh("login")
    ready(page)
    stock(loaded, 4, 4)
    assert loaded["battle"] == state["battle"]
    summary["cleanContextLoginSameBattle"] = True
    order("hero", "medicine")
    for item in KIT:
        tab(item, 4)
    close()
    order("hero", "skill")
    order("ally", "guard")
    before = go(4)
    order("ally", "guard")
    order("hero", "guard")
    label = page.locator(".actions [data-value=guard]").inner_text()
    assert ("不动" in label or "待机" in label) and "跳过行动" in label, label
    assert "减伤" not in label and "回" not in label, label
    state = go(5)
    stock(state, 4, 4)
    for uid in ("hero", "ally"):
        u, prior = unit(state, uid), unit(before, uid)
        assert u["mp"] == prior["mp"] < u["maxMp"]
        waiting, = [e for e in state["battle"]["log"] if e["round"] == 5 and e["actor"] == uid]
        assert waiting["action"] == "guard" and not (waiting["damage"] or waiting["heal"])
    assert unit(state, "hero")["hp"] < unit(before, "hero")["hp"]
    summary["idleAtPartialMpNoGain"] = True
    page.locator(action("report")).click()
    report = page.locator(".logbook").inner_text()
    assert all(name in report for name, _ in KIT.values()) and ("不动" in report or "待机" in report)
    if folder:
        page.screenshot(path=folder / "history.png", animations="disabled")
    assert not errors, errors
    return summary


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
            summary = json.dumps(run(browser, addr, args.proof), ensure_ascii=False, indent=2)
            if args.proof:
                (args.proof / "medicine.json").write_text(summary + "\n", "utf-8")
            print(summary)
        finally:
            browser.close()

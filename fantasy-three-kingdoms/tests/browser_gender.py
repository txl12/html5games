"""Create all six heroes, test the technique book and upgrade an old unassigned save.

Run from project root with python -B tests/browser_gender.py --proof .cache/gender-v33.
Only the temporary local service is used. No browser state is reused between accounts.
"""
import argparse
import json
import os
from pathlib import Path
import secrets
from urllib.parse import urlsplit
from unittest.mock import patch

from playwright.sync_api import sync_playwright

from browser_duel import ROOT, action, ready, request, service
from browser_art import click
from test_game import Browser

JOBS = {
    "vanguard": ("武士", "cleave", "surge", "sacrifice", "bastion"),
    "scholar": ("文人", "confuse", "seal", "snare", "rescue"),
    "ranger": ("异人", "thunder", "poison", "rain", "blaze"),
}
GENDERS = {"male": "男", "female": "女"}
SMALL, WIDE = (320, 568), (568, 320)


def selector(cmd, value):
    return action(cmd) + f"[data-value='{value}']"


def close(page):
    page.locator("#popup[open] " + action("close")).first.click()


def snapshot(page, folder, name):
    if folder:
        page.screenshot(path=folder / f"{name}.png", animations="disabled")


def layout(page, root):
    """Vertical scrolling is supported. For each button require visible text and a hit target."""
    page.evaluate("document.fonts.ready")
    result = page.locator(root).evaluate("""box=>{
      const issues=[];
      // Ornamental :after corners extend outside the form. Measure the page and content.
      if(document.documentElement.scrollWidth>innerWidth+1) issues.push('horizontal overflow');
      const content=[...box.querySelectorAll('input, .lesson, .lesson>div>b, .lesson small')];
      for(const el of content){
        const r=el.getBoundingClientRect();
        if(r.left<-1 || r.right>innerWidth+1 || el.scrollWidth>el.clientWidth+1)
          issues.push([el.tagName,el.className,'content']);
      }
      const buttons=[...box.querySelectorAll('button')];
      const y=window.scrollY, dialog=document.querySelector('#popup[open]'), offset=dialog?.scrollTop;
      for (const el of buttons){
        el.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
        const b=el.getBoundingClientRect();
        const hit=document.elementFromPoint((b.left+b.right)/2,(b.top+b.bottom)/2);
        if(b.top<-1||b.left<-1||b.right>innerWidth+1||b.bottom>innerHeight+1||
           !b.width||!b.height||el.scrollWidth>el.clientWidth+1||el.scrollHeight>el.clientHeight+1||
           (!el.disabled&&!el.contains(hit))) issues.push([el.dataset.do,el.dataset.value,'button']);
      }
      if(dialog)dialog.scrollTop=offset;
      window.scrollTo({top:y,behavior:'instant'});
      return {width:innerWidth,height:innerHeight,buttons:buttons.length,issues};
    }""")
    assert result["buttons"] >= 3 and not result["issues"], (root, result)
    return result


def fresh(browser, url, credentials, mode, errors, size=SMALL):
    w, h = size
    page = browser.new_page(viewport=dict(width=w, height=h), is_mobile=True, has_touch=True,
                            locale="zh-CN", reduced_motion="reduce")
    page.set_default_timeout(15000)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("response", lambda r: errors.append(r.status) if r.status >= 400 else None)
    page.goto(url)
    if mode == "login":
        click(page, "auth", "login")
    for name, value in credentials.items():
        page.fill(f"#auth input[name={name}]", value)
    data = request(page, mode, "#auth button:not([type])")
    return page, data["player"]


def check_book(page, player):
    book = player["techniques"]
    job, gender = player["job"], player["gender"]
    options = {o["id"]: o for o in book["options"]}
    title, male, female, common, second = JOBS[job]
    additional = {"vanguard":{"step","qi"},"ranger":{"ruin"},"scholar":{"shell"}}[job]
    assert set(options) == {"default", male, female, common, second} | additional
    assert len(options) == len(book["options"])
    bio = page.locator(".discipline .bio").inner_text()
    assert title in bio and GENDERS.get(gender, "未选择") in bio, bio
    assert player["skill"]["name"] == options[book["equipped"]]["name"]
    assert player["skill"]["name"] in bio
    assert page.locator(".lesson").count() == len(options)
    assert page.locator(action("chooseGender")).count() == (0 if gender else 2)
    for key, item in options.items():
        tag = {male: "male", female: "female"}.get(key)
        assert item["job"] == job and item["gender"] == (tag or "any")
        assert item["sourceGender"] == tag and item["accessSource"] == ("B3" if tag else "project")
        permitted = not tag or tag == gender
        assert item["allowed"] == permitted
        learned = key == "default" or key in book["learned"]
        assert item["learned"] == learned and item["equipped"] == (key == book["equipped"])
        button = page.locator(selector("equip" if learned else "learn", key))
        assert button.is_disabled() == (not permitted or item["equipped"]), key
        row = page.locator(".lesson").filter(has=button).inner_text()
        label = GENDERS[tag] + "专属" if tag else "本作试招" if key == "default" else "暂按通用"
        assert item["name"] in row and label in row, row
        if not permitted:
            assert "受限" in row
    return options


def change(page, player, op, key):
    book = player["techniques"]
    result = request(page, "technique", selector(op, key))["player"]
    new = result["techniques"]
    assert new["revision"] == book["revision"] + 1
    assert new["equipped"] == (key if op == "equip" else book["equipped"])
    assert set(new["learned"]) == set(book["learned"]) | ({key} if op == "learn" else set())
    page.locator(selector("equip", key)).wait_for()
    return result


def transfer(page, target):
    page.locator(action("progress")).click()
    click(page, "progress", "transfer")
    data = json.dumps(["transfer", target], separators=(",", ":"))
    player = request(page, "progress", selector("invest", data))["player"]
    assert player["job"] == target
    close(page)
    return player


def run(browser, url, folder):
    errors, cases = [], []
    for job, (title, male, female, shared, second) in JOBS.items():
        for gender in GENDERS:
            key = male if gender == "male" else female
            common = shared if gender == "male" else second
            size = SMALL if gender == "female" else WIDE
            creds = dict(account="gen_" + secrets.token_hex(5), password=secrets.token_urlsafe(16))
            page, _ = fresh(browser, url, creds, "register", errors, size)
            assert page.locator(selector("gender", "male") + ".on").count() == 1
            page.fill("#create input[name=name]", "羲和")
            click(page, "gender", gender)
            click(page, "job", job)
            assert page.locator("#create input[name=name]").input_value() == "羲和"
            assert page.locator(selector("gender", gender) + ".on").count() == 1
            assert page.locator(selector("job", job) + ".on").count() == 1
            case = dict(job=job, gender=gender, exclusive=key, shared=common)
            case["creation"] = layout(page, "#create")
            if job in ("vanguard", "scholar"):
                page.locator(action("gender")).first.scroll_into_view_if_needed()
                snapshot(page, folder, "create-" + job + "-" + gender)
            player = request(page, "create", "#create button:not([type])")["player"]
            assert (player["gender"], player["job"]) == (gender, job)
            assert player["techniques"]["equipped"] == "default"
            page.locator(action("techniques")).click()
            check_book(page, player)
            case["book"] = layout(page, ".discipline")
            if job == "scholar":
                page.locator(selector("learn", key)).evaluate("el=>el.scrollIntoView({block:'center'})")
                snapshot(page, folder, "book-" + job + "-" + gender)
            for choice in (common, key):
                player = change(page, player, "learn", choice)
                player = change(page, player, "equip", choice)
            options = check_book(page, player)
            close(page)
            if (job, gender) == ("vanguard", "female"):
                away = transfer(page, "scholar")
                assert away["gender"] == gender and away["techniques"]["equipped"] == "default"
                page.locator(action("techniques")).click()
                check_book(page, away)
                close(page)
                back = transfer(page, job)
                assert back["gender"] == gender
                assert back["techniques"]["equipped"] == key
                assert back["techniques"]["learned"] == player["techniques"]["learned"]
                assert back["skill"] == player["skill"]
                player = back
                case["roundTrip"] = True
            page.close()
            page, loaded = fresh(browser, url, creds, "login", errors, size)
            assert (loaded["job"], loaded["gender"]) == (job, gender)
            assert loaded["techniques"] == player["techniques"]
            case["freshLogin"] = True
            with patch("server.secrets.randbits", return_value=76122):
                started = request(page, "start", action("start"))
            ready(page)
            hero = next(u for u in started["battle"]["units"] if u["id"] == "hero")
            assert hero["gender"] == gender and hero["skill"]["techniqueId"] == key
            assert options[key]["name"] in page.locator(selector("action", "skill")).inner_text()
            click(page, "actor", "hero")
            click(page, "action", "skill")
            click(page, "target", "e1")
            click(page, "actor", "ally")
            click(page, "action", "guard")
            after = request(page, "turn", action("go"))["battle"]
            ready(page)
            casts = [e for e in after["log"] if e["actor"] == "hero" and e["action"] == "skill"]
            assert any(options[key]["name"] in e["text"] for e in casts), casts
            assert after["units"][0]["mp"] == hero["mp"] - options[key]["mp"]
            if job == "ranger":
                snapshot(page, folder, "cast-" + gender)
            case["cast"] = options[key]["name"]
            cases.append(case)
            page.close()
            print(f'{job} {gender} OK', flush=True)

    # Reproduce v5 input without guessing the gender of an existing character.
    old = Browser(urlsplit(url).port)
    creds = old.join("old_" + secrets.token_hex(4), "靖川")
    page, initial = fresh(browser, url, creds, "login", errors)
    assert initial["gender"] is None
    page.locator(action("techniques")).click()
    check_book(page, initial)
    before = change(page, initial, "learn", "bastion")
    before = change(page, before, "equip", "bastion")
    snapshot(page, folder, "legacy")
    click(page, "chooseGender", "female")
    assert "女" in page.locator("#popup[open]").inner_text()
    picked = request(page, "gender", action("confirmGender"))["player"]
    assert picked["gender"] == "female"
    assert picked["techniques"]["revision"] == before["techniques"]["revision"] + 1
    for field in ("name", "job", "skill", "unique", "level", "xp", "inventory", "progress"):
        assert picked[field] == before[field], field
    assert picked["techniques"]["equipped"] == "bastion"
    check_book(page, picked)
    page.close()
    page, loaded = fresh(browser, url, creds, "login", errors)
    assert loaded["gender"] == "female" and loaded["techniques"] == picked["techniques"]
    page.locator(action("techniques")).click()
    check_book(page, loaded)
    page.close()
    assert not errors, errors
    return dict(cases=cases, legacy=dict(gender="female", retained="bastion", canChooseAgain=False),
                errors=errors)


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
                (args.proof / "gender.json").write_text(summary + "\n", "utf-8")
            print(summary)
        finally:
            browser.close()

"""Switch the two opt-in costumes in real fights. Uses temporary demo data."""
import argparse
import json
from pathlib import Path

from playwright.sync_api import sync_playwright
from browser_duel import ROOT, service, request, ready, register, action, capture, full_team


def run(browser, url, folder):
    page = browser.new_page(viewport=dict(width=390, height=844), locale='zh-CN')
    page.set_default_timeout(15000)
    errors, missing = [], []
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.on("response", lambda r: missing.append(r.url) if r.status>=400 else None)
    register(page, url, "costume", "vanguard", "云中客", errors)
    full_team(page)

    def costume():
        page.click(action("menu"))
        page.click(action("tryArt"))

    costume()
    request(page, "start", action("start"))
    ready(page)
    for w, h in ((390, 844), (320, 568), (844, 390), (1366, 820)):
        page.set_viewport_size(dict(width=w, height=h))
        page.wait_for_load_state("networkidle")
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
        for kind in ("zhaoyun", "yueying"):
            piece = page.locator(f".piece .illustration.{kind}.idle")
            assert piece.count() == 1 and piece.is_visible()
            assert "heroes.webp" in piece.evaluate("e=>getComputedStyle(e, '::before').backgroundImage")
        assert page.locator(".actions button").count() == 4
        capture(page, folder, f"preview-{w}")
    page.set_viewport_size(dict(width=390, height=844))
    page.click(action("actor")+'[data-value="ally2"]')
    assert page.locator(".actions button").count() == 3
    page.click(action("action")+'[data-value="skill"]')
    page.click(action("actor")+'[data-value="hero"]')
    page.click(action("action")+'[data-value="guard"]')
    page.evaluate("""() => {
        window.poses=[];
        const field=document.querySelector('.field');
        new MutationObserver(items=>{
            for(const {target} of items) {
                if(target.matches('.illustration.strike')) window.poses.push(target.className);
            }
        }).observe(field,{subtree:true,attributes:true,attributeFilter:['class']});
    }""")
    request(page, "turn", action("go"))
    page.wait_for_selector('#screen:not([aria-busy="true"])')
    poses = page.evaluate("window.poses")
    assert any('zhaoyun' in pose for pose in poses), poses
    costume()
    assert page.locator(".field .illustration").count() == 0
    assert not errors and not missing, (errors, missing)
    print(json.dumps({"poses": poses, "errors": errors, "missing": missing}))


if __name__ == "__main__":
    cli = argparse.ArgumentParser()
    cli.add_argument("--proof", type=Path)
    args = cli.parse_args()
    with service() as url, sync_playwright() as pw:
        chrome = ROOT/".cache"/"browser"/"chromium"
        browser = pw.chromium.launch(executable_path=str(chrome.resolve()) if chrome.exists() else None)
        try:
            run(browser, url, args.proof)
        finally:
            browser.close()

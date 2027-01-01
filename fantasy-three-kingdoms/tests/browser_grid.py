from browser_duel import ROOT, service, sync_playwright
import json

dest = ROOT/'.cache/deliver'
dest.mkdir(exist_ok=True, parents=True)
with service() as url,sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=str(ROOT/'.cache/browser/chromium'))
    for w,h in [(1400,900),(390,844),(320,568)]:
        page=browser.new_page(viewport=dict(width=w,height=h),locale='zh-CN')
        errors=[]
        page.on('pageerror',lambda e: errors.append(str(e)))
        page.on('response',lambda r: errors.append(r.url) if r.status>=400 else None)
        page.goto(url+'art-lab/index.html',wait_until='networkidle')
        page.click('#show-all')
        for pose in ('idle','portrait','strike'):
            page.click('[data-pose='+pose+']')
            page.wait_for_load_state('networkidle')
            assert page.locator('.cards>*').count()==len(json.loads((ROOT/'rules.json').read_text('utf8'))['deputies'])
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
            if w==1400:
                page.screenshot(path=dest/('Fantasy-Three-Kingdoms-v0.3.5-'+pose+'.png'),full_page=True)
        page.locator('.cards>button').first.click()
        page.wait_for_selector('#large.diaochan.strike')
        assert not errors,errors
        print(w,'passed',page.locator('#hero-name').inner_text())
        page.close()
    browser.close()

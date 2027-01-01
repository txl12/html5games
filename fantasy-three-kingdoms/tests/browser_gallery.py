from browser_duel import ROOT, service
from playwright.sync_api import sync_playwright
proof = ROOT / '.cache' / 'gallery-review'
proof.mkdir(exist_ok=True, parents=True)
chrome=ROOT/'.cache'/'browser'/'chromium'
with service() as url, sync_playwright() as p:
    browser = p.chromium.launch(executable_path=str(chrome) if chrome.exists() else None)
    print('Chromium',browser.version)
    for width,height in [(390,844),(1366,820),(320,568),(820,1180)]:
        page=browser.new_page(viewport={'width':width,'height':height},is_mobile=width<=820,has_touch=width<=820,device_scale_factor=1)
        errors=[]; urls={}
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.on('response',lambda r: urls.update({r.url.split("/")[-1]: r.status}))
        page.goto(url+'art-lab/index.html', wait_until='networkidle')
        assert urls.get('poses.css')==200 and urls.get('heroes.webp')==200 and urls.get('pass.webp')==200, urls
        for kind, name in [('zhaoyun','赵云'),('yueying','黄月英')]:
            page.locator(f'[data-pick={kind}]').click()
            for pose in ['idle','strike','portrait']:
                page.locator(f'[data-view={pose}]').click()
                assert name in page.locator('#large').get_attribute('aria-label')
                assert page.locator(f'#large.{kind}.{pose}').count()==1
                assert page.locator('button[aria-pressed=true]').count()==2
                assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
                assert page.locator('#large').evaluate("el => getComputedStyle(el,'::before').backgroundImage.includes('heroes.webp')")
                assert not errors, errors
                size=page.locator('.pair .sprite').first.bounding_box()['width']
                assert abs(size-min(.22*width,85.8))<.1, size
                if (width in (390,1366) and (pose != 'portrait' or width==390)) or pose=='strike' and kind=='yueying':
                    page.screenshot(path=str(proof/f'{width}-{kind}-{pose}.png'),full_page=True)
        print(width, 'height',page.evaluate('document.documentElement.scrollHeight'),'unit',size,'errors',errors, 'status',urls)
        page.close()
    browser.close()

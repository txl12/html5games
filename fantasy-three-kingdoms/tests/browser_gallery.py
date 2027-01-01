"""Exercise the complete gallery with the project server and an isolated test DB."""
from hashlib import sha256
import json

from browser_duel import ROOT, service
from playwright.sync_api import sync_playwright

PROOF = ROOT / '.cache' / 'gallery-review'
CHROME = ROOT / '.cache' / 'browser' / 'chromium'
HEROES = {
    'zhaoyun': ('赵云', 'heroes.webp', '安卓 2.6.9 转载'),
    'yueying': ('黄月英', 'heroes.webp', '静态画稿'),
    'machao': ('金马超', 'machao.webp', '神将候选'),
}
roster = json.loads((ROOT/'web/art-lab/roster.json').read_text(encoding='utf8'))
for key, r in roster['heroes'].items():
    HEROES[key] = r['name'], r['batch']+'.webp', '品阶待核'
SIZES = [(390, 844), (1366, 820), (320, 568), (820, 1180), (600, 820), (844, 390)]


def check_manifest():
    root = ROOT / 'web' / 'art-lab'
    manifest = json.loads((root / 'manifest.json').read_text(encoding='utf-8'))
    for item in manifest['files'] + manifest['sharedAssets']:
        data = (root / item['file']).read_bytes()
        assert len(data) == item['bytes'], item['file']
        assert sha256(data).hexdigest() == item['sha256'], item['file']


def exercise(page, url, width):
    errors = []
    urls = {}
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('response', lambda r: urls.update({r.url.split('/')[-1]: r.status}))
    page.goto(url + 'art-lab/index.html', wait_until='networkidle')
    # Slow devices can have an idle network before CSS images are scheduled.
    resources = ['index.html','art.css','poses.css','art.js','filters.js','roster.js','roster.css',
                 'heroes.webp','machao.webp','pass.webp'] + [k+'.webp' for k in roster['sheets']]
    page.wait_for_function("""names => {
      const paths = new Set(performance.getEntriesByType('resource').map(e=>new URL(e.name).pathname.split('/').at(-1)));
      return names.every(name=>paths.has(name));
    }""", arg=resources[1:])
    for name in resources:
        assert urls.get(name) == 200, urls
    assert page.locator('#machao-alpha feFuncA').count() == 1
    assert page.locator('[data-pick]').count() == len(HEROES)
    assert page.locator('[data-pick]').evaluate_all("""nodes => nodes.every(el => {
      const r = el.getBoundingClientRect();
      return r.left >= 0 && r.right <= innerWidth && r.height >= 44 && el.scrollWidth <= el.clientWidth;
    })""")
    for kind, (name, atlas, qualifier) in HEROES.items():
        page.locator(f'[data-pick={kind}]').click()
        assert page.locator('#hero-name').inner_text() == name
        assert qualifier in page.locator('#source-note').inner_text()
        if kind in ('machao', 'zhaoyun'):
            assert '当前品阶待核' in page.locator('#source-note').inner_text()
        for pose in ('idle', 'strike', 'portrait'):
            page.locator(f'[data-view={pose}]').click()
            assert name in page.locator('#large').get_attribute('aria-label')
            assert page.locator(f'#large.{kind}.{pose}').count() == 1
            assert page.locator('button[aria-pressed=true]').count() == 2
            assert page.locator(f'[data-current].{kind}').count() == 4
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
            assert page.locator('#large, [data-current]').evaluate_all("""(nodes, atlas) =>
              nodes.every(node => {
                const s = getComputedStyle(node, '::before');
                return s.backgroundImage.includes(atlas) &&
                  (atlas !== 'machao.webp' || s.filter.includes('machao-alpha'));
              })""", atlas)
            size = page.locator('.pair .sprite').first.bounding_box()['width']
            assert abs(size - min(.22 * width, 85.8)) < .1, size
            if (kind in ('machao','zhaoyun','yueying','diaochan','lvbu') and width in (390, 1366) and (pose != 'portrait' or width == 390)) or (
                    pose == 'strike' and kind in ('yueying', 'machao')):
                page.screenshot(path=PROOF / f'{width}-{kind}-{pose}.png', full_page=True)
    assert not errors, errors
    assert all(status < 400 for status in urls.values()), urls
    print(width, 'height', page.evaluate('document.documentElement.scrollHeight'),
          'unit', size, 'errors', errors, 'status', urls)


if __name__ == '__main__':
    check_manifest()
    PROOF.mkdir(exist_ok=True, parents=True)
    with service() as url, sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=str(CHROME) if CHROME.exists() else None)
        print('Chromium', browser.version)
        for width, height in SIZES:
            page = browser.new_page(viewport={'width': width, 'height': height},
                                    is_mobile=width <= 844, has_touch=width <= 844,
                                    device_scale_factor=1)
            exercise(page, url, width)
            page.close()
        browser.close()
    print(len(SIZES) * len(HEROES) * 3, 'gallery states passed')

"""Play the shipped web client against a temporary server. No production data."""
import argparse
import json
import secrets
from pathlib import Path
from playwright.sync_api import sync_playwright
from browser_duel import ROOT, service, request, ready, capture, action


def run(browser, url, folder):
    account, password = 'preview_' + secrets.token_hex(6), secrets.token_urlsafe(15)
    errors, missing = [], []

    def fresh():
        page = browser.new_page(viewport={'width':1366, 'height':820}, locale='zh-CN')
        page.set_default_timeout(9000)
        page.on('pageerror', lambda exc: errors.append(str(exc)))
        page.on('response', lambda r: missing.append(r.url) if r.status>=400 else None)
        page.goto(url)
        page.locator('#auth').wait_for()
        return page

    def submit(page, mode):
        if mode == 'login':
            page.locator(action('auth') + '[data-value=login]').click()
        page.fill('[name=account]', account)
        page.fill('[name=password]', password)
        return request(page, mode, '#auth button:not([type])')

    def snap(name, w=1366, h=820):
        p.set_viewport_size({'width':w,'height':h})
        p.evaluate('document.fonts.ready')
        p.wait_for_load_state('networkidle')
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
        capture(p, folder, name)

    p = fresh()
    snap('entrance')
    submit(p,'register')
    p.fill('input[name=name]', '林长风')
    snap('creation')
    request(p, 'create', '#create button:not([type])')
    p.wait_for_selector(action('start'))
    snap('camp')
    p.click(action('setup'))
    p.click(action('deputy')+'[data-value=zhaoyun]')
    p.click(action('formation')+'[data-value=wall]')
    snap('formation')
    request(p,'setup',action('saveSetup'))
    state=request(p,'start',action('start'))
    ready(p)
    snap('battle')
    snap('mobile',390,844)
    snap('small',320,568)
    snap('landscape',844,390)
    p.set_viewport_size({'width':390,'height':844})
    p.click(action('actor')+'[data-value=ally]')
    p.click(action('action')+'[data-value=guard]')
    p.click(action('actor')+'[data-value=hero]')
    p.click(action('target')+'[data-value=e2]')
    assert p.locator('.actions button').count()==4
    assert '被动无双' in p.locator('.passive').inner_text()
    for i in range(30):
        ready(p)
        if i==1:
            request(p,'logout',log_out(p))
            p.close()
            p=fresh()
            loaded=submit(p,'login')
            assert loaded['battle']==state['battle']
            ready(p)
            p.click(action('speed'))
        state=request(p,'turn',action('go'))
        if state['battle']['status']!='active':
            break
    p.wait_for_selector('.result')
    snap('victory')
    assert state['battle']['status']=='win', state['battle']['log']
    p.click(action('report'))
    p.click(action('verify'))
    p.wait_for_selector('button:has-text("回放一致")')
    snap('report')
    p.click(action('close'))
    p.click(action('camp'))
    p.click(action('train'))
    changed=request(p,'train',action('stat')+'[data-value=atk]')
    assert changed['player']['points']==2
    p.wait_for_selector('dialog:has-text("剩余 2 点")')
    snap('training')
    p.click(action('close'))
    request(p,'logout',log_out(p))
    p.close()
    p=fresh()
    recovered=submit(p,'login')
    assert recovered['player']==changed['player']
    assert recovered['battle']==changed['battle']
    p.click(action('train'))
    p.click(action('growth')+'[data-value=zhaoyun]')
    assert '综合' in p.inner_text('.rank-info')
    assert recovered['player']['ally']['distinction']['score']>0
    snap('deputy')
    p.click(action('close'))
    p.click(action('progress'))
    for tab,ops in [('mount',['驯服']),('stones',['装入槽1','注元','注元']),('gems',['镶嵌','淬炼']),('transfer',['转为文人'])]:
        p.click(action('progress')+'[data-value='+tab+']')
        for text in ops:
            page_action=p.locator(action('invest')).filter(has_text=text).first
            with p.expect_response('**/api/progress') as reply:
                page_action.click()
            assert reply.value.ok
            updated=reply.value.json()['player']
            p.wait_for_selector('#screen:not([aria-busy])',state='attached')
        snap(tab)
    assert updated['job']=='scholar' and updated['progress']['mount']==1
    assert updated['progress']['stones']['iron']['level']==2
    p.click(action('close'))
    request(p,'logout',log_out(p))
    p.close()
    p=fresh()
    restored=submit(p,'login')
    assert restored['player']==updated
    p.click(action('train'))
    p.click(action('max'))
    full=request(p,'maxLevel',action('maxConfirm'))
    assert full['player']['level']==full['catalog']['maxLevel']
    assert full['player']['unique']['level']==full['catalog']['maxSkill']
    p.wait_for_selector('#screen:not([aria-busy])',state='attached')
    snap('full-level')
    p.click(action('growth')+'[data-value=zhaoyun]')
    p.click('.rebirth summary')
    p.locator(action('rebirth')).first.click()
    after=request(p,'allyRebirth',action('rebirthConfirm'))
    assert after['player']['ally']['level']==1 and len(after['player']['ally']['history'])==1
    p.wait_for_selector('#screen:not([aria-busy])',state='attached')
    snap('rebirth')
    p.click(action('close'))
    p.click(action('setup'))
    p.click(action('deputy')+'[data-value=guanyu]')
    p.click(action('deputy')+'[data-value=yueying]')
    lineup=request(p,'setup',action('saveSetup'))
    assert len(lineup['player']['deputies'])==3
    final=request(p,'start',action('start'))
    assert len(final['battle']['units'])==8
    ready(p)
    assert final['battle']['units'][0]['atk']==full['player']['stats']['atk']
    snap('full-battle')
    snap('full-mobile',390,844)
    snap('full-small',320,568)
    snap('full-landscape',568,320)
    round2=request(p,'turn',action('go'))
    assert round2['battle']['log']
    assert not errors and not missing, (errors,missing)
    result={'rounds':state['battle']['round'],'result':state['battle']['status'],
            'passive':any(t['action']=='unique' for t in state['battle']['log']),
            'player':{k:recovered['player'][k] for k in ('name','wins','level','points')},
            'progress':updated['progress']['revision'],'testLevel':full['player']['level'],'clean_login_restored':True,'continued':True}
    print(json.dumps(result,ensure_ascii=False))
    if folder:
        (folder/'browser.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')


def log_out(page):
    page.click(action('menu'))
    return action('logout')


if __name__=='__main__':
    cli=argparse.ArgumentParser()
    cli.add_argument('--proof',type=Path)
    cli.add_argument('--chromium',type=Path)
    args=cli.parse_args()
    chrome=args.chromium or ROOT/'.cache'/'browser'/'chromium'
    with service() as url, sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=str(chrome.resolve()) if chrome.exists() else None)
        try:
            run(browser,url,args.proof)
        finally:
            browser.close()



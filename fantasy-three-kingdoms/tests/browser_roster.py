"""Exercise each new deputy via the real client on a fresh, isolated save."""
import argparse
import json
import secrets
from pathlib import Path
from unittest.mock import patch

from browser_duel import ROOT, action, service, request, ready
from browser_events import click, save_movie, compare
from playwright.sync_api import sync_playwright
from test_distinction import specimen


def watch(page):
    page.evaluate("""() => {
        window.changes={poses:[],marks:[]};
        new MutationObserver(entries=>{
          for (const {target, addedNodes} of entries) {
            if (target.matches('.unit.ally .illustration.strike'))
              changes.poses.push(target.className);
            for (const node of addedNodes)
              if (node.dataset?.sigil) changes.marks.push([node.dataset.sigil,node.dataset.technique]);
          }
        }).observe(document.querySelector('#screen'),{attributes:true,attributeFilter:['class'],subtree:true,childList:true});
    }""")


def visit(browser, url, errors, account, pwd, create=False):
    page = browser.new_page(viewport=dict(width=390,height=844),is_mobile=True,has_touch=True,locale='zh-CN')
    page.set_default_timeout(14000)
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.on('response',lambda r: errors.append(str(r.status)+r.url) if r.status>=400 else None)
    page.on('console',lambda m: errors.append(m.text) if m.type=='warning' and '中止' in m.text else None)
    page.goto(url)
    if not create:
        click(page, 'auth','login')
    page.fill('#auth input[name=account]',account)
    page.fill('#auth input[name=password]',pwd)
    data = request(page,'register' if create else 'login','#auth button:not([type])')
    if create:
        page.fill('#create input[name=name]','青岚')
        with patch('distinction.roll',side_effect=lambda:specimen(93,95)):
            data = request(page,'create','#create button:not([type])')
    return page,data


def start_movie(page):
    s = page.context.new_cdp_session(page)
    frames = []
    def frame(e):
        frames.append((e['metadata']['timestamp'],e['data']))
        s.send('Page.screencastFrameAck',{'sessionId':e['sessionId']})
    s.on('Page.screencastFrame',frame)
    s.send('Page.startScreencast',{'format':'jpeg','quality':92,'everyNthFrame':1})
    return s,frames


def trial(browser, url, folder, roster, record):
    errors, results = [], []
    account, pwd = "art_"+secrets.token_hex(5), secrets.token_urlsafe(16)
    page,data = visit(browser,url,errors,account,pwd,True)
    for key, row in roster.items():
        print('Starting',key,flush=True)
        page.click(action('setup'))
        click(page,'deputy',key)
        click(page,'rosterFilter','field')
        assert page.locator(action('deputy')).count()==1
        assert row['name'] in page.locator('.showcase h1').inner_text()
        click(page,'rosterFilter','all')
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        if key in record:
            page.wait_for_load_state('networkidle')
            page.screenshot(path=folder/(key+'-setup.png'),full_page=True)
        data = request(page,'setup',action('saveSetup'))
        assert data['player']['deputies']==[key]
        click(page,'stage','normal')
        with patch('server.secrets.randbits', return_value=184208):
            state = request(page,'start',action('start'))
        ready(page)
        ally = next(u for u in state['battle']['units'] if u['id']=='ally')
        assert ally['kind']==key and ally['skill']['techniqueId']==row['skill']
        click(page,'actor','ally')
        click(page,'action','skill')
        assert page.locator('.unit.ally .illustration.idle.'+key).count()==1
        page.wait_for_selector('.unit.ally .fx-breath',state='attached')
        if key in record:
            page.wait_for_load_state('networkidle')
            page.screenshot(path=folder/(key+'-ready.png'))
            session,frames = start_movie(page)
            page.wait_for_timeout(400)
        else:
            page.click(action('speed'))
        watch(page)
        first = request(page,'turn',action('go'))
        ready(page)
        b = first['battle']
        compare(page,b)
        changes = page.evaluate('window.changes')
        events = [e for e in b['log'] if e['action']=='skill' and e['actor']=='ally']
        assert events and events[0]['techniqueId']==row['skill'], b['log']
        assert any(key in pose for pose in changes['poses']), (key,changes)
        assert [row['sigil'],row['skill']] in changes['marks'], (key,changes,events)
        if key in record:
            page.wait_for_timeout(350)
            session.send('Page.stopScreencast')
            save_movie(frames,folder/(key+'.mp4'))
        page.click(action('menu'))
        request(page,'logout',action('logout'))
        page.context.close()
        page,restored = visit(browser,url,errors,account,pwd)
        ready(page)
        assert restored['player']['deputies']==[key]
        assert restored['battle']==b
        compare(page,b)
        page.click(action('menu'))
        page.click(action('confirmLeave'))
        request(page,'retreat',action('leave'))
        page.click(action('camp'))
        assert not errors, errors
        results.append(dict(id=key, batch=row['batch'], name=row['name'], skill=ally['skill']['name'],
                            event=events[0]['text'], changes=changes, restoredRound=b['round'],
                            matchAfterLogin=True, resourcesMatch=True, movieFrames=len(frames) if key in record else 0))
        (folder/'roster.json').write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
        print('PASS',key,events[0]['text'],changes['marks'],flush=True)
    print(len(results),'confirmed, errors:',errors)


if __name__=='__main__':
    p = argparse.ArgumentParser()
    p.add_argument('--proof',type=Path,default=ROOT/'.cache/roster35')
    p.add_argument('--record',nargs='*',default=['diaochan','lvbu','xiangyu','liubang','huangzhong'])
    p.add_argument('--batches',nargs='*',default=[])
    args = p.parse_args()
    roster = json.loads((ROOT/'web/art-lab/roster.json').read_text('utf8'))['heroes']
    if args.batches:
        roster = {k:r for k,r in roster.items() if r['batch'] in args.batches}
    assert roster
    args.proof.mkdir(exist_ok=True,parents=True)
    with service() as url,sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=str(ROOT/'.cache/browser/chromium'))
        trial(browser,url,args.proof,roster,args.record)
        browser.close()

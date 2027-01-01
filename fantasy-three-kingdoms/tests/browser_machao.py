from browser_duel import ROOT,action,register,service,request,ready
import json
from playwright.sync_api import sync_playwright
from browser_events import click, save_movie,compare
from unittest.mock import patch
from test_distinction import specimen
with service() as url,sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=str(ROOT/'.cache'/'browser'/'chromium'))
    page=browser.new_page(viewport=dict(width=390,height=844),is_mobile=True,has_touch=True,locale='zh-CN')
    page.set_default_timeout(45000)
    errors=[]
    page.on('pageerror',lambda err:errors.append(str(err)))
    with patch('distinction.roll',side_effect=lambda:specimen(93,95)):
        register(page,url,'visual','ranger','云川',errors)
    folder=ROOT/".cache"/"combat34"
    folder.mkdir(parents=True,exist_ok=True)
    page.click(action("techniques"))
    for op in ("learn","equip"):
        request(page,"technique",action(op)+'[data-value=blaze]')
    page.click("dialog "+action("close"))
    page.click(action("setup"))
    click(page,"deputy","machao")
    assert "神将候选" in page.locator(".tier-source").inner_text()
    page.wait_for_load_state("networkidle")
    page.screenshot(path=folder/"setup.png",full_page=True)
    request(page,"setup",action("saveSetup"))
    click(page,'stage','normal')
    with patch("server.secrets.randbits",return_value=184208):
        state=request(page,'start',action('start'))
    ready(page)
    page.wait_for_load_state('networkidle')
    click(page,'actor','ally')
    assert "超时自动" in page.locator("#round-time").inner_text()
    click(page,"target","e1")
    page.screenshot(path=folder/"ready.png")
    page.evaluate("""() => {
        window.poses=[];
        new MutationObserver(entries=>{
            for(const {target} of entries) if(target.matches('.illustration.strike')) window.poses.push(target.className)
        }).observe(document.querySelector('#screen'),{subtree:true,attributes:true,attributeFilter:['class']});
    }""")
    session=page.context.new_cdp_session(page)
    frames=[]
    def frame(e):
        frames.append((e['metadata']['timestamp'],e['data']))
        session.send('Page.screencastFrameAck',{'sessionId':e['sessionId']})
    session.on('Page.screencastFrame',frame)
    session.send('Page.startScreencast',{'format':'jpeg','quality':92,'everyNthFrame':1})
    page.wait_for_timeout(600)
    first=request(page,'turn',action('go'))
    ready(page)
    compare(page,first['battle'])
    click(page,'actor','hero')
    click(page,'action','medicine')
    click(page,'medicineTab','mp')
    click(page,'useItem','mp')
    click(page,'target','hero')
    click(page,'actor','ally')
    click(page,'action','attack')
    click(page,'actor','hero')
    second=request(page,'turn',action('go'))
    page.wait_for_selector('#screen:not([aria-busy])')
    compare(page,second['battle'])
    page.wait_for_timeout(400)
    session.send('Page.stopScreencast')
    dest=folder/'combat.mp4'
    save_movie(frames,dest)
    poses=page.evaluate("window.poses")
    result=dict(poses=poses,frames=len(frames),errors=errors,events=[e['text'] for e in second['battle']['log']])
    print(json.dumps(result,ensure_ascii=False),flush=True)
    assert not errors and all(any(k in pose for pose in poses) for k in ["machao"])
    assert any(e['action']=='medicine' and e.get('restored') for e in second['battle']['log'])
    assert {"cleave","blaze"} <= {e.get("techniqueId") for e in first["battle"]["log"]}
    (folder/"combat.json").write_text(json.dumps(result,ensure_ascii=False,indent=2)+"\n",encoding="utf8")
    browser.close()

"""Exercise real POST /turn playback, measure mobile emulation and capture a clip."""
import argparse
import base64
import json
import secrets
import statistics
import subprocess
import tempfile
from pathlib import Path
from unittest.mock import patch

from playwright.sync_api import sync_playwright
from browser_duel import ROOT, action, request, ready, service
from test_distinction import specimen


def click(page, name, value):
    page.click(action(name)+'[data-value="'+value+'"]')


def compare(page, battle):
    for u in battle['units']:
        sel = ".unit."+u['id']
        assert page.locator(sel+" .resources span").first.inner_text() == f"精 {u['mp']}/{u['maxMp']}"
        assert page.locator(sel+" .health small").inner_text() == f"{u['hp']}/{u['maxHp']}"
    assert not page.locator('.fx-trace').count()


def save_movie(frames, dest):
    assert len(frames) > 8
    with tempfile.TemporaryDirectory() as tmp:
        batch = []
        for index,(timestamp,data) in enumerate(frames):
            item = f"image-{index:05d}.jpg"
            (Path(tmp)/item).write_bytes(base64.b64decode(data))
            dt = frames[index+1][0]-timestamp if index+1<len(frames) else .45
            batch.extend([f"file {item}",f"duration {max(.001,dt):.6f}"])
        batch.append(batch[-2])
        (Path(tmp)/'clip.txt').write_text('\n'.join(batch)+'\n')
        subprocess.run(["ffmpeg","-loglevel","error","-y","-f","concat","-i","clip.txt",
                        "-vf","fps=25,format=yuv420p","-an","-threads","2","-c:v","libx264",
                        "-preset","fast","-crf","18","-movflags","+faststart",str(dest.resolve())],
                       check=True,cwd=tmp)

def capture(browser,url,folder,slow,movie):
    errors,frames=[],[]
    page=browser.new_page(viewport={"width":390,"height":844},is_mobile=True,has_touch=True,locale="zh-CN")
    page.set_default_timeout(26000)
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.on("console",lambda m:errors.append(m.text) if m.type=="warning" and "演出" in m.text else None)
    page.goto(url)
    page.fill("[name=account]", "stage_"+secrets.token_hex(6))
    page.fill("[name=password]", secrets.token_urlsafe(14))
    request(page,"register","#auth button:not([type])")
    page.fill("[name=name]", "凌霄")
    click(page,'job','ranger')
    click(page,'gender','male')
    with patch("distinction.roll",side_effect=lambda:specimen(93,95)):
        request(page,"create","#create button:not([type])")
    page.click(action("techniques"))
    for op in ("learn","equip"):
        request(page,"technique",action(op)+'[data-value=thunder]')
    page.click("dialog "+action("close"))
    page.click(action("setup"))
    click(page,'deputy','zhaoyun')
    request(page,'setup',action('saveSetup'))
    click(page,'stage','normal')
    with patch('server.secrets.randbits',return_value=184208):
        state=request(page,"start",action("start"))
    ready(page)
    page.wait_for_load_state("networkidle")
    assert page.locator(".field .fx-breath").count()>=4
    assert page.locator(".piece .illustration.zhaoyun").count()==1
    assert page.locator(".piece .captain").count()==1
    if slow==1:
        page.click(action("menu"))
        page.click(action("sound"))
        page.wait_for_selector("button:has-text('关闭战斗音效')")
        page.click("dialog "+action("close"))
    session=page.context.new_cdp_session(page)
    session.send('Emulation.setCPUThrottlingRate',{'rate':slow})
    if movie:
        def frame(ev):
            frames.append((ev["metadata"]["timestamp"],ev["data"]))
            session.send("Page.screencastFrameAck",{"sessionId":ev["sessionId"]})
        session.on("Page.screencastFrame",frame)
        session.send("Page.startScreencast",{"format":"jpeg","quality":92,"everyNthFrame":1})
        page.wait_for_timeout(650)
    page.evaluate("""()=>{
      const field=document.querySelector('.field');
      window.probe={ticks:[],hits:[],max:0};
      const frame=t=>{
        if(!field.isConnected)return;
        if(field.dataset.event)probe.ticks.push(t);
        probe.max=Math.max(probe.max,field.querySelectorAll('canvas').length);
        requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
      new MutationObserver(records=>{
        for(const change of records){
          if(change.attributeName!=='data-impact')continue;
          const readings=Object.fromEntries([...field.querySelectorAll('.unit')].map(u=>[u.dataset.value,[
            +u.querySelector('.health small').textContent.split('/')[0],
            +u.querySelector('.resources span').textContent.slice(2).split('/')[0]
          ]]));
          probe.hits.push({event:field.dataset.event,values:readings});
        }
      }).observe(field,{attributes:true,attributeFilter:['data-impact']});
    }""")
    result=request(page,'turn',action('go'))
    ready(page)
    if movie:
        page.wait_for_timeout(320)
        session.send("Page.stopScreencast")
        save_movie(frames,folder/"battle.mp4")
    probe=page.evaluate("probe")
    ticks=probe['ticks']
    deltas=[b-a for a,b in zip(ticks,ticks[1:])]
    assert ticks and probe['max']==1,probe
    events=result['battle']['log']
    assert [h['event'] for h in probe['hits']]==[e['action'] for e in events],(probe['hits'],events)
    for event,reading in zip(events,probe["hits"]):
        for key in ("actor","target"):
            if event[key] and key+'Hp' in event:
                assert reading["values"][event[key]]==[event[key+"Hp"],event[key+"Mp"]],(event,reading)
    compare(page,result["battle"])
    second=request(page,"turn",action("go"))
    page.wait_for_selector(action("skip"))
    # Do not include the Playwright round trip in click-to-repaint timing.
    page.evaluate("""()=>{
        const btn=document.querySelector('[data-do=skip]');
        btn.addEventListener('click',()=>{
            const start=performance.now();
            const screen=document.querySelector('#screen');
            const listener=new MutationObserver(()=>{
                if(screen.hasAttribute('aria-busy')||btn.isConnected)return;
                listener.disconnect();
                requestAnimationFrame(()=>window.skipLatency=performance.now()-start);
            });
            listener.observe(screen,{childList:true,attributes:true});
        },{capture:true,once:true});
    }""")
    page.click(action("skip"))
    page.wait_for_selector("#screen:not([aria-busy])")
    page.wait_for_function("Number.isFinite(window.skipLatency)")
    latency=page.evaluate("window.skipLatency")
    compare(page,second["battle"])
    assert latency<2000,latency
    page.emulate_media(reduced_motion="reduce")
    page.wait_for_selector('html[data-fx="off"]')
    if second["battle"]["status"]=="active":
        third=request(page,"turn",action("go"))
        page.wait_for_selector("#screen:not([aria-busy])")
        compare(page,third["battle"])
        assert not page.locator(".fx-breath").count()
    assert not errors,errors
    page.close()
    return dict(emulatedCPU=slow,framesRecorded=len(frames),events=[e['text'] for e in events],
                maxCanvas=probe['max'],displaySamples=len(ticks),medianFrameMs=round(statistics.median(deltas),2),
                p95FrameMs=round(sorted(deltas)[int(.95*len(deltas))],2),
                meanRafHz=round(len(deltas)*1000/sum(deltas),1),skipToNextMs=round(latency,1),
                serverMatches=True,errors=errors)

if __name__=="__main__":
    cli=argparse.ArgumentParser()
    cli.add_argument("--proof",type=Path,default=ROOT/".cache"/"events")
    cli.add_argument("--record",action="store_true")
    args=cli.parse_args()
    args.proof.mkdir(exist_ok=True,parents=True)
    chrome=ROOT/".cache"/"browser"/"chromium"
    with service() as url,sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=str(chrome) if chrome.exists() else None)
        try:
            data=[capture(browser,url,args.proof,i,args.record and ix==2) for ix,i in enumerate([1,4,1] if args.record else [1,4])]
            text=json.dumps(data,ensure_ascii=False,indent=2)
            print(text)
            (args.proof/'events.json').write_text(text+'\n',encoding='utf-8')
        finally:
            browser.close()

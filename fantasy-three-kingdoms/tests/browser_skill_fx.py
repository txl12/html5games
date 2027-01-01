"""Private Chromium regression for sixteen server skills and the private gallery."""
import argparse
import json
import os
from pathlib import Path
import secrets
from unittest.mock import patch

from playwright.sync_api import sync_playwright
from browser_duel import ROOT, action, ready, request, service
from browser_events import compare
from test_distinction import specimen
import techniques

# Probe real game.js playback, not a substitute renderer. The observer outlives
# the battlefield node so that cleanup after the final event is also checked.
WATCH = """()=>{
 const field=document.querySelector('.field');
 const stats=window.traces={hits:[],moves:[],limit:0};
 const observer=new MutationObserver(changes=>{
   for(const change of changes) {
     if(change.attributeName==='data-impact') stats.hits.push(Number(field.dataset.impact));
     for(const canvas of change.addedNodes) if(canvas.matches?.('.fx-trace')) {
       stats.limit=Math.max(stats.limit,field.querySelectorAll('.fx-trace').length);
       if(canvas.dataset.technique) {
         stats.moves.push({id:canvas.dataset.technique,at:+canvas.dataset.contact,phase:canvas.dataset.phase});
       }
     }
   }
 });
 observer.observe(field,{childList:true,attributes:true,attributeFilter:['data-impact']});
}"""

# Render probes use the same live field. Controlled RAF timestamps allow stable
# visual samples at three phases independently of machine speed or output DPR.
FRAME = """async ({id,mirror,low,legacy,preview,miss,abort})=>{
 const {fxEvent,fxPreview}=await import('./battle-fx.js');
 const source=document.querySelector(mirror?'.unit.e1':'.unit.hero');
 const dest=document.querySelector(mirror?'.unit.hero':'.unit.e1');
 const field=source.closest('.field'), info=document.documentElement.dataset;
 const original=info.fx, originalRAF=window.requestAnimationFrame;
 if(low)info.fx='low';
 const sourcePose=source.querySelector('.piece').style.translate;
 const controller=new AbortController();
 const start=performance.now();
 let next,hits=0;
 const samples=[];
 try {
   window.requestAnimationFrame=fn=>{next=fn;return 0};
   const opts={source,dest,ms:10000,signal:controller.signal};
   const play=preview ? fxPreview({...opts,id}) :
     fxEvent({...opts,event:{action:'skill',damage:miss?0:4,
                         ...(legacy ? {}:{techniqueId:id,miss})},
               actor:{skill:{techniqueId:legacy?id:'other'}},impact(){hits++}});
   const canvas=field.querySelector('.fx-trace');
   const tag=canvas?.dataset.technique;
   const contact=Number(canvas?.dataset.contact);
   if(!canvas || !tag) {
     controller.abort();
     await play;
     return {hits,tag:null};
   }
   const ctx=canvas.getContext('2d');
   const budget=canvas.width*canvas.height;
   for(const fraction of [contact*.76,contact+.08,contact+.22]){
     next(start+fraction*10000);
     const data=ctx.getImageData(0,0,canvas.width,canvas.height).data;
     let pixels=0,bright=0;
     for(let k=3;k<data.length;k+=4){
       if(data[k]>12)pixels++;
       if(data[k]>154)bright++;
     }
     samples.push({pixels,bright,hits});
     if(abort)break;
   }
   if(!abort)next(start+11000);
   controller.abort();
   await play;
   return {hits,tag,budget,contact,samples,
     cleaned:!field.querySelector('.fx-trace,.fx-acting,.strike') &&
       source.querySelector('.piece').style.translate===sourcePose};
 }finally{
   info.fx=original;controller.abort();window.requestAnimationFrame=originalRAF;
 }
}"""


def setup(browser, url, spec, size, errors):
    page = browser.new_page(viewport={"width": size[0], "height": size[1]}, locale="zh-CN")
    page.set_default_timeout(25000)
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("console", lambda m: errors.append(m.text) if "演出中止" in m.text else None)

    def post(path, data):
        response = page.request.post(url + "api/" + path, data=data)
        assert response.ok, (path, response.status)
        return response.json()

    post("register", dict(account="fx_" + secrets.token_hex(5), password=secrets.token_urlsafe(12)))
    with patch("distinction.roll", side_effect=lambda: specimen(93,95)):
        post("create", dict(name="观澜", job=spec["job"], deputy="guanyu", formation="wind",
                            gender="female" if spec["gender"] == "female" else "male"))
    for rev, task in enumerate(("learn", "equip")):
        post("technique", dict(op=task, id=spec["id"], revision=rev))
    with patch("server.secrets.randbits", return_value=13):
        initial = post("start", {"stage": "easy" if spec["id"] == "ruin" else "normal"})
    assert initial["battle"]["units"][0]["skill"]["techniqueId"] == spec["id"]
    page.goto(url)
    ready(page)
    return page


def picture(page, folder, key, event=None):
    """Freeze one frame of the recorded event; sketches never enter fxEvent."""
    if not folder:
        return
    page.evaluate("""async ({id,event})=>{
      const module=await import('./battle-fx.js');
      const source=document.querySelector('.unit.hero');
      const dest=document.querySelector('.unit.'+(event?.target||'e1'));
      const ctl=new AbortController(), original=window.requestAnimationFrame;
      const opts={source,dest,ms:10000,signal:ctl.signal};
      const start=performance.now();
      let frame;
      try{
        window.requestAnimationFrame=fn=>{frame=fn;return 0};
        const play=event?module.fxEvent({...opts,event,actor:{skill:{techniqueId:id}}}):
                         module.fxPreview({...opts,id});
        window.cleanup=()=>{ctl.abort();return play};
        const at=+document.querySelector('.fx-trace').dataset.contact;
        const phase=id==='ruin' ? .46 : .22;
        frame(start+10000*(at+(1-at)*phase));
      }finally{
        window.requestAnimationFrame=original;
      }
    }""", dict(id=key, event=event))
    try:
        suffix = "-" + event["phase"] if event and event.get("phase") else ""
        page.screenshot(path=folder / (key+suffix+".png"))
    finally:
        page.evaluate("cleanup()")


def trial(page, key, *, mirror=False, low=False, legacy=False, preview=False, miss=False, abort=False):
    result = page.evaluate(FRAME, dict(id=key, mirror=mirror, low=low, legacy=legacy,
                                       preview=preview, miss=miss, abort=abort))
    assert result["tag"] == key and result["cleaned"], (key, result)
    assert result["hits"] == (0 if preview else 1), (key, result)
    if low:
        assert result["budget"] <= 135000
    events = [s["hits"] for s in result["samples"]]
    assert events == ([0] if abort else [0,0,0] if preview else [0,1,1]), (key, result)
    if miss:
        assert result["samples"][2]["pixels"] < result["samples"][0]["pixels"], (key, result)
    elif not abort:
        assert result["samples"][1]["pixels"] > 15, (key, result)
    return result



def gallery(browser, url, folder):
    """Exercise the real skill-book entry, cancellation and mounted lance anchors."""
    page = browser.new_page(viewport={"width": 390, "height": 844})
    page.set_default_timeout(18000)
    errors, posts = [], []
    page.on("pageerror", lambda e: errors.append(str(e)))
    account = dict(account="stage_" + secrets.token_hex(6), password=secrets.token_urlsafe(16))
    assert page.request.post(url+"api/register", data=account).ok
    data = dict(name="试演", job="vanguard", deputy="machao", formation="wind", gender="male")
    assert page.request.post(url+"api/create", data=data).ok
    page.goto(url)
    page.click(action("techniques"))
    page.click(action("study"))
    stage = page.locator(".tech-stage")
    stage.wait_for()
    assert stage.locator(".hero .illustration.machao.idle").count() == 1
    before = page.request.get(url+"api/state").json()
    page.on("request", lambda r: posts.append(r.url) if r.method == "POST" else None)
    buttons = stage.locator(action("demo"))
    keys = buttons.evaluate_all("buttons=>buttons.map(b=>b.dataset.value)")
    assert set(keys) == set(techniques.ITEMS) | {"qi", "ruin", "shell", "step"}
    for key in keys:
        stage.locator(action("demo")+f'[data-value="{key}"]').first.click()
        stage.locator(f'.fx-trace[data-technique="{key}"]').wait_for()
        assert stage.locator(".fx-trace").count() == 1
    stage.locator(".hero .illustration.machao.strike").wait_for()
    if folder:
        page.screenshot(path=folder/"gallery.png")
    page.click(".tech-stage "+action("techniques"))
    page.locator(".discipline").wait_for()
    assert not page.locator(".fx-trace").count()
    assert not errors and not posts, (errors, posts)
    assert page.request.get(url+"api/state").json() == before
    with patch("server.secrets.randbits", return_value=13):
        assert page.request.post(url+"api/start", data={"stage": "normal"}).ok
    page.reload()
    ready(page)
    ally = page.locator(".unit.ally .fx-breath")
    assert ally.locator(".fx-silk").evaluate("el=>el.parentNode.getAttribute('transform')") == "translate(44.06 11.88)"
    assert ally.locator(".fx-light").evaluate("el=>el.parentNode.getAttribute('transform')") == "translate(94.75 3.45)"
    page.evaluate(WATCH)
    state = request(page, "turn", action("go"))
    ready(page)
    assert any(e.get("techniqueId") == "cleave" and e["actor"] == "ally" for e in state["battle"]["log"])
    assert page.evaluate("traces.moves.map(x=>x.id)") == ["cleave"]
    assert page.evaluate("traces.hits") == list(range(len(state["battle"]["log"])))
    compare(page, state["battle"])
    assert not errors, errors
    page.close()
    print("Gallery OK", len(keys), "buttons, Machao turn OK", flush=True)
    return dict(buttons=len(keys), postsDuringPreview=0, machao=True)


def wait_for_burst(page, state, folder):
    """No skill recast or auto attack. Both sides survive to the delayed effect."""
    for turn in (2, 3, 4):
        previous = len(state["battle"]["log"])
        for unit in state["battle"]["units"]:
            if unit["side"] == "us" and unit["hp"]:
                page.click(action("actor") + f'[data-value="{unit["id"]}"]')
                page.click(action("action") + '[data-value="guard"]')
        page.evaluate(WATCH)
        state = request(page, "turn", action("go"))
        ready(page)
        events = state["battle"]["log"][previous:]
        observed = page.evaluate("traces")
        assert observed["hits"] == list(range(len(events))), observed
        cast = [e for e in events if e.get("techniqueId") == "ruin"]
        assert len(cast) == (2 if turn == 4 else 0), events
        assert [m["phase"] for m in observed["moves"]] == ["burst"] * len(cast)
        compare(page, state["battle"])
    assert {e["target"] for e in cast} == {"e1", "e2"}
    assert all(e["phase"] == "burst" and e["damage"] > 0 for e in cast)
    picture(page, folder, "ruin", cast[0])
    return state


def run(browser, url, folder):
    errors, rows, studies = [], [], []
    demo = gallery(browser, url, folder)
    order = sorted(techniques.ITEMS.values(), key=lambda v: (v["id"] != "ruin", v["id"] not in {"qi", "step", "shell"}))
    for i, spec in enumerate(order):
        key = spec["id"]
        size = [(390, 844), (844, 390), (1280, 800)][i % 3]
        page = setup(browser, url, spec, size, errors)
        sample = trial(page, key, mirror=True, legacy=True)
        lite = trial(page, key, low=True)
        if key == "cleave":
            book = page.evaluate("async()=> (await import('./battle-fx.js')).fxStudies")
            assert [x["id"] for x in book] == ["qi", "ruin", "shell", "step"]
            hud = page.locator(".hud").all_text_contents()
            before = page.request.get(url + "api/state").json()
            for item in book:
                study = item["id"]
                trial(page, study, preview=True)
                studies.append(study)
            trial(page, key, abort=True)
            trial(page, key, miss=True)
            page.emulate_media(reduced_motion="reduce")
            silent = page.evaluate(FRAME, dict(id=key))
            assert silent == dict(tag=None, hits=1)
            page.emulate_media(reduced_motion="no-preference")
            assert page.locator(".hud").all_text_contents() == hud
            assert page.request.get(url + "api/state").json() == before

        page.click(action("action") + '[data-value="skill"]')
        if key == "ruin":
            page.click(action("actor") + '[data-value="ally"]')
            page.click(action("action") + '[data-value="guard"]')
        elif key in ("step", "qi", "shell"):
            page.click(action("unit") + '[data-value="ally"]')
        page.click(action("speed"))
        page.evaluate(WATCH)
        state = request(page, "turn", action("go"))
        ready(page)
        observed = page.evaluate("traces")
        events = state["battle"]["log"]
        cast = [e for e in events if e["actor"] == "hero" and e["action"] == "skill"]
        assert cast and all(spec["name"] in e["text"] for e in cast), cast
        if state["battle"].get("version", 0) >= 7:
            assert all(e["techniqueId"] == key and e["miss"] is False for e in cast), cast
        picture(page, folder, key, cast[0])
        assert observed["hits"] == list(range(len(events))), (observed, events)
        assert observed["limit"] == 1
        assert [m["id"] for m in observed["moves"]] == [key] * len(cast), observed
        compare(page, state["battle"])
        if key == "ruin":
            assert cast[0]["phase"] == observed["moves"][0]["phase"] == "charge"
            assert not cast[0]["damage"] and len(cast) == 1
            state = wait_for_burst(page, state, folder)
            events = state["battle"]["log"]
            cast = [e for e in events if e.get("techniqueId") == "ruin"]
        else:
            assert all(m["at"] == sample["contact"] for m in observed["moves"])
        if key in ("step", "qi", "shell"):
            assert cast[0]["target"] == "ally" and not cast[0]["damage"]
        assert not errors, errors
        rows.append(dict(key=key, viewport=size, contact=sample["contact"], hits=len(cast),
                         events=len(events), litePixels=lite["budget"],
                         samplePixels=sample["samples"][1]["pixels"]))
        print(key, "OK", len(cast), "skill records,", len(events), "events", flush=True)
        page.close()
    assert len({r["contact"] for r in rows}) == len(rows) == 16
    return dict(skills=rows, previews=studies, gallery=demo, errors=errors)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--proof", type=Path)
    parser.add_argument("--gallery", action="store_true")
    args = parser.parse_args()
    if args.proof:
        args.proof.mkdir(parents=True, exist_ok=True)
    local = ROOT / ".cache" / "browser" / "chromium"
    exe = os.getenv("CHROMIUM_PATH") or (str(local) if local.exists() else None)
    with service() as addr, sync_playwright() as pw:
        chromium = pw.chromium.launch(executable_path=exe)
        try:
            report = (gallery if args.gallery else run)(chromium, addr, args.proof)
            print(json.dumps(report, ensure_ascii=False))
            if args.proof:
                (args.proof / ("gallery.json" if args.gallery else "skill-fx.json")).write_text(
                    json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        finally:
            chromium.close()

"""Acceptance for path routing, isolated sessions and locked PvP over Uvicorn."""
import secrets
import socket
import tempfile
import threading
import time
from pathlib import Path

from browser_duel import ROOT, action
from playwright.sync_api import sync_playwright
from gateway import Game
import uvicorn


def test_gateway():
    with tempfile.TemporaryDirectory() as d, socket.socket() as sock, sync_playwright() as pw:
        sock.bind(('127.0.0.1',0))
        origin='http://127.0.0.1:'+str(sock.getsockname()[1])
        base=origin+'/fantasy-three-kingdoms/'
        app=Game(origin,Path(d)/'test.sqlite3',False)
        svc=uvicorn.Server(uvicorn.Config(app, lifespan="off", ws="none", log_level="warning"))
        worker=threading.Thread(target=svc.run, kwargs={'sockets':[sock]},daemon=True)
        worker.start()
        for _ in range(100):
            if svc.started:
                break
            time.sleep(.03)
        chrome=ROOT/'.cache'/'browser'/'chromium'
        browser=pw.chromium.launch(executable_path=str(chrome) if chrome.exists() else None)
        errors=[]
        try:
            a,b=[browser.new_page(reduced_motion='reduce') for _ in range(2)]
            for p,name in ((a,'故垒'),(b,'东篱')):
                p.set_default_timeout(10000)
                p.on('pageerror',lambda e:errors.append(str(e)))
                p.goto(base)
                p.fill('[name=account]','qa'+secrets.token_hex(5))
                p.fill('[name=password]',secrets.token_urlsafe(14))
                p.click('#auth button:not([type])')
                p.fill('[name=name]',name)
                p.click('#create button:not([type])')
                p.wait_for_selector(action('rooms'))
                assert p.request.get(base+'healthz').json()['status']=='ok'
                assert p.request.get(origin+'/api/state').status==404
                assert p.request.post(base+'api/maxLevel',data={},headers={'Origin':origin}).status==403
                assert p.request.post(base+'api/logout',data={},headers={'Origin':'https://wrong.invalid'}).status==403
                assert p.request.get(base+'api/state').json()['player']['name']==name
                assert p.context.cookies()[0]['path']=='/fantasy-three-kingdoms/'
                p.click(action('rooms'))
            a.click(action('roomCreate'))
            b.fill('[name=code]',a.inner_text('.waiting-card h1'))
            b.click('#join button:not([type])')
            a.click(action('go'))
            a.wait_for_selector('.pending')
            b.click(action('go'))
            for p in (a,b):
                p.wait_for_selector('h2:has-text("第 2 回合")')
            assert not errors,errors
            print('PASS path, health, 2 isolated browser registrations, disabled test tool, origin rejection, locked duel, round 2.')
        finally:
            browser.close()
            svc.should_exit=True
            worker.join(4)


if __name__=='__main__':
    test_gateway()

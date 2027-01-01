"""Unpack a trusted release, check hashes, start a new service and test its route."""
from contextlib import closing
from hashlib import sha256
from http.client import HTTPConnection
import json, os, secrets, socket, subprocess, sys, time
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile

with TemporaryDirectory() as d:
    root=Path(d)/'service'
    with ZipFile(sys.argv[1]) as z:
        assert not z.testzip()
        z.extractall(root)
    listed={}
    for line in (root/'SHA256SUMS').read_text().splitlines():
        checksum,name=line.split('  ',1)
        listed[name]=checksum
    actual={p.relative_to(root).as_posix():sha256(p.read_bytes()).hexdigest()
            for p in root.rglob('*') if p.is_file() and p.name!='SHA256SUMS'}
    assert actual==listed
    assert not any(x.startswith(('data/','tests/','proof/','docs/','.git')) for x in listed)
    with closing(socket.socket()) as sock:
        sock.bind(('127.0.0.1',0))
        port=sock.getsockname()[1]
    host='battle.example'
    prefix='/fantasy-three-kingdoms/'
    env=dict(os.environ,TK_ORIGIN='https://'+host,TK_PORT=str(port),
             TK_DATABASE=str(Path(d)/'data'/'game.sqlite3'), TK_TEST_TOOLS='0')
    proc=subprocess.Popen([sys.executable,'-B','gateway.py'],env=env,cwd=root)
    def visit(path,body=None,code=200,cookie='',domain=host):
        headers={'Host':domain,'Origin':'https://'+host,'Content-Type':'application/json','Cookie':cookie}
        with closing(HTTPConnection('127.0.0.1',port,timeout=3)) as conn:
            conn.request('GET' if body is None else 'POST',path,None if body is None else json.dumps(body),headers)
            resp=conn.getresponse()
            val=resp.read()
            assert resp.status==code,(path,resp.status)
            return val,resp.getheader('Set-Cookie')
    try:
        for _ in range(100):
            if proc.poll() is not None: raise RuntimeError('service exited early')
            try:
                health=json.loads(visit(prefix+'healthz')[0])
                break
            except ConnectionRefusedError:
                time.sleep(.05)
        else:
            raise RuntimeError('health check failed')
        assert health['status']=='ok'
        visit(prefix)
        for f in ("battle-fx.js","battle-fx.css","battle-sound.js"):
            assert sha256(visit(prefix+f)[0]).hexdigest()==listed["web/"+f]
        for f in ('pass.webp','portraits.webp','seal.svg','sprites.webp','leaders.webp'):
            assert sha256(visit(prefix+'assets/'+f)[0]).hexdigest()==listed['web/assets/'+f]
        for f in ("index.html", "art.css", "art.js", "poses.css", "heroes.webp", "machao.webp"):
            assert sha256(visit(prefix+"art-lab/"+f)[0]).hexdigest()==listed["web/art-lab/"+f]
        for name in listed:
            if name.startswith("web/art-lab/") and name.endswith((".js",".css",".webp")):
                assert sha256(visit(prefix+name[4:])[0]).hexdigest()==listed[name]
        assert health["rules"]==json.loads((root/"rules.json").read_bytes())["version"]
        visit('/three-kingdoms/',code=404)
        visit(prefix+'api/state',domain='wrong.example',code=403)
        visit(prefix+'server.py',code=404)
        state=json.loads(visit(prefix+'api/state')[0])
        assert state['catalog']['testTools'] is False
        _,cookie=visit(prefix+'api/register',dict(account='qa'+secrets.token_hex(5),password=secrets.token_urlsafe(16)))
        assert all(part in cookie for part in ('Secure','SameSite=Strict','Path='+prefix,'HttpOnly'))
        visit(prefix+'api/create',dict(name='晓月',job='vanguard',deputy='zhaoyun',formation='wind'),200,cookie.split(';')[0])
        visit(prefix+'api/maxLevel',{},403,cookie.split(';')[0])
        print('PASS',health,'verified files',len(actual),'origin and cookie policy, assets, registration, forbidden maxLevel, isolated route')
        stats=Path(f'/proc/{proc.pid}/status')
        if stats.exists():
            print(*(s for s in stats.read_text().splitlines() if s.startswith(('Threads:','VmRSS:','VmHWM:'))))
    finally:
        proc.terminate()
        proc.wait(timeout=10)

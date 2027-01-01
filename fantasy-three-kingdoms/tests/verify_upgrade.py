import contextlib, tempfile, subprocess, json, hashlib, zipfile, sys, shutil, sqlite3
from pathlib import Path
root=Path(__file__).resolve().parents[1]; releases=Path(sys.argv[1]).resolve()
sys.path.insert(0,str(root))
sys.path.insert(0,str(root/'tests'))
from test_game import Browser,commands
def digest(p): return hashlib.sha256(p.read_bytes()).hexdigest()
@contextlib.contextmanager
def run(folder,db):
 with subprocess.Popen([sys.executable,'-B','-X','utf8','server.py','--db',str(db),'--port','0'],cwd=folder,stdout=subprocess.PIPE,text=True) as server:
  try:
   addr=server.stdout.readline().strip(); assert addr.startswith('http://127.0.0.1:'),addr
   yield Browser(int(addr.rstrip('/').split(':')[-1]))
  finally:
   server.terminate();server.wait(timeout=10)
with tempfile.TemporaryDirectory() as tmp:
 work=Path(tmp); app={}
 for i in (1,2,3,4,5):
  app[i]=work/f'app{i}'
  z=releases/f'Fantasy-Three-Kingdoms-v0.3.{i}-server.zip'
  with zipfile.ZipFile(z) as a:
   for row in a.read('SHA256SUMS').decode().splitlines():
    h,k=row.split('  ',1)
    assert hashlib.sha256(a.read(k)).hexdigest()==h
    if i==5 and k!='RELEASE-COMMIT': assert (root/k).read_bytes()==a.read(k)
   a.extractall(app[i])
   print(i,digest(z),a.read('RELEASE-COMMIT').decode().strip())
 for i in (1,2,3,4):
  db=work/f'original{i}.sqlite'; pre=work/f'pre{i}';new=work/f'upgrade{i}.sqlite';roll=work/f'rollback{i}.sqlite'
  with run(app[i],db) as a:
   creds=a.join('SuitTest'+str(i),'雁门')
   battle=a.call('start',{'stage':'easy'})['battle'];state=a.call('turn',commands(battle))
   assert state['battle']['round']==2
   prior_session=a.cookie
  subprocess.run([sys.executable,'-B','backup_save.py','--db',str(db),'--folder',str(pre)],cwd=app[i],capture_output=True,check=True)
  snapshot,=pre.glob('*.sqlite3'); original=digest(snapshot);shutil.copyfile(snapshot,new)
  with run(app[5],new) as b:
   b.cookie=prior_session;assert b.call('state')['account'] is None
   data=b.call('login',creds)
   assert data['player']['gender']==None and data['battle']['id']==battle['id'] and data['battle']['round']==2
   assert len(data['player']['deputyData'])==20
   assert data['player']['deputies']==state['player']['deputies']
   assert all(data['player']['deputyData'][k]['level']==1 for k in set(data['player']['deputyData'])-state['player']['deputyData'].keys())
   while data['battle']['status']=='active':
    data=b.call('turn',commands(data['battle']))
   check=b.call('replay?id='+battle['id']);assert check['version']==i+3 and check['verified']
   data=b.call('gender',{'gender':'male'}); assert data['player']['gender']=='male'
   nxt=b.call('start',{'stage':'easy'})['battle']; assert nxt['version']==7
  with run(app[5],new) as b:
   data=b.call('login',creds);assert data['player']['gender']=='male' and data['battle']['id']==nxt['id']
  with contextlib.closing(sqlite3.connect(new)) as conn: assert conn.execute('PRAGMA integrity_check').fetchone()==('ok',)
  post=digest(new)
  shutil.copyfile(snapshot,roll)
  with run(app[i],roll) as c:
   assert c.call('login',creds)==state
   c.call('turn',commands(state['battle']))
  assert digest(snapshot)==original and digest(new)==post
  print(f'PASS v0.3.{i} rules {i+3} -> v0.3.5: pre-session stripped, round 2 continued, legacy replay verified, gender selected, rules 7 new battle, restart, integrity check, v0.3.{i} fresh rollback copy exact login state + next order, both snapshots unchanged')

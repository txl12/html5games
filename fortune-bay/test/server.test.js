import {test} from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {createServer} from 'node:http';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as sleep} from 'node:timers/promises';
import WebSocket from 'ws';
import {mount} from '../server.js';

async function start(folder=':memory:'){
  const http=createServer(),peers=new Set();
  mount(http,'/bay/',folder);
  http.listen(0,'127.0.0.1');await once(http,'listening');
  const host='127.0.0.1:'+http.address().port;
  async function connect(){
    const ws=new WebSocket('ws://'+host+'/bay/ws',{origin:'http://'+host});
    peers.add(ws);ws.once('close',()=>peers.delete(ws));
    const queue=[];
    let read=null;
    ws.on('message',raw=>{queue.push(JSON.parse(raw));read?.();});
    await once(ws,'open');
    return {
      send(type,args={}){ws.send(JSON.stringify({type,...args}));},
      next(type='room',check=()=>true){
        return new Promise((resolve,reject)=>{
          const timeout=setTimeout(()=>{read=null;reject(Error('Missing '+type+' reply'));},5000);
          read=()=>{
            while(queue.length){
              const msg=queue.shift();
              if(msg.type===type&&check(msg)){
                clearTimeout(timeout);read=null;resolve(msg);return;
              }
            }
          };
          read();
        });
      },
      async drop(){const done=once(ws,'close');ws.terminate();await done;}
    };
  }
  return {connect,async close(){
    const done=once(http,'close');
    for(const ws of peers)ws.terminate();
    http.close();await done;
  }};
}

test('one human, no bots, private dice state and a solo challenge restored after SQLite restart',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'fortune-bay-'));
  let srv;
  t.after(async()=>{await srv?.close();await rm(dir,{recursive:true,force:true});});
  srv=await start(dir);
  const a=await srv.connect();
  a.send('create',{name:'甲',config:{rounds:12,bots:0}});
  const {code,token}=await a.next();
  a.send('start');
  const first=await a.next();
  assert.equal(first.state.players.length,1);
  assert.equal(first.state.players[0].bot,false);
  assert.equal(first.state.rounds,12);assert.ok(first.state.goal>0);
  assert.ok(!('_rng' in first.state)&&!('_deck' in first.state));
  a.send('action',{rev:first.rev,a:'item',k:0});
  const ready=await a.next();
  a.send('action',{rev:ready.rev,a:'roll'});
  const rolled=await a.next();
  assert.equal(rolled.state.players[0].pos,6);
  await srv.close();srv=null;
  srv=await start(dir);
  const b=await srv.connect();
  b.send('resume',{code,token:'wrong'});
  assert.ok((await b.next('error')).text);
  b.send('resume',{code,token});
  const restored=await b.next();
  assert.deepEqual(restored.state,rolled.state);
  assert.equal(restored.rev,rolled.rev);assert.equal(restored.seat,0);
  b.send('action',{rev:restored.rev,a:'end'});
  assert.equal((await b.next()).state.round,2);
});

test('six humans override fill count, host-only start, no seventh player, no replay or wrong-seat actions',async t=>{
  const srv=await start();t.after(()=>srv.close());
  const host=await srv.connect();
  host.send('create',{name:'甲',config:{bots:5}});
  const first=await host.next();
  assert.match(first.code,/^[0-9]{4}$/);
  const code=first.code,guests=[],keys=[first.token];
  for(let i=1;i<6;i++){
    const p=await srv.connect();guests.push(p);
    p.send('join',{code,name:'玩家'+i});
    const r=await p.next();
    assert.equal(r.seat,i);assert.equal(r.host,0);
    assert.equal(r.config.bots,5-i);
    for(const key of keys)assert.ok(!JSON.stringify(r).includes(key));
    keys.push(r.token);
  }
  const extra=await srv.connect();extra.send('join',{code});
  assert.ok((await extra.next('error')).text);
  const other=guests[0];
  for(const type of ['config','start']){
    other.send(type,{config:{rounds:32}});
    assert.ok((await other.next('error')).text);
  }
  host.send('start');
  const r=await host.next('room',x=>!!x.state);
  assert.equal(r.state.rounds,20);assert.equal(r.state.players.length,6);
  assert.ok(r.state.players.every(p=>!p.bot));
  other.send('action',{a:'roll',rev:r.rev,i:0});
  assert.ok((await other.next('error')).text);
  host.send('action',{a:'item',k:0,rev:r.rev});
  const ready=await host.next();
  host.send('action',{a:'roll',rev:r.rev});
  assert.ok((await host.next('error')).text);
  await host.drop();
  const disconnected=await other.next('room',x=>x.host===1);
  assert.equal(disconnected.online[0],false);
  extra.send('join',{code});
  assert.ok((await extra.next('error')).text);
  extra.send('resume',{code,token:keys[0]});
  const recovered=await extra.next();
  assert.equal(recovered.host,0);assert.equal(recovered.seat,0);
  assert.deepEqual(recovered.state,ready.state);
  assert.ok(recovered.online.every(Boolean));
});

test('a lobby transfers ownership on departure and robots take actual server turns',async t=>{
  const srv=await start();t.after(()=>srv.close());
  const a=await srv.connect(),b=await srv.connect();
  a.send('create');const {code}=await a.next();
  b.send('join',{code,name:'乙'});await b.next();
  await a.drop();
  const lobby=await b.next();
  assert.equal(lobby.seat,lobby.host);assert.deepEqual(lobby.names,['乙']);
  b.send('start',{config:{speed:3,bots:99,difficulty:'expert'}});
  const first=await b.next();
  assert.equal(first.state.players.filter(p=>p.bot).length,5);
  assert.equal(first.state.goal,0);
  b.send('action',{a:'item',k:0,rev:first.rev});
  const ready=await b.next();
  b.send('action',{a:'roll',rev:ready.rev});
  const moved=await b.next();
  await sleep(moved.delay+40);
  b.send('action',{a:'end',rev:moved.rev});
  const bot=await b.next('room',r=>r.last?.auto&&r.last.a==='roll');
  assert.equal(bot.last.i,1);assert.equal(bot.state.move.i,1);
});

test('only a private seat ticket migrates an older save to a four-digit room for all returning players',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'fortune-legacy-'));
  let srv=await start(dir);
  t.after(async()=>{await srv?.close();await rm(dir,{recursive:true,force:true});});
  const a=await srv.connect(),b=await srv.connect();
  a.send('create');
  const {code,token}=await a.next();
  b.send('join',{code});
  const guest=await b.next();
  a.send('start');
  const initial=await a.next('room',msg=>!!msg.state);
  await srv.close();srv=null;
  const {DatabaseSync}=await import('node:sqlite');
  const db=new DatabaseSync(join(dir,'bay.sqlite'));
  const old='QW7X2';
  db.prepare("UPDATE matches SET code=?,body=json_set(body,'$.code',?) WHERE code=?").run(old,old,code);
  db.close();
  srv=await start(dir);
  const host=await srv.connect();
  host.send('join',{code:old,token});
  assert.ok((await host.next('error')).text);
  host.send('resume',{code:old,token:'invalid'});
  assert.ok((await host.next('error')).text);
  host.send('resume',{code:old,token});
  const restored=await host.next();
  assert.match(restored.code,/^[0-9]{4}$/);
  assert.deepEqual(restored.state,initial.state);
  await srv.close();srv=await start(dir);
  const mate=await srv.connect();
  mate.send('resume',{code:old,token:guest.token});
  const back=await mate.next();
  assert.equal(back.code,restored.code);
  assert.equal(back.seat,1);
});

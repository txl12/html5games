import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {setTimeout as sleep} from 'node:timers/promises';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import WebSocket from 'ws';
import {mount} from '../server.js';
import {companies,prizes} from '../public/rules.js';

async function room(t){
  const dir=await mkdtemp(join(tmpdir(),'fortune-exchange-'));
  let http,host;
  const sockets=[];
  async function open(){
    http=createServer();
    mount(http,'/bay/',dir);
    http.listen(0,'127.0.0.1');await once(http,'listening');
    host='127.0.0.1:'+http.address().port;
  }
  async function close(){
    if(!http)return;
    const closed=once(http,'close');
    sockets.splice(0).forEach(ws=>ws.terminate());
    http.close();await closed;http=null;
  }
  t.after(async()=>{
    await close();
    await rm(dir,{recursive:true,force:true});
  });
  await open();
  async function seat(){
    const ws=new WebSocket('ws://'+host+'/bay/ws',{origin:'http://'+host});
    sockets.push(ws);
    await once(ws,'open');
    return ws;
  }
  async function request(ws,msg,other=null){
    const peers=other?[ws,other]:[ws];
    const signal=AbortSignal.timeout(5000);
    const replies=peers.map(p=>once(p,'message',{signal}));
    ws.send(JSON.stringify(msg));
    const [r,mirror]=(await Promise.all(replies)).map(([b])=>JSON.parse(b));
    if(other){
      assert.equal(r.type,'room');
      assert.equal(r.rev,mirror.rev);
      assert.deepEqual(r.state,mirror.state);
    }
    return r;
  }
  return {dir,open,close,seat,request};
}

test('two connected seats see the same trading and carnival outcomes, including after restart',async t=>{
  const {seat,request,open,close}=await room(t);
  const a=await seat(),b=await seat();
  const {code,token:hostKey}=await request(a,{type:'create',config:{bots:0,speed:3}});
  const {token}=await request(b,{type:'join',code},a);
  let r=await request(a,{type:'start'},b);
  const order=(ws,a,k,partner)=>request(ws,{type:'action',rev:r.rev,a,k,price:0,index:-1},partner);
  assert.equal((await order(b,'spin')).type,'error');
  assert.equal((await order(b,'invest',2)).type,'error');
  r=await order(a,'invest',2,b);
  assert.equal(r.state.players[0].stocks[0].cost,companies[0].base*5);
  await sleep(r.delay+25);
  assert.equal((await order(a,'invest',3)).type,'error');
  r=await order(a,'spin',undefined,b);
  assert.equal(r.state.spin.i,0);
  assert.ok(prizes[r.state.spin.index]);
  assert.ok(!('_rng' in r.state));
  await sleep(r.delay+25);
  assert.equal((await order(a,'spin')).type,'error');
  const departure=once(a,'message',{signal:AbortSignal.timeout(5000)});
  b.terminate();await departure;
  const c=await seat();
  const resumed=await request(c,{type:'resume',code,token},a);
  assert.equal(resumed.seat,1);
  assert.deepEqual(resumed.state,r.state);
  // Finish both turns with the initial pilot card so the receipt includes
  // the first closing price, dividend and net worth sample.
  for(const [ws,other] of [[a,c],[c,a]]){
    if(ws===c){
      r=await order(ws,'invest',11,other);
      await sleep(r.delay+25);
    }
    r=await order(ws,'item',0,other);
    await sleep(r.delay+25);
    r=await order(ws,'roll',undefined,other);
    await sleep(r.delay+25);
    r=await order(ws,'end',undefined,other);
    await sleep(r.delay+25);
  }
  assert.equal(r.state.market.round,1);
  assert.equal(r.state.market.quotes[0].history.length,2);
  assert.equal(r.state.players[1].stocks[1].qty,3);
  assert.equal(r.state.players[0].dividends,r.state.players[0].stocks[0].qty*r.state.market.quotes[0].dividend);
  await close();await open();
  const owner=await seat(),mate=await seat();
  const first=await request(owner,{type:'resume',code,token:hostKey});
  assert.deepEqual(first.state,r.state);
  const second=await request(mate,{type:'resume',code,token},owner);
  assert.equal(second.rev,r.rev);
  assert.deepEqual(second.state,r.state);
  r=await order(owner,'divest',3,mate);
  assert.equal(r.state.players[0].stocks[0].qty,0);
});

test('the server prices item orders, rejects repeated and out-of-turn orders, and saves automatic cards',async t=>{
  const {seat,request,close,open}=await room(t);
  const a=await seat(),b=await seat();
  const {code,token}=await request(a,{type:'create',config:{edition:3,revision:4,timed:false,bots:0}});
  await request(b,{type:'join',code},a);
  const start=await request(a,{type:'start'},b);
  const sell={type:'action',a:'sellItem',k:2,rev:start.rev,price:99999};
  assert.equal((await request(b,sell)).type,'error');
  const sold=await request(a,sell,b);
  assert.equal(sold.state.players[0].cash,30800);
  assert.equal((await request(a,sell)).type,'error');
  const order={type:'action',a:'buyItem',k:4,rev:sold.rev,price:0};
  const bought=await request(a,order,b);
  assert.equal(bought.state.players[0].cash,28600);
  assert.deepEqual(bought.state.players[0].items,[0,4]);
  assert.equal((await request(a,{...order,rev:bought.rev})).type,'error');
  assert.equal((await request(a,{...order,rev:bought.rev,a:'item'})).type,'error');
  await close();await open();
  const restored=await request(await seat(),{type:'resume',code,token});
  assert.deepEqual(restored.state,bought.state);
});

test('targeted cards survive reconnection, reject tampered targets and settle a single roadblock on remote dice',async t=>{
 const {seat,request,open,close}=await room(t);
 const a=await seat(),b=await seat();
 const {code,token:hostKey}=await request(a,{type:'create',config:{edition:3,revision:4,mapSize:64,speed:3}});
 const {token}=await request(b,{type:'join',code},a);
 let r=await request(a,{type:'start'},b);
 const move=async (ws,other,a,k,target)=>{
  r=await request(ws,{type:'action',rev:r.rev,a,k,target},other);
  if(r.delay)await sleep(r.delay+50);
  return r.state;
 };
 const id=r.state.map.find(t=>t.kind==='land'&&t.id>=2&&t.id<12).id;
 await move(a,b,'buyItem',6);
 const badTarget={type:'action',rev:r.rev,a:'item',k:6,target:48};
 assert.equal((await request(a,badTarget)).type,'error');
 assert.equal((await request(b,{...badTarget,target:id})).type,'error');
 const placed=await move(a,b,'item',6,id);
 assert.deepEqual(placed.blocks,[{id,owner:0}]);assert.equal(r.last.target,id);
 const rolled=await move(a,b,'roll');
 assert.equal(rolled.move.barrier,undefined);
 await move(a,b,rolled.phase==='buy'?'skip':'end');
 await move(b,a,'buyItem',9);
 const locked=await move(b,a,'item',9,12);
 assert.equal(locked.players[1].remote,12);
 await close();await open();
 const c=await seat(),d=await seat();
 await request(c,{type:'resume',code,token:hostKey});
 r=await request(d,{type:'resume',code,token},c);
 assert.deepEqual(r.state,locked);
 const stopped=await move(d,c,'roll');
 assert.deepEqual(stopped.dice,[6,6]);
 assert.equal(stopped.move.steps,id);
 assert.deepEqual(stopped.move.barrier,{id,owner:0});
 assert.equal(stopped.phase,'buy');assert.deepEqual(stopped.blocks,[]);
});

test('a pre-market SQLite save keeps its property and turn and receives a single opening ticket',async t=>{
  const {dir,seat,request,open,close}=await room(t);
  const a=await seat();
  const {code,token}=await request(a,{type:'create',config:{bots:0,speed:3}});
  await request(a,{type:'start'});
  await close();
  // Only the test fixture database under the newly created temp directory
  // is rewritten. Preserve the actual room keys and original PRNG fields.
  const db=new DatabaseSync(join(dir,'bay.sqlite'));
  try{
    const row=JSON.parse(db.prepare('SELECT body FROM matches WHERE code=?').get(code).body);
    const s=row.state,p=s.players[0];
    delete s.spin;delete s.market;delete s.used.stock;delete s.used.spin;
    for(const k of ['stocks','tickets','realized','dividends'])delete p[k];
    p.cash=1600;p.pos=1;s.lots[1]={owner:0,level:1};
    s.round=2;s.history=[[1800],[1800]];s.goal=5500;
    db.prepare('UPDATE matches SET body=? WHERE code=?').run(JSON.stringify(row),code);
  }finally{db.close();}
  await open();
  const b=await seat();
  const old=await request(b,{type:'resume',code,token});
  assert.equal(old.state.market.round,1);
  assert.equal(old.state.goal,5500);
  assert.deepEqual(old.state.history,[[1800],[1800]]);
  assert.deepEqual(old.state.lots[1],{owner:0,level:1});
  assert.equal(old.state.players[0].cash,1600);
  assert.equal(old.state.players[0].tickets,1);
  const spun=await request(b,{type:'action',a:'spin',rev:old.rev});
  assert.equal(spun.state.players[0].tickets,0);
  await close();await open();
  const restored=await request(await seat(),{type:'resume',code,token});
  assert.deepEqual(restored.state,spun.state);
  const replay=await request(await seat(),{type:'join',code});
  assert.equal(replay.type,'error');
});

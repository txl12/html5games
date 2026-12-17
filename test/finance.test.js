import {test} from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdtemp,rm} from 'node:fs/promises';
import {createServer} from 'node:http';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import WebSocket from 'ws';
import {mount} from '../server.js';
import {
  create,apply,actor,botMove,choices,tilesFor,hydrate,worth,value,rent,upgradeCost,
  tradeQty,orderKey,stockValue
} from '../public/rules.js';

const game=(n=2,cfg={})=>create(Array.from({length:n},(_,i)=>({name:'会员'+i,model:i?undefined:5})),
  {seed:792,edition:3,...cfg});
function play(s,a,k){
  assert.ok(apply(s,actor(s),{a,k}),a+' in '+s.phase);
}
function deny(s,i,m){
  const before=structuredClone(s);
  assert.equal(apply(s,i,m),false);
  assert.deepEqual(s,before);
}
const index=(s,kind)=>s.map.find(t=>t.kind===kind).id;
const plain=s=>s.map.find(t=>t.kind==='land'&&t.id>=6&&t.id<s.map.length/2).id;
function aim(s,id){
  const p=s.players[s.turn],n=s.map.length;
  p.compass=true;p.pos=(id-p.direction*6+n)%n;
}
function land(s,kind){
  const id=typeof kind==='number'?kind:index(s,kind);
  aim(s,id);play(s,'roll');
  assert.equal(s.move.to,id);
}

test('a seeded atlas belongs to its save, while legacy games retain their original state shape',()=>{
  const a=game();
  assert.equal(a.edition,3);assert.equal(a.map.length,64);
  assert.equal(a.ceiling,30000);assert.equal(a.floor,-1500);
  assert.equal(a.survival,false);
  assert.deepEqual(a.players.map(p=>p.model),[5,1]);
  assert.deepEqual(game().map,a.map);
  assert.notDeepEqual(game(2,{seed:793}).map,a.map);
  for(const mapSize of [32,56,64]){
    const s=game(3,{mapSize,seed:10+mapSize});
    const loaded=JSON.parse(JSON.stringify(s));
    assert.equal(hydrate(loaded),loaded);
    assert.deepEqual(loaded,s);
    assert.equal(tilesFor(loaded),loaded.map);
    assert.equal(s.map.length,mapSize);
    const lands=s.map.filter(t=>t.kind==='land');
    assert.equal(new Set(lands.map(t=>t.group)).size,8);
    assert.equal(lands.length,({32:20,56:40,64:44})[mapSize]);
    assert.equal(index(s,'bank'),mapSize/2);
    assert.equal(index(s,'start'),0);
    for(const kind of ['theft','hospital','jail','reverse'])assert.ok(index(s,kind)>0);
    if(mapSize===64)continue;
    const old=game(1,{edition:undefined,mapSize,survival:true});
    const restored=hydrate(JSON.parse(JSON.stringify(old)));
    for(const field of ['edition','map','survival','floor','ceiling'])assert.ok(!(field in restored));
    assert.equal(restored.players[0].direction,undefined);
    assert.deepEqual(restored,old);
  }
  const b=game(2,{floor:2000,ceiling:20});
  assert.equal(b.floor,1799);assert.equal(b.ceiling,1801);
});

test('pre-region saves retain their own names, prices, holdings and next action on every route',()=>{
  for(const mapSize of [32,56,64]){
    const s=game(2,{mapSize}),id=plain(s);
    for(const tile of s.map)delete tile.region;
    Object.assign(s.map[id],{name:'武汉',grade:'省会',tier:3,price:650});
    s.lots[id]={owner:1,level:2};
    s.players[1].stocks[0]={qty:5,cost:260};
    aim(s,id);
    const saved=JSON.parse(JSON.stringify(s)),restored=hydrate(saved);
    assert.deepEqual(restored,s);
    const due=rent(restored,id),before=worth(restored,1);
    play(restored,'roll');
    assert.equal(worth(restored,1),before+due);
    assert.equal(tilesFor(restored)[id].name,'武汉');
    assert.equal(restored.map[id].region,undefined);
    assert.ok(restored.message.includes(String(due)));
  }
});

test('six deeds in a shuffled district support a sixth offer, premium and full-group rent',()=>{
  const s=game(),a=s.players[0];
  const group=s.map.find(t=>t.kind==='land').group;
  const district=s.map.filter(t=>t.group===group);
  assert.equal(district.length,6);
  for(const {id} of district)s.lots[id]={owner:0,level:1};
  const {id,price}=district.at(-1);
  s.lots[id].owner=1;
  const before=a.cash;
  play(s,'offer',id);
  assert.equal(s.offer.price,Math.ceil(value(s,id)*1.75/5)*5);
  const offer=s.offer.price;
  deny(s,0,{a:'accept'});play(s,'accept');
  assert.equal(a.cash,before-offer);
  assert.equal(rent(s,id),Math.round(.24*price*2.45));
  assert.equal(rent(hydrate(structuredClone(s)),id),rent(s,id));
});

test('turning around preserves the movement direction and alternates start/bank grants on every map',()=>{
  for(const mapSize of [32,56,64]){
    const s=game(1,{mapSize}),p=s.players[0];
    land(s,'reverse');assert.equal(p.direction,-1);assert.equal(s.move.direction,1);play(s,'end');
    p.lastPort=-1;
    const cash=p.cash,tickets=p.tickets;
    land(s,'start');assert.equal(s.move.direction,-1);assert.equal(s.move.from,6);
    assert.equal(p.cash,cash+460);assert.equal(p.tickets,tickets+1);play(s,'end');
    land(s,'start');assert.equal(p.cash,cash+460);assert.equal(p.tickets,tickets+1);play(s,'end');
    land(s,'bank');assert.equal(p.cash,cash+460+320+180);assert.equal(p.tickets,tickets+2);play(s,'end');
    land(s,'start');assert.equal(p.cash,cash+2*460+320+180);assert.equal(p.tickets,tickets+3);play(s,'end');
    land(s,'reverse');assert.equal(s.move.direction,-1);assert.equal(p.direction,1);
  }
});

test('hospital and jail consume exact turns including rounds when every seat is absent',()=>{
  for(const [kind,n] of [['hospital',1],['jail',2]]){
    const s=game(1),p=s.players[0];
    land(s,kind);
    assert.equal(p.skip,n);assert.ok(p.status);
    play(s,'end');
    assert.equal(s.round,n+2);assert.equal(s.market.round,n+1);
    assert.equal(s.history.length,n+2);assert.equal(s.phase,'roll');
    assert.equal(p.skip,0);assert.equal(p.status,'');
  }
  const s=game(3,{timed:true});
  for(let i=0;i<3;i++){
    assert.equal(actor(s),i);
    land(s,i===1?'hospital':'jail');play(s,'end');
  }
  assert.equal(s.round,3);assert.equal(actor(s),1);
  assert.deepEqual(s.players.map(p=>p.skip),[0,0,1]);
  s.remainingMs=0;
  land(s,'jail');play(s,'end');
  assert.equal(s.phase,'over');assert.equal(s.market.round,3);
  assert.equal(s.history.length,4);
});

test('unavoidable expenses overdraw immediately, compound after closing, and allow recovery',()=>{
  const s=game(),[a,b]=s.players;
  a.cash=119;a.shield=true;
  const id=index(s,'theft');
  a.lastPort=id<6?0:s.map.length/2;
  land(s,id);
  assert.equal(a.cash,-101);assert.equal(a.shield,true);
  assert.equal(s.phase,'end');assert.equal(s.debt,null);
  deny(s,0,{a:'bankrupt'});
  play(s,'end');assert.equal(a.interestPaid,0);
  land(s,'hospital');play(s,'end');
  assert.equal(a.cash,-105);assert.equal(a.interestPaid,4);
  assert.ok(s.log.some(l=>l.includes('透支利息')));
  const lot=plain(s);s.lots[lot]={owner:0,level:1};
  play(s,'sell',lot);
  assert.ok(a.cash>=0);assert.equal(a.interestPaid,4);
  a.cash=0;a.shield=false;
  s.lots[lot]={owner:1,level:3};
  const due=rent(s,lot),old=b.cash;
  land(s,lot);
  assert.equal(a.cash,-due);assert.equal(b.cash,old+due);
  assert.equal(s.debt,null);assert.equal(s.phase,'end');
});

test('a long overdraft charges rounded compound interest exactly once per completed round',()=>{
  const s=game(1,{survival:true,floor:-99999}),p=s.players[0],id=plain(s);
  let expected=p.cash=-150;
  while(expected>s.floor){
    land(s,id);play(s,'end');
    expected-=Math.ceil(-expected*3/100);
    assert.equal(p.cash,expected);
    assert.equal(p.interestPaid,-150-expected);
    assert.ok(s.round<300);
  }
  assert.ok(s.round>200);assert.equal(s.market.round,s.round);
  assert.equal(s.history.length,s.round+1);
  assert.equal(p.out,true);assert.equal(s.phase,'over');assert.equal(s.winner,-1);
});

test('positive thresholds block unsafe spending, including malicious prices and custom stock quantities',()=>{
  const s=game(2,{floor:390}),[p]=s.players,id=plain(s);
  p.cash=s.floor+s.map[id].price;
  land(s,id);
  assert.equal(s.phase,'end');deny(s,0,{a:'buy',price:0});
  play(s,'end');land(s,'hospital');play(s,'end');
  s.lots[id]={owner:0,level:1};
  p.cash=s.floor+upgradeCost(s,id);
  deny(s,0,{a:'upgrade',k:id,cost:0});
  s.lots[id].owner=1;
  p.cash=s.floor+Math.ceil(value(s,id)*1.25/5)*5;
  deny(s,0,{a:'offer',k:id,price:0});
  p.cash++;play(s,'offer',id);
  p.cash--;deny(s,1,{a:'accept'});
  play(s,'reject');
  const key=orderKey(7,7),price=s.market.quotes[7].price;
  p.cash=s.floor+7*price;
  assert.equal(tradeQty(s,'invest',key),0);
  for(const k of [key,String(key),key+.1,-1,109,Number.MAX_SAFE_INTEGER]){
    deny(s,0,{a:'invest',k,qty:1,price:0});
  }
  p.cash++;
  deny(s,1,{a:'invest',k:key});
  play(s,'invest',key);
  assert.equal(p.cash,s.floor+1);assert.equal(p.stocks[7].qty,7);
  deny(s,0,{a:'divest',k:key});
  assert.equal(p.out,false);
});

test('bankruptcy on a roll immediately liquidates deeds and shares in every mode',()=>{
  for(const cfg of [{timed:true},{survival:true},{rounds:12}])for(const n of [1,2,3]){
    const s=game(n,cfg),p=s.players[0],id=index(s,'theft');
    s.lots[plain(s)]={owner:0,level:2};
    p.stocks[1]={qty:4,cost:320};
    p.cash=s.floor+220;p.lastPort=id<6?0:s.map.length/2;
    land(s,id);
    assert.equal(p.cash,s.floor);assert.ok(p.out);
    assert.equal(stockValue(s,0),0);assert.equal(p.stocks[1].cost,0);
    assert.equal(s.lots.some(l=>l.owner===0),false);
    assert.equal(p.restarts,0);assert.equal(s.debt,null);
    assert.equal(actor(s),n===3?1:-1);
    deny(s,0,{a:'roll'});
    if(n===3){assert.equal(s.phase,'roll');continue;}
    assert.equal(s.phase,'over');assert.equal(s.winner,n===2?1:-1);
    assert.equal(s.market.round,0);
    assert.equal(s.history.at(-1)[0],s.floor);
  }
});

test('the survival ceiling triggers on a rent receipt or solo reward and does not apply in timed or round play',()=>{
  const s=game(2,{survival:true,ceiling:3000}),id=plain(s);
  s.lots[id]={owner:1,level:1};
  s.players[1].cash=s.ceiling-value(s,id)-rent(s,id);
  land(s,id);
  assert.equal(s.phase,'over');assert.equal(s.winner,1);
  assert.equal(worth(s,1),3000);assert.equal(s.market.round,0);
  for(const cfg of [{survival:true,timed:true},{timed:true},{rounds:12}]){
    const a=game(1,{ceiling:1900,...cfg});
    a.players[0].items.push(3);play(a,'item',3);
    if(cfg.survival){
      assert.equal(a.timed,false);assert.equal(a.goal,1900);
      assert.equal(a.phase,'over');assert.equal(a.winner,0);
    }else assert.equal(a.phase,'roll');
  }
});

test('AI reaches the survival target beyond the usual turn limit and every action survives a reload',()=>{
  for(const n of [1,2,6]){
    const s=game(n,{survival:true,rounds:12,difficulty:'expert'});
    let moves=0;
    while(s.phase!=='over'){
      const i=actor(s),m=botMove(s);
      assert.ok(!s.players[i].out);
      if(moves%60===0){
        const copy=hydrate(JSON.parse(JSON.stringify(s)));
        assert.deepEqual(botMove(copy),m);
        assert.deepEqual(copy,s);
      }
      assert.ok(apply(s,i,m));assert.equal(s.debt,null);
      assert.ok(++moves<6000);
    }
    assert.ok(s.round>12);
    assert.ok(s.winner>=0);
    assert.ok(worth(s,s.winner)>=s.ceiling||s.players.filter(p=>!p.out).length===1);
    assert.deepEqual(s.history.at(-1),s.players.map((_,i)=>worth(s,i)));
    assert.deepEqual(choices(s),[]);
  }
});

test('two WebSocket seats see a restored reverse roll, insolvency and a matching final receipt',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'fortune-finance-')),peers=[];
  let server;
  async function open(){
    server=createServer();mount(server,'/bay/',dir);
    server.listen(0,'127.0.0.1');await once(server,'listening');
  }
  async function stop(){
    if(!server)return;
    const close=once(server,'close');
    peers.splice(0).forEach(ws=>ws.terminate());
    server.close();await close;server=null;
  }
  t.after(async()=>{await stop();await rm(dir,{recursive:true,force:true});});
  async function seat(){
    const ws=new WebSocket('ws://127.0.0.1:'+server.address().port+'/bay/ws');
    peers.push(ws);await once(ws,'open');
    return ws;
  }
  async function request(ws,body,other){
    const signal=AbortSignal.timeout(5000);
    const replies=[ws,other].filter(Boolean).map(p=>once(p,'message',{signal}));
    ws.send(JSON.stringify(body));
    const [r,b]=(await Promise.all(replies)).map(([bytes])=>JSON.parse(bytes));
    if(b){assert.equal(r.rev,b.rev);assert.deepEqual(r.state,b.state);}
    return r;
  }
  await open();
  const a=await seat(),b=await seat();
  const {code,token:owner}=await request(a,{type:'create',config:{bots:0,edition:3,floor:400,survival:true}});
  const {token:guest}=await request(b,{type:'join',code},a);
  const initial=await request(a,{type:'start'},b);
  assert.equal(initial.state.map.length,64);assert.equal(initial.state.floor,400);
  assert.equal(initial.state.survival,true);
  assert.ok(!('_rng' in initial.state));
  await stop();

  // Force the next roll in this throwaway SQLite match to hit a known stop.
  const db=new DatabaseSync(join(dir,'bay.sqlite'));
  try{
    const row=JSON.parse(db.prepare('SELECT body FROM matches WHERE code=?').get(code).body);
    const s=row.state,p=s.players[0],id=index(s,'theft');
    p.direction=-1;p.cash=s.floor+220;
    p.lastPort=id>=s.map.length-6?0:s.map.length/2;
    aim(s,id);
    db.prepare('UPDATE matches SET body=? WHERE code=?').run(JSON.stringify(row),code);
  }finally{db.close();}
  await open();
  const host=await seat(),peer=await seat();
  const r=await request(host,{type:'resume',code,token:owner});
  await request(peer,{type:'resume',code,token:guest},host);
  assert.deepEqual(r.state.map,initial.state.map);
  const roll={type:'action',a:'roll',rev:r.rev,cash:10000};
  assert.equal((await request(peer,roll)).type,'error');
  const receipt=await request(host,roll,peer);
  assert.equal(receipt.state.move.direction,-1);
  assert.equal(receipt.state.players[0].cash,400);
  assert.equal(receipt.state.phase,'over');assert.equal(receipt.state.winner,1);
  await stop();await open();
  const restored=await request(await seat(),{type:'resume',code,token:guest});
  assert.deepEqual(restored.state,receipt.state);
});

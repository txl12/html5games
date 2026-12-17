import {test} from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {createServer} from 'node:http';
import {mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import WebSocket from 'ws';
import {mount} from '../server.js';
import {create,hydrate,choices,apply,companiesFor,tradeQty,orderKey,orderCompany,stockValue,validOrder} from '../public/rules.js';
import {closeMarket,tradeLimit} from '../public/market.js';

const game=(config={})=>create([{name:'帆'},{name:'风'}],{edition:3,seed:182,mapSize:64,...config});
const place=(s,a,j,n)=>apply(s,0,{a,k:orderKey(j,n)});
function reject(s,a,k,i=0){
 const old=structuredClone(s);
 assert.equal(apply(s,i,{a,k}),false);
 assert.deepEqual(s,old);
}

test('all three maps list one company per district and preserve quotes, holdings and dividends',()=>{
 for(const mapSize of [32,56,64]){
  const s=game({mapSize}),listed=companiesFor(s);
  assert.equal(listed.length,8);
  assert.deepEqual(new Set(listed.flatMap(c=>c.groups)),new Set(s.map.filter(t=>t.group).map(t=>t.group)));
  assert.equal(s.market.quotes.length,8);
  assert.ok(place(s,'invest',7,12));
  s.round=8;
  closeMarket(s,s.map,()=>0,()=>{});
  assert.equal(s.players[0].dividends,12*listed[7].yieldBase);
  assert.equal(s.market.quotes[7].dividend,listed[7].yieldBase);
  const saved=JSON.parse(JSON.stringify(s));
  assert.deepEqual(hydrate(structuredClone(saved)),saved);
 }
});

test('exact orders above 50 in timed matches consume one trade, conserve basis and do not allocate per share',()=>{
 const s=game({timed:true}),p=s.players[0],h=p.stocks[4],price=s.market.quotes[4].price;
 assert.equal(tradeLimit(s,'invest',4),Math.floor(p.cash/price));
 assert.ok(place(s,'invest',4,57));
 assert.deepEqual(h,{qty:57,cost:57*price});
 assert.equal(p.cash+stockValue(s,0),1800);
 reject(s,'divest',orderKey(4,7));
 s.used.stock=false;
 s.market.quotes[4].price=price+3;
 reject(s,'divest',orderKey(4,58));
 assert.ok(place(s,'divest',4,17));
 assert.equal(p.realized,17*3);
 assert.deepEqual(h,{qty:40,cost:40*price});
 s.used.stock=false;
 assert.ok(place(s,'divest',4,40));
 assert.deepEqual(h,{qty:0,cost:0});
 assert.equal(p.cash,1800+57*3);
 s.used.stock=false;p.cash=1_000_000;
 const offers=choices(s).filter(c=>c.a==='invest');
 assert.equal(offers.length,8*4);
 assert.equal(tradeQty(s,'invest',43),Math.floor(p.cash/(price+3)));
 assert.ok(place(s,'invest',4,30001));
 assert.equal(h.qty,30001);
});

test('orders reject forged or out-of-turn trades and enforce cash and a strict positive floor',()=>{
 const s=game(),q=s.market.quotes[4];
 for(const k of [-1,1.4,4,79,80,99,108,119,100.5,NaN,Infinity,Number.MAX_SAFE_INTEGER,1e20,null,undefined,'100',{},[]])reject(s,'invest',k);
 for(const n of [0,-2,1.5,'3',1e20])assert.equal(orderKey(0,n),-1);
 assert.equal(orderKey(8,3),-1);
 assert.equal(orderCompany(orderKey(7,86)),7);
 reject(s,'invest',orderKey(4,1),1);
 reject(s,'invest',orderKey(4,Math.floor(s.players[0].cash/q.price)+1));
 reject(s,'divest',orderKey(4,1));
 const tight=game({floor:1800-q.price*2});
 assert.equal(tradeLimit(tight,'invest',4),1);
 reject(tight,'invest',orderKey(4,2));
 assert.ok(place(tight,'invest',4,1));
 tight.used.stock=false;
 reject(tight,'invest',40);
 reject(tight,'invest',43);
});

test('overdraft allows voluntary sales on the next roll only, never an emergency liquidation',()=>{
 const s=game(),p=s.players[0],k=orderKey(0,2);
 assert.ok(place(s,'invest',0,9));
 p.cash=-350;
 s.used.stock=false;
 for(const phase of ['buy','debt','end','over']){
  s.phase=phase;
  assert.equal(validOrder(s,'divest',k),false);
  reject(s,'divest',k);
 }
 s.phase='roll';
 reject(s,'invest',orderKey(0,1));
 assert.ok(place(s,'divest',0,2));
 assert.equal(p.cash,-350+2*s.market.quotes[0].price);
 assert.equal(p.stocks[0].qty,7);
});

test('survival mode still pays and gives festival tickets after the preset round limit',()=>{
 const s=game({survival:true});
 s.round=40;
 const tickets=s.players[0].tickets;
 closeMarket(s,s.map,()=>0,()=>{});
 assert.equal(s.players[0].tickets,tickets+1);
 assert.equal(s.market.quotes[7].dividend,companiesFor(s)[7].yieldBase);
});

test('older saves retain four issuers, exact preset keys, and the timed limit',()=>{
 const s=game({edition:undefined,timed:true,mapSize:56});
 assert.equal(companiesFor(s).length,4);
 assert.equal(s.market.quotes.length,4);
 s.players[0].cash=6000;
 assert.equal(tradeQty(s,'invest',3),50);
 reject(s,'invest',orderKey(0,7));
 assert.ok(apply(s,0,{a:'invest',k:3}));
 assert.equal(s.players[0].stocks[0].qty,50);
 s.used.stock=false;
 reject(s,'invest',0);
});

test('the room validates exact share counts and ignores forged prices, quantities and repeat orders',{timeout:7000},async t=>{
 const dir=await mkdtemp(join(tmpdir(),'bay-orders-')),server=createServer();
 mount(server,'/bay/',dir);
 server.listen(0,'127.0.0.1');
 await once(server,'listening');
 const ws=new WebSocket('ws://127.0.0.1:'+server.address().port+'/bay/ws');
 t.after(async()=>{
  ws.terminate();
  const closed=once(server,'close');
  server.close();await closed;
  await rm(dir,{recursive:true,force:true});
 });
 await once(ws,'open');
 async function request(type,args={}){
  const message=once(ws,'message');
  ws.send(JSON.stringify({type,...args}));
  return JSON.parse((await message)[0]);
 }
 await request('create',{config:{edition:3,mapSize:64,timed:true,bots:0}});
 const {state,rev}=await request('start');
 const price=state.market.quotes[4].price;
 const buy={rev,a:'invest',price:0,qty:1,cash:999999};
 for(const k of [orderKey(4,63),108,1.5,'100']){
  assert.equal((await request('action',{...buy,k})).type,'error');
 }
 const result=await request('action',{...buy,k:orderKey(4,61)});
 assert.equal(result.rev,rev+1);
 assert.equal(result.state.players[0].cash,1800-61*price);
 assert.deepEqual(result.state.players[0].stocks[4],{qty:61,cost:61*price});
 assert.equal((await request('action',{rev:result.rev,a:'divest',k:orderKey(4,51)})).type,'error');
});

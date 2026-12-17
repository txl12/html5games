import {test} from 'node:test';
import assert from 'node:assert/strict';
import {create,choices,apply,hydrate} from '../public/rules.js';
import {prizesFor,spinWheel,orderKey,tradeQty,tradeLimit,stockValue,marketBot,closeMarket} from '../public/market.js';

function fixture(revision,difficulty='normal'){
 const s=create([{name:'商人'},{name:'同行'}],{edition:3,revision,difficulty,seed:3945,mapSize:64});
 // Make the ruleset explicit even when constructing pre-revision fixtures.
 if(revision===undefined)delete s.revision;
 else s.revision=revision;
 for(const p of s.players)p.cash=revision===4?30000:1800;
 return s;
}

test('only revision 4 scales cash, share prizes and a full bag payout',()=>{
 for(const revision of [undefined,3,4]){
  const scale=revision===4?10:1;
  for(let index=0;index<8;index++){
   const s=fixture(revision),p=s.players[0],cash=p.cash;
   const reward=prizesFor(s)[index];
   const message=spinWheel(s,()=>index);
   assert.equal(message,reward.desc);
   assert.equal(p.cash-cash,([100,0,0,0,160,0,0,0][index])*scale);
   assert.equal(p.stocks[0].qty,index===2?2*scale:0);
   assert.equal(p.stocks[2].qty,index===6?2*scale:0);
   if(reward.cash)assert.ok(message.includes(String(reward.cash)));
   if(reward.qty)assert.ok(message.includes(reward.qty+' 股'));
   assert.equal(s.spin.text,message);
  }
  const s=fixture(revision),p=s.players[0],cash=p.cash;
  p.items=[0,0,1,2,3];
  assert.ok(spinWheel(s,()=>1).includes(String(120*scale)));
  assert.equal(p.cash-cash,120*scale);
  assert.equal(p.items.length,5);
 }
});

test('larger portfolios scale payouts once while quotes, percentage moves and ex-dividend prices stay per share',()=>{
 const old=fixture(),fresh=fixture(4);
 assert.equal(tradeLimit(fresh,'invest',4),1034);
 assert.equal(apply(fresh,0,{a:'invest',k:orderKey(4,1035)}),false);
 assert.ok(apply(fresh,0,{a:'invest',k:orderKey(4,1034)}));
 assert.equal(fresh.players[0].cash,14);
 assert.equal(stockValue(fresh,0),29986);
 for(const s of [old,fresh]){
  const p=s.players[0];
  p.stocks[0].qty=s.revision===4?120:12;
  closeMarket(s,s.map,()=>0,()=>{});
 }
 assert.deepEqual(fresh.market.quotes,old.market.quotes);
 assert.ok(old.players[0].dividends>0);
 assert.equal(fresh.players[0].dividends,old.players[0].dividends*10);
 for(const s of [old,fresh]){
  const save=JSON.parse(JSON.stringify(s));
  const resumed=hydrate(structuredClone(save));
  assert.deepEqual(resumed.market,save.market);
  assert.deepEqual(resumed.players[0].stocks,save.players[0].stocks);
  assert.deepEqual(prizesFor(resumed),prizesFor(s));
 }
});

test('revision 4 bots size orders by available liquidity and keep a reserve',()=>{
 for(const [difficulty,ratio] of [['friendly',.14],['normal',.23],['expert',.32]]){
  const s=fixture(4,difficulty),p=s.players[0];
  const action=marketBot(s,choices(s),2800);
  assert.equal(action.a,'invest');
  assert.ok(tradeQty(s,action.a,action.k)>5);
  assert.ok(apply(s,0,action));
  assert.ok(stockValue(s,0)<=30000*ratio/2);
  assert.ok(stockValue(s,0)>30000*ratio/2-100);
  assert.equal(p.cash+stockValue(s,0),30000);
  p.cash=6400;s.used.stock=false;
  assert.equal(marketBot(s,choices(s),2800),undefined);
 }
 const legacy=fixture();
 const preset=marketBot(legacy,choices(legacy),280);
 assert.equal(tradeQty(legacy,preset.a,preset.k),5);
});

test('a cash-poor bot can sell an exact amount next turn without liquidating the whole holding',()=>{
 const s=fixture(4),p=s.players[0];
 p.cash=-500;
 p.stocks[0]={qty:500,cost:28000};
 const sell=marketBot(s,choices(s),2800);
 assert.equal(sell.a,'divest');
 assert.ok(apply(s,0,sell));
 assert.ok(p.cash>=5800&&p.cash<5856);
 assert.ok(p.stocks[0].qty>0);
 assert.equal(marketBot(s,choices(s),2800),undefined);
});

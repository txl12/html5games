import test from 'node:test';
import assert from 'node:assert/strict';
import {newTable,options,lineup} from '../public/table.js';
import {apply,choices,create,hydrate,rankOrder,rent,sellPrice,worth,items,itemResale,ticketResale} from '../public/rules.js';

function game(params={},n=2){
 const cfg=options({...newTable(),timed:false,bots:0,...params},n);
 return create(lineup(Array(n).fill(''),cfg),{...cfg,seed:247});
}
const stop=(s,kind)=>s.map.find(t=>t.kind===kind).id;
const act=(s,a,k)=>assert.ok(apply(s,s.turn,{a,k}),a);
function land(s,id){
 const p=s.players[s.turn],n=s.map.length;
 p.pos=(id+n-6)%n;p.compass=true;
 for(const gate of [0,n/2]){
  const d=(gate-p.pos+n)%n;
  if(d&&d<=6)p.lastPort=gate;
 }
 act(s,'roll');
 assert.equal(s.move.to,id);
}
const save=s=>hydrate(JSON.parse(JSON.stringify(s)));

test('item stall sells one copy at half price and checks turn, supply, cash, capacity and forged requests',()=>{
 const s=game(),p=s.players[0];
 p.items=[0,0,1,2,3];
 assert.equal(apply(s,0,{a:'buyItem',k:4}),false);
 assert.equal(apply(s,1,{a:'sellItem',k:0}),false);
 assert.equal(apply(s,0,{a:'sellItem',k:4}),false);
 assert.equal(apply(s,0,{a:'sellItem',k:'0'}),false);
 assert.ok(apply(s,0,{a:'sellItem',k:0,price:999999}));
 assert.equal(p.cash,30000+items[0].price/2);
 assert.deepEqual(p.items,[0,1,2,3]);
 assert.equal(apply(s,0,{a:'buyItem',k:3}),false);
 act(s,'item',0);act(s,'sellItem',1);act(s,'buyItem',5);
 assert.ok(p.compass);
 assert.equal(apply(s,0,{a:'buyItem',k:4}),false);
 assert.equal(apply(s,0,{a:'item',k:5}),false);
 act(s,'sellItem',5);
 assert.equal(p.cash,30000+itemResale(0)+itemResale(1)-itemResale(5));
 p.cash=1800;s.floor=0;s.used.shop=false;
 assert.equal(apply(s,0,{a:'buyItem',k:5}),false);
 s.floor=-15000;
 assert.equal(apply(s,0,{a:'buyItem',k:4}),false);
 act(s,'buyItem',5);
 assert.equal(p.cash,0);
 s.phase='end';assert.equal(apply(s,0,{a:'sellItem',k:5}),false);
});

test('automatic protection only consumes the matching card and preserves existing loose gold',()=>{
 for(const [kind,k,blocked] of [['robbery',4,'guard'],['jail',5,'bail']]){
  const s=game(),p=s.players[0],id=stop(s,kind);
  p.items=[9-k,k,k];p.shield=true;
  if(k===4)s.droppedGold=3700;
  assert.equal(apply(s,0,{a:'item',k}),false);
  land(s,id);
  assert.equal(s.move.blocked,blocked);
  assert.deepEqual(p.items,[9-k,k]);assert.equal(p.cash,30000);
  assert.equal(p.pos,id);assert.equal(p.skip,0);assert.equal(p.status,'');
  assert.ok(p.shield);assert.equal(s.move.hospital,undefined);
  if(k===4)assert.equal(s.droppedGold,3700);
  const r=save(s);act(r,'end');assert.equal(r.turn,1);
 }
 const s=game(),p=s.players[0];p.items=[4,5];
 land(s,stop(s,'hospital'));assert.equal(p.skip,1);assert.deepEqual(p.items,[4,5]);
});

test('jail suspends rent, dividends and offers until release, including the final skipped round',()=>{
 let s=game(),id=stop(s,'land');
 s.lots[id]={owner:0,level:2};
 for(const p of s.players)for(const h of p.stocks)h.qty=1;
 land(s,stop(s,'jail'));act(s,'end');
 for(let round=1;round<=3;round++){
  s=save(s);
  const [owner,visitor]=s.players;
  assert.equal(rent(s,id),0);assert.ok(rent(s,id,2)>0);
  assert.equal(s.turn,1);assert.equal(owner.status,'监禁');assert.equal(owner.skip,3-round);
  assert.ok(!choices(s).some(c=>c.a==='offer'&&c.k===id));
  visitor.shield=true;const cash=visitor.cash;
  land(s,id);
  assert.equal(s.title,'免付租金');
  assert.equal(visitor.cash,cash);assert.equal(visitor.shield,true);
  act(s,'end');
  assert.equal(owner.cash,30000);assert.equal(owner.dividends,0);
 }
 const [owner,visitor]=s.players;
 assert.equal(s.turn,0);assert.equal(owner.status,'');assert.ok(visitor.dividends>0);
 s.phase='end';act(s,'end');
 assert.ok(choices(s).some(c=>c.a==='offer'&&c.k===id));
 visitor.shield=false;land(s,id);
 assert.equal(owner.cash,30000+rent(s,id));act(s,'end');assert.ok(owner.dividends>0);
});

test('solo jail blocks tourism and still bills each round of bank interest',()=>{
 const s=game({},1),p=s.players[0];
 s.lots[stop(s,'land')]={owner:0,level:3};p.cash=-1000;
 land(s,stop(s,'jail'));act(s,'end');
 assert.equal(s.round,4);assert.equal(p.cash,-1093);assert.equal(p.interestPaid,93);
 assert.equal(p.status,'');
});

test('round and timed games liquidate once at final quotes, despite normal trade limits, and rank by cash',()=>{
 for(const timed of [true,false]){
  const s=game({timed}),[a,b]=s.players,id=stop(s,'land');
  s.lots[id]={owner:0,level:3};
  const land=sellPrice(s,id);
  a.items=[4,4,0];a.tickets=2;
  a.stocks[0]={qty:11,cost:400};a.stocks[1]={qty:9,cost:350};
  b.cash=31000;
  assert.ok(worth(s,0)>worth(s,1));assert.deepEqual(rankOrder(s),[1,0]);
  s.round=s.rounds;if(timed)s.remainingMs=0;
  s.phase='end';s.turn=1;s.used.stock=true;act(s,'end');
  const stock=11*s.market.quotes[0].price+9*s.market.quotes[1].price;
  const goods=2*itemResale(4)+itemResale(0);
  const x=s.liquidation[0];
  assert.equal(x.cash,30000+a.dividends);
  assert.equal(x.land,land);assert.equal(x.stock,stock);assert.equal(x.goods,goods);
  assert.ok(x.tickets>=ticketResale*2);
  assert.equal(a.cash,x.cash+land+stock+goods+x.tickets);
  assert.equal(a.realized,stock-750+a.dividends);
  assert.deepEqual(s.ranking,[0,1]);assert.equal(s.winner,0);
  assert.deepEqual(s.history.at(-1),[a.cash,b.cash]);
  assert.ok(s.lots.every(l=>l.owner===-1&&l.level===0));
  assert.ok(a.stocks.every(h=>!h.cost&&!h.qty));assert.equal(a.tickets,0);assert.deepEqual(a.items,[]);
  const r=save(s);assert.equal(apply(r,1,{a:'end'}),false);assert.deepEqual(r.liquidation,s.liquidation);
  assert.equal(r.players[0].cash,a.cash);
 }
});

test('discounts can reverse a net worth lead and break a solo goal, bankruptcy cannot be undone by liquidation',()=>{
 const s=game(),id=s.map.find(t=>t.tier===3).id;
 s.lots[id]={owner:0,level:1};s.players[1].cash=30000+sellPrice(s,id)+1;
 assert.ok(worth(s,0)>worth(s,1));s.round=s.rounds;s.phase='end';s.turn=1;act(s,'end');
 assert.equal(s.winner,1);assert.deepEqual(s.ranking,[1,0]);
 const solo=game({},1);solo.round=solo.rounds;solo.phase='end';
 solo.players[0].items=[];solo.players[0].tickets=0;
 solo.lots[id]={owner:0,level:1};solo.goal=30000+solo.map[id].price;
 act(solo,'end');assert.equal(solo.winner,-1);assert.ok(solo.players[0].cash<solo.goal);
 const r=game({floor:0});r.players[0].cash=1;r.lots[id]={owner:0,level:3};
 land(r,stop(r,'robbery'));
 assert.equal(r.winner,1);assert.equal(r.liquidation[0].land,0);
 assert.equal(r.liquidation[0].goods,0);assert.equal(r.liquidation[0].tickets,0);
});

test('survival preserves assets and the wealth victory even if another player leads on cash',()=>{
 const s=game({survival:true,ceiling:35000}),p=s.players[1];
 p.cash=26000;p.stocks[0]={qty:220,cost:9000};
 act(s,'item',0);assert.equal(s.phase,'over');assert.equal(s.winner,1);
 assert.deepEqual(s.ranking,[0,1]);assert.equal(s.liquidation,undefined);
 assert.equal(p.stocks[0].qty,220);assert.deepEqual(p.items,[0,2]);
});

test('already-started tables retain their own original rules and bag',()=>{
 const s=game();delete s.charter;
 const prior=save(s);assert.ok(!choices(prior).some(c=>c.a==='sellItem'));
 prior.phase='end';prior.turn=1;prior.round=prior.rounds;act(prior,'end');
 assert.equal(prior.liquidation,undefined);assert.deepEqual(prior.players[0].items,[0,2]);
});

import {test} from 'node:test';
import assert from 'node:assert/strict';
import {create,hydrate,actor,choices,apply,botMove,worth,stockValue,companies,prizes,tradeQty,
  tiles,value,sellPrice,rent} from '../public/rules.js';

function table(n=1,seed=42531,difficulty='normal'){
  return create(Array.from({length:n},(_,i)=>({name:'商人'+i,bot:i>0})),{rounds:12,difficulty,seed});
}
function act(s,a,k){
  assert.ok(apply(s,actor(s),{a,k}),s.phase+' → '+a+' '+k);
}
function refuse(s,i,a,k){
  const old=structuredClone(s);
  assert.equal(apply(s,i,{a,k}),false);
  assert.deepEqual(s,old);
}
function land(s,id){
  const p=s.players[s.turn];
  p.compass=true;p.pos=(id+26)%32;act(s,'roll');
  assert.equal(p.pos,id);
}
function endAt(s,id=16){
  land(s,id);act(s,'end');
}

test('hydrate opens an old save in place without replaying payouts or resetting results',()=>{
  const s=table(2);
  land(s,1);act(s,'buy');endAt(s);act(s,'upgrade',1);
  const old=JSON.parse(JSON.stringify(s));
  delete old.market;delete old.spin;
  delete old.used.stock;delete old.used.spin;
  for(const p of old.players)for(const k of ['tickets','stocks','realized','dividends'])delete p[k];
  const balances=old.players.map((_,i)=>worth(old,i));
  const history=structuredClone(old.history),before=old._rng;
  assert.equal(hydrate(old),old);
  assert.equal(old.market.round,1);
  assert.equal(old.market.opened,1);
  assert.deepEqual(old.market.quotes[0].history,[companies[0].base]);
  assert.equal(old.market.quotes[0].levels,2);
  assert.ok(old.used.upgrade);
  assert.equal(old._rng,before);
  assert.deepEqual(old.history,history);
  assert.deepEqual(old.players.map((_,i)=>worth(old,i)),balances);
  assert.deepEqual(old.players.map(p=>p.tickets),[1,1]);
  act(old,'spin');act(old,'invest',0);
  const saved=structuredClone(old);
  assert.deepEqual(hydrate(old),saved);
  assert.ok(!choices(old).some(o=>['spin','invest','divest'].includes(o.a)));
  assert.equal(hydrate(null),null);
});

test('orders use server quantities and prices and share a one-order budget',()=>{
  const s=table(2),p=s.players[0];
  assert.equal(companies.length,4);
  assert.equal(new Set(companies.flatMap(c=>c.groups)).size,8);
  for(const c of companies){
    assert.deepEqual([0,1,2,3].map(t=>tradeQty(s,'invest',10*c.id+t)),[1,3,5,Math.floor(1800/c.base)]);
    for(const t of [0,1,2,3])assert.equal(tradeQty(s,'divest',10*c.id+t),0);
  }
  for(const k of [null,undefined,'1',-10,1.7,4,40,1e6,NaN])refuse(s,0,'invest',k);
  refuse(s,1,'invest',2);refuse(s,0,'divest',3);
  assert.ok(apply(s,0,{a:'invest',k:13,qty:999,price:1}));
  const n=Math.floor(1800/companies[1].base);
  assert.deepEqual(p.stocks[1],{qty:n,cost:n*companies[1].base});
  assert.equal(p.cash,1800-n*companies[1].base);
  assert.equal(worth(s,0),1800);
  refuse(s,0,'invest',0);refuse(s,0,'divest',13);
  act(s,'spin');
  land(s,6);refuse(s,0,'spin');refuse(s,0,'invest',0);
  act(s,'end');assert.equal(s.market.round,0);
  assert.equal(tradeQty(s,'invest',2),5);
});

test('construction changes its linked quote and every share is marked to market at settlement',()=>{
  const s=table(),control=structuredClone(s);
  for(const a of [s,control]){
    act(a,'invest',2);land(a,1);
    act(a,a===s?'buy':'skip');
  }
  const [q]=s.market.quotes,p=s.players[0];
  assert.equal(q.levels,1);assert.match(q.reason,/街区/);
  assert.ok(q.price>control.market.quotes[0].price);
  assert.deepEqual(s.market.quotes.slice(1),control.market.quotes.slice(1));
  assert.ok(q.dividend>0);
  assert.equal(p.dividends,q.dividend*5);assert.equal(p.realized,p.dividends);
  assert.equal(q.prev,companies[0].base);
  assert.equal(stockValue(s,0),q.price*5);
  assert.equal(s.history.at(-1)[0],p.cash+stockValue(s,0)+value(s,1));
  const sale=sellPrice(s,1);
  act(s,'sell',1);
  assert.equal(sale,Math.floor(tiles[1].price*.7));
  endAt(s);
  assert.equal(q.levels,0);assert.match(q.reason,/街区 -1/);
  assert.equal(s.market.quotes[1].dividend,companies[1].yieldBase);
  assert.equal(s.market.round,2);
});

test('partial sales retain the exact remaining basis of mixed paid and gifted shares',()=>{
  const s=table(),p=s.players[0];
  act(s,'invest',2);
  const basis=p.stocks[0].cost;
  p.stocks[0].qty+=2;
  endAt(s);
  const first=3*s.market.quotes[0].price;
  act(s,'divest',1);
  assert.equal(p.stocks[0].qty,4);
  assert.equal(p.stocks[0].cost,basis-Math.round(basis*3/7));
  endAt(s);
  assert.equal(tradeQty(s,'divest',2),0);assert.equal(tradeQty(s,'divest',3),4);
  const second=4*s.market.quotes[0].price;
  act(s,'divest',3);
  assert.deepEqual(p.stocks[0],{qty:0,cost:0});
  assert.equal(p.realized,first+second-basis+p.dividends);
  assert.equal(stockValue(s,0),0);
});

test('debts permit repeated emergency sales, including after an earlier buy, before bankruptcy',()=>{
  const s=table(2),p=s.players[0];
  p.cash=companies[0].base*5;
  act(s,'invest',2);land(s,14);
  assert.equal(s.phase,'debt');
  refuse(s,0,'bankrupt');refuse(s,0,'invest',0);refuse(s,0,'spin');
  assert.equal(botMove(s).a,'divest');
  act(s,'divest',0);
  assert.equal(s.phase,'debt');
  act(s,'divest',1);
  assert.equal(s.phase,'end');assert.equal(s.debt,null);
  assert.equal(p.stocks[0].qty,1);assert.equal(p.cash,companies[0].base*4-140);
  const b=table(2);
  b.lots[31]={owner:1,level:3};
  b.players[0].cash=companies[2].base;
  act(b,'invest',20);land(b,31);
  assert.ok(rent(b,31)>stockValue(b,0));refuse(b,0,'bankrupt');
  act(b,'divest',23);assert.equal(botMove(b).a,'bankrupt');
  act(b,'bankrupt');assert.equal(b.winner,1);
  assert.equal(b.players[1].cash,1800+companies[2].base);
});

test('all eight wheel results are reproducible, authoritative and cannot be claimed twice',()=>{
  const seen=new Set();
  assert.equal(prizes.length,8);
  for(let n=1;n<=100&&seen.size<prizes.length;n++){
    const s=table(1,n*0x6b324b1),p=s.players[0],retry=structuredClone(s);
    assert.equal(p.tickets,1);p.tickets++;
    assert.ok(apply(s,0,{a:'spin',index:-1,qty:999}));
    act(retry,'spin');
    assert.deepEqual(s.spin,retry.spin);assert.equal(s.spin.id,1);
    assert.equal(s.spin.i,0);assert.equal(p.tickets,1);
    const prize=prizes[s.spin.index];
    assert.equal(s.spin.text,prize.desc);
    seen.add(s.spin.index);
    if(prize.cash)assert.equal(p.cash,1800+prize.cash);
    else if(prize.stock!==undefined)assert.deepEqual(p.stocks[prize.stock],{qty:prize.qty,cost:0});
    else{
      assert.equal(p.items.at(-1),prize.item);
      const full=table(1,n*0x6b324b1);full.players[0].items=[0,0,0,0,0];
      act(full,'spin');assert.equal(full.players[0].cash,1920);
      assert.equal(full.players[0].items.length,5);
    }
    refuse(s,0,'spin');endAt(s);act(s,'spin');assert.equal(s.spin.id,2);
    refuse(s,0,'spin');
  }
  assert.equal(seen.size,8);
});

test('passing the start and five-round festivals grant tickets without charging players',()=>{
  const s=table(2);
  act(s,'spin');endAt(s,0);
  assert.equal(s.players[0].tickets,1);endAt(s);
  while(s.round<6)endAt(s);
  assert.deepEqual(s.players.map(p=>p.tickets),[2,2]);
  assert.match(s.market.detail,/抽奖券/);
  assert.equal(s.market.quotes[0].history.length,6);
});

test('one to six players finish with one market close per round, including the last dividend',()=>{
  for(const difficulty of ['friendly','normal','expert']){
    for(let n=1;n<=6;n++){
      const s=table(n,437501*n,difficulty);
      let moves=0,trades=0,spins=0;
      while(s.phase!=='over'){
        assert.ok(++moves<650);
        const i=actor(s),m=botMove(s);
        assert.ok(apply(s,i,m));
        if(m.a==='invest')trades++;
        if(m.a==='spin')spins++;
        assert.ok(s.players[i].cash>=0);
      }
      assert.ok(trades>0&&spins>0);
      assert.equal(s.market.round,s.round);
      for(const q of s.market.quotes){
        assert.equal(q.history.length,s.round+1);
        assert.equal(q.history.at(-1),q.price);
        assert.equal(q.history.at(-2),q.prev);
        assert.ok(q.history.every(v=>Number.isInteger(v)&&v>0));
      }
      assert.equal(s.market.quotes.filter(q=>q.dividend>0).length,1);
      assert.ok(s.market.quotes[(s.round-1)%4].dividend>0);
      assert.deepEqual(s.history.at(-1),s.players.map((_,i)=>worth(s,i)));
      assert.ok(s.market.headline&&s.market.detail);
    }
  }
});

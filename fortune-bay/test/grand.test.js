import test from 'node:test';
import assert from 'node:assert/strict';
import {
  create,hydrate,tiles,grandTiles,tilesFor,actor,choices,apply,botMove,
  companies,tradeQty,worth,value,rent,upgradeCost,stockValue
} from '../public/rules.js';

function game(n=2,cfg={}){
  return create(Array.from({length:n},(_,i)=>({bot:i!==0,name:'会长'+i})),
    {seed:69281,rounds:12,timed:true,mapSize:56,...cfg});
}
function act(s,a,k){assert.equal(apply(s,actor(s),{a,k}),true,a+' in '+s.phase);}
function land(s,id){
  const p=s.players[s.turn],n=s.lots.length;
  p.pos=(id+n-6)%n;p.compass=true;act(s,'roll');
  assert.equal(p.pos,id);assert.equal(s.move.to,id);assert.equal(s.move.steps,6);
}
function finishTurn(s){
  land(s,10);act(s,'end');
}
function grant(s,id,owner=0,level=1){
  assert.equal(tilesFor(s)[id].kind,'land');
  s.lots[id]={owner,level};
}

test('32 and 56 spaces are independent of time control, including older saves',()=>{
  const old=create([{}],{rounds:12,seed:205});
  assert.equal(tilesFor(old),tiles);assert.equal(old.timed,false);
  for(const k of ['timed','remainingMs'])delete old[k];
  for(const k of ['restarts','penalty'])delete old.players[0][k];
  const legacy=hydrate(old);
  assert.equal(legacy.timed,false);assert.equal(legacy.remainingMs,undefined);
  assert.equal(legacy.lots.length,32);assert.equal(legacy.players[0].penalty,0);
  for(const timed of [false,true])for(const mapSize of [32,56]){
    const s=game(1,{timed,mapSize,remainingMs:1});
    assert.equal(s.timed,timed);assert.equal(s.remainingMs,timed?1200000:undefined);
    assert.equal(tilesFor(s),mapSize===56?grandTiles:tiles);
    assert.deepEqual(hydrate(JSON.parse(JSON.stringify(s))),s);
    s.round=12;
    land(s,0);act(s,'end');
    assert.equal(s.phase,timed?'roll':'over');
    if(timed){
      assert.equal(s.round,13);assert.equal(s.remainingMs,1200000);
      s.remainingMs=0;land(s,0);act(s,'end');
      assert.equal(s.phase,'over');
    }
  }
});

test('the long circuit contains eight five-lot districts and sixteen special spaces',()=>{
  const lots=grandTiles.filter(t=>t.kind==='land');
  assert.equal(grandTiles.length,56);assert.equal(lots.length,40);
  assert.equal(new Set(lots.map(t=>t.name)).size,40);
  assert.ok(grandTiles.every((t,id)=>t.id===id&&t.name.length<=3&&t.desc));
  for(const c of companies)for(const g of c.groups){
    assert.equal(lots.filter(t=>t.group===g).length,5);
  }
  for(let i=0;i<4;i++){
    assert.equal(grandTiles[i*14].kind,['start','fair','bank','festival'][i]);
    assert.equal(grandTiles[i*14+7].kind,['exchange','expo','raffle','works'][i]);
  }
});

test('the half-lap grant is paid once, combines with bank income and wraps at 56',()=>{
  const s=game(1),p=s.players[0];
  grant(s,54,0,2);
  land(s,28);assert.equal(p.cash,1800+320+2*20+180+2*25);assert.equal(p.tickets,2);
  act(s,'end');
  const atBank=p.cash;act(s,'item',0);act(s,'roll');
  assert.deepEqual([s.move.from,s.move.to],[28,34]);
  assert.equal(p.cash,atBank);assert.equal(p.tickets,2);act(s,'skip');
  const old=p.cash;land(s,30);
  assert.equal(p.cash,old+320+40);assert.equal(p.tickets,3);act(s,'skip');
  const before=p.cash;land(s,3);
  assert.deepEqual([s.move.from,s.move.to],[53,3]);
  assert.equal(p.cash,before+460+70);assert.equal(p.tickets,4);
});

test('new stops grant free shares, exhibition income, tickets and a targeted renovation',()=>{
  const s=game(),p=s.players[0];
  land(s,7);
  assert.equal(p.stocks.reduce((n,h)=>n+h.qty,0),2);
  assert.equal(p.stocks.reduce((n,h)=>n+h.cost,0),0);
  assert.ok(stockValue(s,0)>0);act(s,'end');
  land(s,49);assert.equal(s.players[1].cash,1960);act(s,'end');
  grant(s,1);grant(s,3);grant(s,55);
  const before=p.cash;
  land(s,21);assert.equal(p.cash,before+120+45*2);act(s,'end');
  const tickets=s.players[1].tickets;
  land(s,35);assert.equal(s.players[1].tickets,tickets+2);act(s,'end');
  const start=p.cash;
  land(s,49);assert.equal(s.lots[55].level,2);assert.equal(s.lots[1].level,1);
  assert.equal(p.cash,start);assert.equal(p.coupon,false);
});

test('a premium offer for a fifth property is affordable, transfers title and changes rent',()=>{
  const s=game(),p=s.players[0];
  for(const id of [50,51,53,54])grant(s,id);
  grant(s,55,1);
  const price=grandTiles[55].price;
  assert.equal(value(s,55),price);
  assert.equal(rent(s,55),Math.round(.24*price));
  act(s,'offer',55);assert.equal(actor(s),1);
  const quote=s.offer.price;
  assert.ok(Number.isFinite(quote)&&quote>price);
  act(s,'accept');
  assert.equal(p.cash,1800-quote);
  assert.equal(rent(s,55),Math.round(.24*price*2.2));
  const cost=upgradeCost(s,55);
  act(s,'upgrade',55);
  assert.equal(value(s,55),price+cost);
  finishTurn(s);finishTurn(s);
  assert.equal(s.market.quotes[3].levels,6);
});

test('final bell completes all remaining active turns, skips retired seats and pays exactly one dividend',()=>{
  const s=game(5),p=s.players[0];
  s.players[1].out=true;s.players[4].out=true;
  act(s,'invest',1);land(s,15);
  s.remainingMs=0;
  act(s,'skip');assert.equal(s.turn,2);assert.equal(s.market.round,0);
  finishTurn(s);assert.equal(s.turn,3);
  assert.equal(s.phase,'roll');assert.equal(s.round,1);
  assert.equal(hydrate(s).remainingMs,0);
  finishTurn(s);
  assert.equal(s.phase,'over');assert.equal(s.market.round,1);
  assert.equal(p.dividends,s.market.quotes[0].dividend*3);
  assert.equal(s.history.length,2);
  assert.deepEqual(s.history.at(-1),s.players.map((_,i)=>worth(s,i)));
  assert.ok(s.ranking.slice(-2).every(i=>s.players[i].out));
  assert.equal(actor(s),-1);assert.deepEqual(choices(s),[]);
  assert.equal(apply(s,0,{a:'end'}),false);
});

test('timed restructuring offsets every loan in net worth and never fabricates creditor income',()=>{
  const s=game(),[a,b]=s.players;
  grant(s,55,1,3);a.cash=87;
  land(s,55);assert.equal(s.phase,'debt');assert.equal(botMove(s).a,'bankrupt');
  act(s,'bankrupt');
  assert.equal(b.cash,1887);assert.equal(a.cash,600);assert.equal(a.out,false);
  assert.equal(a.restarts,1);assert.equal(a.penalty,600);assert.equal(worth(s,0),0);
  assert.equal(s.turn,1);finishTurn(s);
  assert.equal(s.turn,0);
  a.cash=0;land(s,55);
  const prior=worth(s,0);
  act(s,'bankrupt');assert.equal(worth(s,0),prior);
  assert.equal(a.restarts,2);assert.equal(a.penalty,1200);
  s.remainingMs=-1;finishTurn(s);
  assert.equal(s.phase,'over');assert.equal(s.winner,1);
});

test('timed holdings are capped for purchases but bonus shares can always be retained and sold',()=>{
  const s=game(1),p=s.players[0];p.cash=50000;
  assert.equal(tradeQty(s,'invest',3),50);
  act(s,'invest',3);assert.equal(p.stocks[0].qty,50);
  for(const h of p.stocks)h.qty=50;
  land(s,7);act(s,'end');
  const i=p.stocks.findIndex(h=>h.qty===52);
  assert.ok(i>=0);
  assert.equal(tradeQty(s,'invest',i*10),0);
  assert.equal(tradeQty(s,'divest',i*10+3),52);
  act(s,'divest',i*10+3);
  assert.equal(p.stocks[i].qty,0);
  const classic=game(1,{timed:false});classic.players[0].cash=50000;
  assert.ok(tradeQty(classic,'invest',3)>50);
});

test('long games stay finite, replayable and retain every closing price and net worth point',()=>{
  for(const n of [1,2,6]){
    const limit=n===6?41:125;
    const s=game(n,{difficulty:'expert'});
    let moves=0,tickets=0;
    while(s.phase!=='over'){
      if(s.round===limit)s.remainingMs=0;
      const action=botMove(s),i=actor(s),before=s.round;
      if(s.round===100&&s.phase==='roll')assert.deepEqual(hydrate(structuredClone(s)),s);
      assert.ok(apply(s,i,action));
      assert.ok(++moves<limit*n*9);
      assert.ok(Number.isSafeInteger(worth(s,i))&&s.players[i].cash>=0);
      if(before===100&&s.round===101){
        assert.match(s.market.detail,/抽奖券/);tickets++;
      }
    }
    assert.equal(s.round,limit);assert.equal(s.history.length,limit+1);
    assert.equal(tickets,limit>100?1:0);
    assert.equal(s.market.round,limit);
    assert.deepEqual(s.history.at(-1),s.players.map((_,i)=>worth(s,i)));
    assert.ok(s.market.quotes.every(q=>q.history.length===limit+1&&q.price>0));
    assert.equal(s.ranking.length,n);
  }
});

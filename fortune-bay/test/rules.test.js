import {test} from 'node:test';
import assert from 'node:assert/strict';
import {create,apply,actor,botMove,choices,tiles,rent,upgradeCost,value,sellPrice,worth} from '../public/rules.js';

function game(n=2,options={}){
  return create(Array.from({length:n},(_,i)=>({name:'会长'+i,bot:i!==0})),{seed:11,...options});
}
function play(s,a,k){
  assert.equal(apply(s,actor(s),{a,k}),true,a+' in '+s.phase);
}
function deny(s,i,m){
  const old=structuredClone(s);
  assert.equal(apply(s,i,m),false);assert.deepEqual(s,old);
}
function land(s,id){
  const p=s.players[s.turn];
  p.pos=(id+26)%32;p.compass=true;
  play(s,'roll');
  assert.equal(p.pos,id);
}

test('each completed round has one balance sample, including the final result',()=>{
  const s=game(1,{rounds:12});
  assert.deepEqual(s.history,[[1800]]);
  for(let turn=0;turn<100&&s.phase!=='over';turn++){
    assert.ok(apply(s,actor(s),botMove(s)));
  }
  assert.equal(s.phase,'over');
  assert.equal(s.history.length,13);
  assert.equal(s.history.at(-1)[0],worth(s,0));
});

test('32 spaces, one to six seats, exact two-dice movement and one-use pilot cards',()=>{
  assert.equal(tiles.length,32);
  assert.equal(tiles.filter(t=>t.kind==='land').length,20);
  assert.ok(tiles.every((t,id)=>t.id===id&&t.name&&t.name.length<=3));
  assert.throws(()=>create([]),RangeError);assert.throws(()=>game(7),RangeError);
  const s=game();
  deny(s,1,{a:'roll'});deny(s,0,{a:'item',k:3});
  play(s,'item',0);
  deny(s,0,{a:'item',k:2});
  play(s,'roll');
  assert.deepEqual(s.move,{id:1,i:0,from:0,to:6,dice:[3,3],steps:6});
  assert.equal(s.players[0].compass,false);
  assert.equal(s.players[0].items.length,2);
  assert.equal(s.phase,'end');play(s,'end');assert.equal(actor(s),1);
});

test('purchase, a half-price renovation, completed district, rent, and shield',()=>{
  const s=game(),[a,b]=s.players;
  a.pos=27;play(s,'item',0);play(s,'roll');
  assert.equal(s.phase,'buy');deny(s,0,{a:'buy',k:5});
  assert.equal(apply(s,0,{a:'buy',price:0}),true);
  assert.equal(a.cash,1800+460-tiles[1].price);
  assert.equal(s.lots[1].owner,0);
  const base=rent(s,1),old=a.cash;
  land(s,1);assert.equal(a.cash,old+base);play(s,'end');
  const net=worth(s,0),cost=upgradeCost(s,1);
  play(s,'item',2);
  assert.equal(upgradeCost(s,1),cost/2);
  play(s,'upgrade',1);assert.equal(worth(s,0),net+cost/2);
  deny(s,0,{a:'upgrade',k:1});
  const before=rent(s,1);
  land(s,2);play(s,'buy');
  assert.equal(rent(s,1),Math.round(tiles[1].price*.53*1.45));
  assert.ok(rent(s,1)>before);
  b.items.push(1);play(s,'item',1);
  const income=a.cash;land(s,1);
  assert.equal(a.cash,income);assert.equal(b.shield,false);
  play(s,'end');play(s,'upgrade',1);assert.equal(s.lots[1].level,3);
  assert.equal(upgradeCost(s,1),0);
});

test('only the seller responds to an offer, prices come from the board, rejection changes no balance',()=>{
  for(const accepted of [false,true]){
    const s=game(3);
    s.lots[10]={level:2,owner:2};
    deny(s,0,{a:'offer',k:'10'});
    const v=value(s,10);
    assert.ok(apply(s,0,{a:'offer',k:10,price:-200,to:1}));
    assert.equal(actor(s),2);
    assert.equal(s.offer.price,Math.ceil(v*1.25/5)*5);
    const paid=accepted?s.offer.price:0;
    deny(s,1,{a:'accept'});deny(s,0,{a:'roll'});
    play(s,accepted?'accept':'reject');
    assert.equal(s.players[0].cash,1800-paid);
    assert.equal(s.players[2].cash,1800+paid);
    assert.equal(s.lots[10].owner,accepted?0:2);
    assert.equal(s.lots[10].level,2);
    assert.equal(s.turn,0);assert.equal(s.offer,null);
    assert.ok(!choices(s).some(c=>c.a==='offer'));
  }
});

test('sell until solvent or transfer remaining cash and retire, without minting rent',()=>{
  for(const solvent of [true,false]){
    const s=game(),[a,b]=s.players;
    s.lots[31]={owner:1,level:3};
    s.lots[2]={owner:0,level:1};
    if(solvent)s.lots[13]={owner:0,level:3};
    const recovery=sellPrice(s,2),due=rent(s,31);
    a.cash=0;land(s,31);
    assert.equal(s.phase,'debt');deny(s,0,{a:'bankrupt'});deny(s,0,{a:'sell',k:31});
    play(s,'sell',2);assert.equal(a.cash,recovery);assert.equal(b.cash,1800);
    if(solvent){
      const extra=sellPrice(s,13);
      play(s,'sell',13);
      assert.equal(a.cash,recovery+extra-due);assert.equal(b.cash,1800+due);
      assert.equal(s.debt,null);assert.equal(s.phase,'end');
    }else{
      play(s,'bankrupt');assert.equal(a.cash,0);assert.ok(a.out);
      assert.equal(b.cash,1800+recovery);assert.equal(s.winner,1);
      assert.equal(s.phase,'over');assert.equal(actor(s),-1);
    }
  }
});

test('event deck deals eight distinct cards and survives JSON round trips',()=>{
  let s=game(1);
  const seen=new Set();
  for(let j=0;j<8;j++){
    land(s,3);
    seen.add(s.card.name);
    play(s,'end');s=JSON.parse(JSON.stringify(s));
  }
  assert.equal(seen.size,8);
});

test('solo goals require a solvent finish, earnings apply before final scoring',()=>{
  for(const won of [false,true]){
    const s=game(1,{rounds:12});s.round=12;
    s.lots[1]={owner:0,level:2};land(s,8);
    s.players[0].cash=s.goal-value(s,1)-40-(won?0:1);
    play(s,'end');
    assert.equal(s.phase,'over');assert.equal(s.winner,won?0:-1);
    assert.equal(worth(s,0),won?s.goal:s.goal-1);
    assert.deepEqual(choices(s),[]);
    assert.equal(botMove(s),null);
  }
});

test('all table sizes, lengths and AI difficulties complete with legal decisions and identical replay',()=>{
  for(let n=1;n<=6;n++)for(const difficulty of ['friendly','normal','expert'])for(const rounds of [12,20,32]){
    const s=game(n,{rounds,difficulty,seed:0x45edd*n+rounds});
    let replay=structuredClone(s),steps=0;
    while(s.phase!=='over'){
      assert.ok(++steps<1600,'stalled');
      const i=actor(s),m=botMove(s);
      assert.ok(!s.players[i].out);
      assert.ok(apply(s,i,m));assert.ok(apply(replay,i,m));
      if(steps%35===0)replay=JSON.parse(JSON.stringify(replay));
      for(const p of s.players)assert.ok(Number.isInteger(p.cash)&&p.cash>=0);
    }
    assert.deepEqual(s,replay);
    assert.equal(new Set(s.ranking).size,n);
    if(n>1)assert.equal(s.winner,s.ranking[0]);
  }
});

import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildAtlas} from '../public/atlas.js';
import {lineup,options,guild} from '../public/table.js';
import {actor,apply,botMove,create,hydrate,rent,value,worth} from '../public/rules.js';

function game(n,cfg,seed=301){
  const settings=options({edition:3,bots:n-1,...cfg});
  return create(lineup(['商人'],settings,[4]),{...settings,seed});
}

test('each seeded atlas repeats exactly, varies by seed, and prices parcels by grade',()=>{
  const bands=[[140,240],[270,370],[390,500],[560,700]];
  const routes={
    32:['kr',['郡县','街区','城市','都会'],['首尔','釜山','济州'],'釜山'],
    56:['us',['小镇','街区','城市','都会'],['纽约'],'渔人码头'],
    64:['cn',['县城','街区','城市','省会'],['武汉'],'汉口']
  };
  for(const size of [32,56,64]){
    const [region,grades,anchors,market]=routes[size];
    const layouts=new Set();
    for(let seed=1;seed<=12;seed++){
      const board=buildAtlas(size,seed);
      const s=game(2,{mapSize:size},seed);
      assert.deepEqual(s.map,board);
      assert.deepEqual(buildAtlas(size,seed),board);
      layouts.add(board.map(t=>t.name).join('/'));
      assert.ok(board.every(t=>t.region===region&&t.name&&t.name.length<=5));
      assert.ok(board.find(t=>t.kind==='fair').desc.includes(market));
      const land=board.filter(t=>t.kind==='land');
      assert.equal(new Set(land.map(t=>t.name)).size,land.length);
      assert.equal(land.filter(t=>t.tier===3).length,8);
      for(const name of anchors)assert.equal(land.find(t=>t.name===name)?.tier,3);
      if(region==='kr')assert.ok(land.filter(t=>t.tier===0).every(t=>t.name.endsWith('郡')));
      assert.equal(new Set(land.map(t=>t.tier)).size,4);
      for(const t of land){
        const [min,max]=bands[t.tier];
        assert.equal(t.grade,grades[t.tier]);
        assert.ok(t.price>=min&&t.price<=max&&t.price%10===0);
        assert.equal(rent(s,t.id),Math.round(t.price*.24));
        s.lots[t.id]={owner:0,level:1};
        assert.equal(value(s,t.id),t.price);
        s.lots[t.id]={owner:-1,level:0};
      }
      if(size===64){
        assert.deepEqual(board.filter(t=>t.bridge).map(t=>t.id),[6,7,8,9,10,38,39,40,41,42]);
        assert.deepEqual(new Set([board[8].kind,board[40].kind]),new Set(['reverse','expo']));
      }
    }
    assert.equal(layouts.size,12);
  }
});

test('human selections take precedence over bot fill, with unique models for invalid or conflicting choices',()=>{
  for(let humans=1;humans<=6;humans++){
    const optionsForSix=options({edition:3,bots:5},humans);
    const names=Array.from({length:humans},(_,i)=>i===0?'船长':'');
    for(const wanted of [[5,3,4,2,0,1],[4,4,-1,2.5,'1',99],[]]){
      const list=lineup(names,optionsForSix,wanted);
      assert.equal(list.length,6);
      assert.equal(list[0].model,wanted[0]??0);
      assert.equal(list[0].name,'船长');
      assert.deepEqual(new Set(list.map(p=>p.model)),new Set([0,1,2,3,4,5]));
      list.forEach((p,i)=>{
        assert.equal(p.bot,i>=humans);
        if(i)assert.equal(p.name,guild[p.model]+(p.bot?'经理':'会长'));
      });
      if(wanted[0]===5)assert.deepEqual(list.slice(0,humans).map(p=>p.model),wanted.slice(0,humans));
      const s=create(list,{...optionsForSix,seed:10});
      assert.deepEqual(s.players.map(p=>p.model),list.map(p=>p.model));
    }
  }
  const old=lineup(['船长'],options({bots:1}),[5]);
  assert.ok(old.every(p=>!('model'in p)));
});

test('long timed games close every seat on schedule, including hospital and jail absences',()=>{
  for(const n of [1,2,6]){
    const s=game(n,{timed:true,floor:-99999});
    const next=Array(n).fill(1);
    let rolls=0,absent=0,actions=0;
    while(s.phase!=='over'){
      if(s.round>=150)s.remainingMs=0;
      const i=actor(s),m=botMove(s),round=s.round;
      assert.ok(!s.players[i].out);
      if(m.a==='roll')assert.equal(round,next[i]);
      assert.ok(apply(s,i,m));
      if(m.a==='roll'){
        next[i]=round+1+s.players[i].skip;
        absent+=s.players[i].skip;rolls++;
      }
      assert.ok(++actions<10000);
    }
    assert.ok(s.round>=150&&s.round<=152);
    assert.ok(absent>0);
    assert.ok(next.every((r,i)=>s.players[i].out||r>s.round));
    assert.ok(rolls<n*s.round);
    assert.equal(s.market.round,s.round);
    assert.equal(s.history.length,s.round+1);
    assert.deepEqual(s.history.at(-1),s.players.map((_,i)=>worth(s,i)));
    assert.ok(s.market.quotes.every(q=>q.history.length===s.round+1));
  }
});

test('a high survival ceiling remains reachable past a thousand rounds with a save and reload',()=>{
  let s=game(2,{survival:true,rounds:12,timed:true,floor:-99999,ceiling:999999},300);
  let loaded=false,moves=0;
  assert.equal(s.timed,false);
  while(s.phase!=='over'){
    if(!loaded&&s.round>=1000){
      const restored=hydrate(JSON.parse(JSON.stringify(s)));
      assert.deepEqual(restored,s);
      s=restored;loaded=true;
    }
    const i=actor(s);
    assert.ok(apply(s,i,botMove(s)));
    assert.ok(++moves<20000);
  }
  assert.ok(loaded);
  assert.ok(s.winner>=0&&worth(s,s.winner)>=s.ceiling);
  assert.deepEqual(s.history.at(-1),s.players.map((_,i)=>worth(s,i)));
  assert.equal(actor(s),-1);
  assert.equal(botMove(s),null);
});

test('dividends offset debt before interest, with one settlement when the last opponent defaults',()=>{
  for(const savedByDividends of [false,true]){
    const s=game(2,{floor:-105,survival:true});
    const [a,b]=s.players;
    a.cash=b.cash=-102;
    if(savedByDividends)a.stocks[0]={qty:2,cost:0};
    s.turn=1;s.phase='end';
    assert.ok(apply(s,1,{a:'end'}));
    assert.equal(b.cash,-106);assert.equal(b.interestPaid,4);assert.ok(b.out);
    assert.equal(s.phase,'over');
    assert.equal(s.winner,savedByDividends?0:-1);
    assert.equal(a.out,!savedByDividends);
    assert.equal(a.cash,savedByDividends?-101:-106);
    assert.equal(a.interestPaid,savedByDividends?3:4);
    assert.equal(s.market.round,1);assert.equal(s.history.length,2);
    assert.deepEqual(s.history.at(-1),[worth(s,0),worth(s,1)]);
  }
});

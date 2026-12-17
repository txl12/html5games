import test from 'node:test';
import assert from 'node:assert/strict';
import {newTable,options,lineup,timeForRoll} from '../public/table.js';
import {apply,actor,botMove,create,hydrate,worth} from '../public/rules.js';

function game(size=64,seed=247,n=2,params={}){
 const cfg=options({...newTable(),timed:false,mapSize:size,rounds:20,bots:0,...params},n);
 return create(lineup(Array(n).fill(''),cfg),{...cfg,seed});
}
const save=s=>hydrate(JSON.parse(JSON.stringify(s)));
const stop=(s,kind)=>s.map.find(t=>t.kind===kind).id;
function land(s,id,dir=1){
 const p=s.players[s.turn],n=s.map.length;
 p.pos=(id-6*dir+n)%n;p.compass=true;p.direction=dir;
 // Exclude genuine gate grants on approach when testing a target in isolation.
 for(const gate of [0,n/2]){
  const d=((gate-p.pos)*dir+n)%n;
  if(d&&d<=6)p.lastPort=gate;
 }
 assert.equal(apply(s,s.turn,{a:'roll'}),true);
 assert.equal(s.move.to,id);
}

test('random shapes and localized events travel in the save, without changing parcel counts',()=>{
 for(const [n,count] of [[32,20],[56,40],[64,44]]){
  const names=new Set();
  for(let seed=1;seed<=180;seed++){
   const s=game(n,seed);
   names.add(s.map[0].routeName);
   const all=k=>s.map.filter(t=>t.kind===k);
   for(const kind of ['robbery','jail','theft'])assert.equal(all(kind).length,1);
   assert.equal(all('hospital').length,n===64?2:1);
   assert.equal(s.map.length,n);
   assert.equal(new Set(s.map.map(t=>t.xy.join(','))).size,n);
   assert.equal(all('land').length,count);
   assert.ok(all('land').some(t=>t.price<1000));
   for(const t of all('land')){
    const [lo,hi]=[[600,2200],[2500,3800],[4100,5700],[6200,9000]][t.tier];
    assert.ok(t.price>=lo&&t.price<=hi&&t.price%100===0);
   }
   assert.deepEqual(save(s).map,s.map);
  }
  assert.ok(names.size>=6&&names.has('B形双湾')&&names.has('口字环城'));
 }
});

test('opening balance, targets, boundaries, gift amounts and old saves use their own currency scale',()=>{
 const s=game(64,91,1,{rounds:12});
 assert.deepEqual(s.history,[[30000]]);assert.equal(worth(s,0),30000);
 assert.equal(s.goal,72500);
 assert.equal(s.floor,-15000);assert.equal(s.ceiling,300000);
 const custom=game(64,2,2,{floor:30000,ceiling:100});
 assert.equal(custom.floor,29999);assert.equal(custom.ceiling,30001);
 const prior=options({edition:3,mapSize:64,floor:-1500,ceiling:30000});
 assert.equal(newTable(prior).ceiling,300000);
 assert.equal(newTable(prior).floor,-15000);
 const old=save(create(lineup(['甲'],prior),{...prior,seed:91}));
 assert.equal(old.players[0].cash,1800);assert.equal(old.map[0].xy,undefined);
 for(const [g,qty] of [[old,2],[s,20]]){
  land(g,stop(g,'exchange'));
  assert.equal(g.players[0].stocks.reduce((n,h)=>n+h.qty,0),qty);
 }
});

test('robbery is authoritative, transfers exactly once and skips one to three scheduled turns',()=>{
 const waits=new Set(),losses=new Set();
 for(const n of [32,56,64])for(let seed=1;seed<=60;seed++){
  const s=game(n,seed,1);
  const p=s.players[0],id=stop(s,'robbery');
  p.shield=true;
  const dir=seed%2?-1:1;
  land(s,id,dir);
  const {loss,stay,hospital}=s.move;
  assert.equal(p.shield,true);
  assert.equal(s.map[hospital].kind,'hospital');
  assert.equal(p.pos,hospital);assert.equal(p.direction,dir);
  const d=t=>(t.xy[0]-s.map[id].xy[0])**2+(t.xy[1]-s.map[id].xy[1])**2;
  assert.equal(d(s.map[hospital]),Math.min(...s.map.filter(t=>t.kind==='hospital').map(d)));
  assert.equal(p.cash,30000-loss);assert.equal(s.droppedGold,loss);
  assert.ok(stay>=1&&stay<=3&&loss>=1000&&loss<=4800&&loss%100===0);
  waits.add(stay);losses.add(loss);
  assert.equal(p.status,'住院');assert.equal(p.skip,stay);
  assert.equal(timeForRoll(s),1140+116*6+1400);
  const restored=save(s);
  assert.equal(apply(restored,0,{a:'end'}),true);
  assert.equal(restored.round,2+stay);assert.equal(restored.players[0].skip,0);
  assert.equal(restored.players[0].pos,hospital);
  assert.equal(restored.players[0].cash,p.cash);
 }
 assert.equal(waits.size,3);assert.ok(losses.size>=25);
});

test('a later passer collects the pot once in either direction, not on another robbery',()=>{
 for(const dir of [-1,1]){
  const s=game(56,777,5),id=stop(s,'robbery');
  for(const i of [0,1]){
   land(s,id,dir);
   assert.equal(s.players[i].skip,s.move.stay);
   assert.equal(apply(s,i,{a:'end'}),true);
  }
  const pot=s.droppedGold;
  assert.equal(pot,60000-s.players[0].cash-s.players[1].cash);
  const dest=(id+3*dir+56)%56;
  const control=save(s);control.droppedGold=0;
  land(s,dest,dir);land(control,dest,dir);
  assert.equal(s.move.pickedUp,pot);
  assert.equal(s.players[2].cash-control.players[2].cash,pot);
  assert.equal(s.droppedGold,0);
  assert.ok(apply(s,2,{a:s.phase==='buy'?'skip':'end'}));
  land(s,dest,dir);
  assert.equal(s.move.pickedUp,undefined);
 }
});

test('robbery triggers immediate bankruptcy at the line, otherwise a loan accrues while in hospital',()=>{
 const ref=game(),id=stop(ref,'robbery');
 land(ref,id);
 const loss=ref.move.loss;
 const s=game(64,247,2,{floor:-loss});
 s.players[0].cash=0;land(s,id);
 assert.equal(s.phase,'over');assert.equal(s.winner,1);assert.equal(s.players[0].out,true);
 assert.equal(s.move.hospital,undefined);assert.equal(s.players[0].status,'破产');
 const solo=game(64,247,1);solo.players[0].cash=0;land(solo,id);
 const turns=solo.move.stay+1;
 assert.ok(apply(solo,0,{a:'end'}));
 let owed=loss;for(let j=0;j<turns;j++)owed+=Math.ceil(owed*3/100);
 assert.equal(solo.players[0].cash,-owed);
 assert.equal(solo.players[0].interestPaid,owed-loss);
});

test('complete new-scale tables finish without invalid actions on all routes and modes',()=>{
 for(const size of [32,56,64])for(const n of [1,2,6])for(const mode of [{rounds:12},{timed:true},{survival:true,ceiling:75000}]){
  let s=game(size,971+n,n,mode);
  for(let k=0;k<5000&&s.phase!=='over';k++){
   const m=botMove(s);
   if(s.timed&&m.a==='roll')s.remainingMs=Math.max(0,s.remainingMs-10000);
   assert.ok(apply(s,actor(s),m));
   if(k%19===0)s=save(s);
  }
  assert.equal(s.phase,'over');
  assert.ok(s.players.every((_,i)=>Number.isFinite(worth(s,i))));
 }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {mmss,voyageClock,voyageMs} from '../public/voyage.js';
import {options,newTable,lineup} from '../public/table.js';
import {create,actor,apply,botMove} from '../public/rules.js';

test('new tables use the 64-space timed edition with legacy preferences; explicit settings persist',()=>{
 const old={rounds:12,speed:3,bots:2,difficulty:'expert'};
 assert.deepEqual(newTable(old),{
  ...old,edition:3,revision:4,mapSize:64,timed:true,rounds:20,survival:false,floor:-15000,ceiling:300000
 });
 const quick=options({...newTable(old),mapSize:32,timed:false},2);
 assert.deepEqual(newTable(quick),quick);
 assert.equal(options({mapSize:'56',timed:'false'}).timed,false);
 assert.equal(options({mapSize:48}).mapSize,32);
 assert.equal(newTable().mapSize,64);
 assert.equal(newTable().edition,3);
 assert.equal(newTable().timed,true);
});
test('voyage clock is monotonic, pauses without drift and resumes across a new page',()=>{
 let now=2000;
 const timer=voyageClock(()=>now);
 timer.sync(voyageMs,false);now+=7800;
 assert.equal(mmss(timer.left()),'20:00');
 timer.running(true);now+=37001;
 assert.equal(mmss(timer.left()),'19:23');
 timer.running(true);now+=999;timer.running(false);
 now+=240000;
 assert.equal(timer.left(),1162000);
 const copy=voyageClock(()=>now);copy.sync(timer.left());
 now+=1161999;assert.equal(mmss(copy.left()),'00:01');
 now+=300;assert.equal(mmss(copy.left()),'00:00');
 assert.equal(copy.left(),0);
 copy.sync(42000);now+=2000;
 assert.equal(copy.left(),40000);
});

test('legacy 56-space games still run 20 real minutes at 3x speed, closing on equal turns',()=>{
 for(const n of [1,2,4,6]){
  const cfg=options({timed:true,mapSize:56,bots:0,speed:3});
  const roster=lineup(Array.from({length:n},(_,i)=>'玩家'+i),cfg);
  const s=create(roster,{...cfg,seed:43427});
  const turns=roster.map(()=>0);
  let elapsed=0;
  const timer=voyageClock(()=>elapsed);
  timer.sync(s.remainingMs);
  for(let j=0;j<5000&&s.phase!=='over';j++){
   const m=botMove(s),i=actor(s);
   if(m.a==='roll'){turns[i]++;elapsed+=8700;}
   else if(['buy','end','skip'].includes(m.a))elapsed+=2100;
   else elapsed+=190;
   s.remainingMs=timer.left();
   assert.equal(apply(s,i,m),true);
   if(elapsed<1200000)assert.notEqual(s.phase,'over');
  }
  assert.equal(s.phase,'over');
  assert.ok(elapsed>=1200000&&elapsed<1280000);
  assert.equal(new Set(turns).size,1);
  assert.ok(turns[0]>0);
 }
});

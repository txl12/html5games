import {test} from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {createServer} from 'node:http';
import {mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {DatabaseSync} from 'node:sqlite';
import {setTimeout as sleep} from 'node:timers/promises';
import WebSocket from 'ws';
import {mount} from '../server.js';

const minutes20=1200000;
const timed={timed:true,mapSize:56,rounds:20,bots:0,speed:3};

async function fixture(t){
 const dir=await mkdtemp(join(tmpdir(),'fortune-bay-clock-'));
 const peers=new Set();
 let http,url,flush;
 async function open(){
  http=createServer();
  flush=mount(http,'/bay/',dir);
  http.listen(0,'127.0.0.1');
  await once(http,'listening');
  url='ws://127.0.0.1:'+http.address().port+'/bay/ws';
 }
 async function stop(){
  if(!http)return;
  const done=once(http,'close');
  for(const ws of peers)ws.terminate();
  http.close();await done;http=null;
 }
 t.after(async()=>{await stop();await rm(dir,{recursive:true,force:true});});
 // The only mutable SQLite file is the freshly created temp fixture. We
 // edit the saved interval to exercise expiry through the real room timer.
 function snapshot(code,edit){
  if(edit)assert.equal(http,null);
  const db=new DatabaseSync(join(dir,'bay.sqlite'));
  try{
   const row=db.prepare('SELECT body FROM matches WHERE code=?').get(code);
   const r=JSON.parse(row.body);
   if(edit){
    edit(r);
    db.prepare('UPDATE matches SET body=? WHERE code=?').run(JSON.stringify(r),code);
   }
   return r;
  }finally{db.close();}
 }
 async function connect(){
  const ws=new WebSocket(url),queue=[];
  let wake;
  ws.on('message',raw=>{queue.push(JSON.parse(raw));wake?.();});
  ws.on('close',()=>peers.delete(ws));peers.add(ws);await once(ws,'open');
  function next(type='room',check=()=>true){
   return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>{wake=null;reject(new Error('No '+type+' received'));},5000);
    wake=()=>{
     const idx=queue.findIndex(m=>m.type===type&&check(m));
     if(idx>=0){clearTimeout(timer);wake=null;resolve(queue.splice(0,idx+1).at(-1));}
    };
    wake();
   });
  }
  const send=(type,args)=>ws.send(JSON.stringify({type,...args}));
  return {send,next,request(type,args){send(type,args);return next();},
   async drop(){if(ws.readyState===3)return;const close=once(ws,'close');ws.close();await close;}};
 }
 await open();
 return {connect,stop,open,snapshot,flush:()=>flush()};
}

test('online time is shared, cannot be reset by the client, and pauses when the last human leaves',async t=>{
 const f=await fixture(t);
 const a=await f.connect(),b=await f.connect();
 const {code,token}=await a.request('create',{config:{...timed,remainingMs:9}});
 const {token:mate}=await b.request('join',{code});
 await a.next();
 const first=await a.request('start');
 const peer=await b.next();
 assert.equal(first.config.timed,true);
 assert.equal(first.config.mapSize,56);
 assert.equal(first.state.lots.length,56);
 assert.equal(first.state.timed,true);
 assert.ok(first.state.remainingMs<=minutes20&&first.state.remainingMs>minutes20-1000);
 assert.deepEqual(peer.state,first.state);
 await sleep(65);
 const acted=await a.request('action',{a:'item',k:0,rev:first.rev,remainingMs:minutes20,timed:false});
 assert.deepEqual((await b.next()).state,acted.state);
 assert.ok(acted.state.remainingMs<first.state.remainingMs-35);
 const c=await f.connect();
 await sleep(65);
 const same=await c.request('resume',{code,token});
 assert.equal(same.rev,acted.rev);
 assert.ok(same.state.remainingMs<acted.state.remainingMs-35);
 assert.deepEqual((await b.next()).state,same.state);
 await c.drop();
 const one=await b.next();
 assert.deepEqual(one.online,[false,true]);
 await sleep(80);
 f.flush();
 const checkpoint=f.snapshot(code).state.remainingMs;
 assert.ok(checkpoint<one.state.remainingMs-45);
 await b.drop();
 const paused=f.snapshot(code).state.remainingMs;
 assert.ok(paused<=checkpoint);
 await sleep(300);
 const reopened=await (await f.connect()).request('resume',{code,token:mate});
 assert.equal(reopened.rev,acted.rev);
 assert.ok(reopened.state.remainingMs<=paused);
 assert.ok(paused-reopened.state.remainingMs<160,'empty time must not be billed');
 assert.equal(reopened.state.players[0].compass,true);
 await f.stop();
 const saved=f.snapshot(code);
 await sleep(230);await f.open();
 const reload=await (await f.connect()).request('resume',{code,token});
 assert.ok(saved.state.remainingMs>=reload.state.remainingMs);
 assert.ok(saved.state.remainingMs-reload.state.remainingMs<150,'restart consumed time');
 assert.deepEqual(reload.state.lots,saved.state.lots);
});

test('expiry interrupts an idle timer without a new revision and closes after each remaining seat finishes',async t=>{
 const f=await fixture(t);
 const a=await f.connect(),b=await f.connect();
 const {code,token}=await a.request('create',{config:timed});
 const {token:mate}=await b.request('join',{code});
 await a.next();
 const started=await a.request('start');
 await f.stop();
 f.snapshot(code,r=>{r.state.remainingMs=510;r.state.phase='end';});
 await f.open();
 const host=await f.connect(),guest=await f.connect();
 const first=await host.request('resume',{code,token});
 assert.ok(first.state.remainingMs>0&&first.state.remainingMs<=510);
 const together=await guest.request('resume',{code,token:mate});
 assert.deepEqual((await host.next()).state,together.state);
 const zero=await host.next('room',r=>r.state.remainingMs===0);
 assert.equal(zero.rev,started.rev);
 assert.equal(zero.state.phase,'end');
 assert.ok(zero.timeout>0&&zero.timeout<=12000);
 assert.deepEqual((await guest.next()).state,zero.state);
 for(const c of [host,guest])assert.match((await c.next('alert')).text,/本轮后结算/);
 const next=await host.request('action',{a:'end',rev:zero.rev});
 assert.equal(next.state.phase,'roll');
 assert.equal(next.state.turn,1);
 assert.equal(next.state.round,1);
 assert.equal(next.state.remainingMs,0);
 await guest.next();
 await sleep(90);
 const guided=await guest.request('action',{a:'item',k:0,rev:next.rev});
 assert.ok(guided.timeout<next.timeout-40,'using an item restarted the final-turn timer');
 const rolled=await guest.request('action',{a:'roll',rev:guided.rev});
 assert.equal(rolled.state.phase,'buy');
 await sleep(rolled.delay+50);
 const over=await guest.request('action',{a:'skip',rev:rolled.rev});
 assert.equal(over.state.phase,'over');
 assert.equal(over.state.remainingMs,0);
 assert.equal(over.state.ranking.length,2);
 await host.next('room',r=>r.state.phase==='over');
 assert.equal((await host.request('again')).state,null);
 const restarted=await host.request('start');
 assert.equal(restarted.state.phase,'roll');
 assert.ok(restarted.state.remainingMs>minutes20-1000);
});

test('an absent player cannot keep a timed game open by repeatedly reconnecting after the bell',async t=>{
 const f=await fixture(t),a=await f.connect();
 const {code,token}=await a.request('create',{config:timed});
 const begun=await a.request('start');
 await f.stop();
 f.snapshot(code,r=>{r.state.remainingMs=0;r.closingLeft=700;});
 await f.open();
 const first=await f.connect();
 const active=await first.request('resume',{code,token});
 assert.ok(active.timeout>0&&active.timeout<=700);
 await sleep(96);
 await first.drop();
 await sleep(100);
 const other=await f.connect();
 const returned=await other.request('resume',{code,token});
 assert.ok(returned.timeout<active.timeout-50);
 const rolled=await other.next('room',r=>r.last?.a==='roll');
 assert.ok(rolled.rev>begun.rev&&rolled.last.auto);
 const over=await other.next('room',r=>r.state.phase==='over');
 assert.equal(over.rev,rolled.rev+1);
 assert.ok(over.last.auto);
 assert.equal(over.state.remainingMs,0);
});

test('round-limited rooms retain their rules and old saves never acquire a running clock',async t=>{
 const f=await fixture(t),a=await f.connect();
 const {code,token}=await a.request('create',{config:{timed:false,mapSize:32,rounds:12}});
 const first=await a.request('start');
 assert.equal(first.state.lots.length,32);
 assert.equal(first.state.rounds,12);
 assert.ok(!first.state.timed);
 await f.stop();
 f.snapshot(code,r=>{
  for(const k of ['mapSize','timed'])delete r.config[k];
  delete r.state.timed;delete r.state.remainingMs;
  r.state.round=12;r.state.phase='end';
 });
 await f.open();
 const p=await f.connect();
 const old=await p.request('resume',{code,token});
 assert.ok(!old.state.timed);
 assert.equal(old.state.remainingMs,undefined);
 assert.equal(old.state.lots.length,32);
 assert.ok(old.timeout>50000);
 assert.equal((await p.request('action',{rev:old.rev,a:'end'})).state.phase,'over');
});

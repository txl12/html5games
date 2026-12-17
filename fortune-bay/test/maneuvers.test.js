import test from 'node:test';
import assert from 'node:assert/strict';
import {newTable,options,lineup} from '../public/table.js';
import {apply,actor,botMove,choices,create,hydrate,previewMove,items,rent} from '../public/rules.js';

function game(n=3,size=64,params={}){
 const config=options({...newTable(),timed:false,bots:0,mapSize:size,...params},n);
 return create(lineup(Array(n).fill(''),config),{...config,seed:712});
}
const act=(s,a,k,target)=>assert.ok(apply(s,s.turn,{a,k,target}),[a,k,target].join('/'));
const stop=(s,kind)=>s.map.find(t=>t.kind===kind).id;
const save=s=>hydrate(JSON.parse(JSON.stringify(s)));
const roll=(s,n)=>{
 s.players[s.turn].items=[9];act(s,'item',9,n);act(s,'roll');
};

test('target and item validation is atomic, including wrong seats, inactive targets and same-cell swaps',()=>{
 const s=game(6);s.players[0].items=[6,7,8,9,0];
 Object.assign(s.players[2],{pos:13,skip:2,status:'住院'});
 Object.assign(s.players[3],{pos:21,status:'监禁'});
 Object.assign(s.players[4],{out:true});s.players[5].cash=0;
 const before=save(s);
 for(const k of [6,7,8,9])for(const target of [undefined,null,true,[],{},'2',-1,1.5,999]){
  assert.equal(apply(s,0,{a:'item',k,target}),false);
 }
 for(const [k,target] of [[6,0],[6,13],[7,0],[7,1],[7,2],[7,3],[7,4],[8,0],[8,2],[8,3],[8,4],[8,5],[9,1],[9,13],[0,4]]){
  assert.equal(apply(s,0,{a:'item',k,target}),false);
 }
 assert.equal(apply(s,1,{a:'item',k:8,target:0}),false);
 assert.deepEqual(s,before);
 act(s,'item',6,1);assert.equal(apply(s,0,{a:'item',k:9,target:6}),false);
 assert.deepEqual(s.players[0].items,[7,8,9,0]);assert.ok(s.used.item);
});

test('barriers are placed along the travel direction, cannot stack, replace previous ones and spare the owner',()=>{
 const s=game(),p=s.players[0];p.pos=2;p.direction=-1;
 s.blocks=[{id:24,owner:0},{id:63,owner:1}];
 act(s,'buyItem',6);
 assert.equal(apply(s,0,{a:'item',k:6,target:63}),false);
 act(s,'item',6,1);
 assert.deepEqual(s.blocks,[{id:63,owner:1},{id:1,owner:0}]);
 assert.deepEqual(previewMove(s,0,6),{steps:3,to:63,barrier:{id:63,owner:1}});
 assert.deepEqual(previewMove(s,1,4),{steps:1,to:1,barrier:{id:1,owner:0}});
 assert.deepEqual(save(s).blocks,s.blocks);
});

test('only the first barrier counts, even before start or the bank, and rent is paid exactly once',()=>{
 for(const size of [32,56,64])for(const dir of [-1,1])for(const port of [0,size/2]){
  const s=game(3,size),p=s.players[0];
  const prev=d=>(port-dir*d+size)%size;
  const gap=[1,2,3,4,5,6,7,8].find(d=>s.map[prev(d)].kind==='land');
  const id=prev(gap);p.direction=dir;p.pos=prev(gap+1);
  s.lots[id]={owner:1,level:2};
  s.blocks=[{id:port,owner:2},{id,owner:1}];
  const fee=rent(s,id);roll(s,12);
  assert.equal(s.move.steps,1);assert.equal(s.move.to,id);assert.equal(s.move.remote,12);
  assert.deepEqual(s.move.barrier,{id,owner:1});assert.deepEqual(s.blocks,[{id:port,owner:2}]);
  assert.equal(p.cash,30000-fee);assert.equal(s.players[1].cash,30000+fee);
  assert.equal(p.lastPort,-1);assert.equal(p.tickets,1);
 }
});

test('barrier on a hazard resolves normally, and coins beyond it are never picked up',()=>{
 const s=game(),p=s.players[0],id=stop(s,'robbery');
 p.pos=(id+62)%64;s.blocks=[{id,owner:2}];s.droppedGold=1300;
 roll(s,9);
 assert.equal(s.move.to,id);assert.equal(s.move.steps,2);assert.equal(s.map[p.pos].kind,'hospital');
 assert.equal(s.droppedGold,1300+s.move.loss);assert.equal(s.blocks.length,0);
 const r=game();r.droppedGold=1800;r.players[0].pos=(id+62)%64;
 r.blocks=[{id:(id+63)%64,owner:1}];roll(r,12);
 assert.equal(r.droppedGold,1800);assert.equal(r.move.pickedUp,undefined);
});

test('remote dice pick every legal total in both directions, survive a reload and do not modify the next roll',()=>{
 for(const dir of [1,-1])for(let total=2;total<=12;total++){
  let s=game();s.players[0].direction=dir;act(s,'buyItem',9);act(s,'item',9,total);
  s=save(s);
  const predicted=previewMove(s,0,total);act(s,'roll');
  assert.equal(s.move.to,predicted.to);assert.equal(s.move.steps,total);
  assert.ok(s.dice.every(x=>x>=1&&x<=6));assert.equal(s.dice[0]+s.dice[1],total);
  assert.equal(s.players[0].remote,undefined);
 }
});

test('swap transfers positions only, without crossing ports, triggering a barrier or landing on a jail',()=>{
 const s=game(),[p,q]=s.players;
 q.pos=stop(s,'jail');p.pos=stop(s,'bank');q.direction=-1;
 s.blocks=[{id:q.pos,owner:2}];s.droppedGold=1400;
 act(s,'buyItem',7);
 const prev=structuredClone(s.players);
 act(s,'item',7,1);
 assert.equal(s.phase,'roll');assert.equal(s.move,null);
 assert.equal(p.pos,prev[1].pos);assert.equal(q.pos,prev[0].pos);
 assert.equal(p.direction,1);assert.equal(q.direction,-1);assert.equal(p.skip,0);
 assert.equal(p.lastPort,-1);assert.equal(q.lastPort,-1);
 assert.equal(p.cash,prev[0].cash);assert.equal(q.cash,prev[1].cash);
 assert.equal(s.blocks.length,1);assert.equal(s.droppedGold,1400);
 assert.equal(s.interaction.to,p.pos);assert.equal(s.interaction.from,q.pos);
});

test('snatch is capped, paid only from positive cash, guarded automatically, and can cause bankruptcy',()=>{
 for(const balance of [1,4321,120000]){
  const s=game(),[p,q]=s.players;q.cash=balance;
  act(s,'buyItem',8);const before=p.cash;
  const amount=Math.min(3000,Math.ceil(balance/10));
  assert.ok(apply(s,0,{a:'item',k:8,target:1,amount:800000}));
  assert.equal(p.cash,before+amount);assert.equal(q.cash,balance-amount);assert.equal(s.interaction.amount,amount);
 }
 const s=game(),[p,q]=s.players;p.items=[8,8];q.items=[4,4,5];
 act(s,'item',8,1);assert.ok(s.interaction.blocked);
 assert.deepEqual(p.items,[8]);assert.deepEqual(q.items,[4,5]);assert.equal(q.cash,30000);
 const r=game(3,64,{floor:1000});r.players[1].cash=1050;r.blocks=[{id:2,owner:1}];
 act(r,'buyItem',8);act(r,'item',8,1);
 assert.ok(r.players[1].out);assert.equal(r.blocks.length,0);assert.equal(r.phase,'roll');
});

test('solo tables support self-stopping and never sell or award multiplayer-only cards',()=>{
 const s=game(1);assert.ok(!choices(s).some(c=>c.a==='buyItem'&&[7,8].includes(c.k)));
 act(s,'buyItem',6);act(s,'item',6,1);act(s,'roll');
 assert.equal(s.move.steps,1);assert.equal(s.move.barrier.owner,0);
 for(let n=1;n<=80;n++){
  const r=game(1);r._rng=n*88651;r.players[0].items=[];
  const id=stop(r,'gift');r.players[0].pos=(id+58)%64;r.players[0].compass=true;act(r,'roll');
  assert.equal(items[r.players[0].items[0]].duel,undefined);
 }
});

test('bots choose legal targets, use both offensive and movement cards, and finish six-seat games',()=>{
 const seen=new Set();
 for(const size of [32,56,64]){
  let s=game(6,size,{difficulty:'expert',rounds:32});
  for(let count=0;count<2400&&s.phase!=='over';count++){
   const i=actor(s),c=botMove(s);
   if(c.a==='item'&&c.k>=6){seen.add(c.k);assert.ok(Number.isInteger(c.target));}
   assert.ok(apply(s,i,c));
   if(count%33===0)s=save(s);
  }
  assert.equal(s.phase,'over');assert.deepEqual(s.blocks,[]);
 }
 assert.ok(seen.has(9)&&seen.has(8));
});

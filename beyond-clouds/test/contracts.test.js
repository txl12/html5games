import {test} from 'node:test';
import assert from 'node:assert/strict';
import {contracts,jobAction,observeJobs,tracked} from '../public/contracts.js';
import {create,restore,action} from '../public/voyage.js';
import {locations,neighbors} from '../public/atlas.js';

function place(s,id,seat){
  const {x,y,z,island}=locations[id];
  Object.assign(s.players[seat],{land:island,x,y,z});
}
function use(s,i){
  action(s,i,{a:'use'});
  observeJobs(s);
}
const job=(s,id,op='take',seat=0)=>jobAction(s,seat,{a:'job',op,id});

test('crew can split all twelve stories, save, settle once and receive the advertised reward',()=>{
  for(const [id,c] of contracts.entries()){
    let s=create();
    s.online=[true,true];
    job(s,id);
    job(s,id,'claim');
    assert.equal(s.jobs.records[id].done,false);
    assert.equal(tracked(s).site,c.steps[0].site);
    for(const [j,step] of c.steps.entries()){
      s=restore(structuredClone(s));
      s.online=[true,true];
      const i=j%2;
      if(step.site>=0)place(s,step.site,i);
      if(step.rule==='fly'){
        s.ship.auto=true;s.ship.x=500;s.time+=10;observeJobs(s);
        assert.equal(s.jobs.records[id].step,0);
        s.ship.auto=false;observeJobs(s);
        s.time+=8;s.ship.x=910;
      }else if(step.rule==='light'||step.rule==='night'){
        s.ship.docked=step.island;s.clock=12;
        observeJobs(s);assert.equal(s.jobs.records[id].step,j);
        s.clock=19.7;
      }else if(step.rule==='final'){
        s.lit=[1,4,6,2];use(s,i);
      }else if(step.rule==='fish'){
        // A mate fishing somewhere else shares both the bag and notification.
        place(s,neighbors[0].find(o=>o.kind==='fish').id,1);
        for(const seat of [1,0]){
          use(s,seat);s.time=s.players[seat].fish+.32;use(s,seat);
          if(seat)assert.equal(s.jobs.records[id].step,0);
        }
      }else if(['chest','letter','harvest'].includes(step.rule))use(s,i);
      observeJobs(s);
      assert.equal(s.jobs.records[id].step,j+1,c.title);
    }
    const bag=[...s.bag];
    if(c.cost)bag[c.cost[0]]-=c.cost[1];
    bag[c.reward[0]]+=c.reward[1];
    job(s,id,'claim',1);job(s,id,'claim',0);
    assert.deepEqual(s.bag,bag);
    assert.equal(tracked(s),null);
  }
});

test('parallel tracking, invalid ids, missing delivery goods and legacy worlds',()=>{
  const s=create();observeJobs(s);
  assert.equal(tracked(s),null);
  for(const id of [null,{},-1,'__proto__',999])job(s,id);
  assert.deepEqual(s.jobs.records,{});
  job(s,0);job(s,1);
  assert.equal(s.jobs.pin,1);
  job(s,0,'track');assert.equal(s.jobs.pin,0);
  place(s,tracked(s).site,0);use(s,0);
  place(s,tracked(s).site,0);observeJobs(s);
  s.bag[0]=0;job(s,0,'claim');
  assert.equal(s.jobs.records[0].done,false);
  assert.equal(s.bag[1],0);
});

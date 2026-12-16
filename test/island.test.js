import test from 'node:test';
import assert from 'node:assert/strict';
import {make,input,tick,sites,near,restore,saved} from '../public/island.js';

test('collect, build, reload, catch, cook and leave together using only controls',()=>{
  let s=make();
  function wait(frames){while(frames-->0)tick(s);}
  function visit(i,seat=0){
    const [x,z]=sites[i],p=s.people[seat];
    for(let frame=0;frame<400;frame++){
      const dx=x-p.x,dz=z-p.z;
      if(Math.hypot(dx,dz)<.43)break;
      input(s,seat,(Math.abs(dx)>.07?(dx<0?1:2):0)|(Math.abs(dz)>.07?(dz<0?4:8):0));
      tick(s);
    }
    input(s,seat,0);
    assert.equal(near(s,p),i);
    input(s,seat,'use');
    assert.equal(p.job,i);
    if(i===3||i===4){
      while(s.time<p.done)tick(s);
      input(s,seat,'use');
    }
    wait(100);
  }
  for(const i of [5,6,12,0,7,9,10,1])visit(i);
  assert.equal(s.stage,2);
  s=restore(JSON.parse(JSON.stringify(saved(s))));
  visit(3);visit(4,1);visit(1);
  assert.equal(s.stage,3);
  for(const i of [5,6,8,11,13,14,2])visit(i);
  assert.equal(s.stage,4);
  visit(2);
  assert.equal(s.won,false);
  visit(2,1);
  assert.equal(s.won,true);
});

test('reject malformed saves and refuse double claiming a resource',()=>{
  const s=make();
  assert.equal(restore({...saved(s),stage:99}),null);
  assert.equal(restore({...saved(s),bag:[-1,0,0,0]}),null);
  for(const p of s.people)p.x=-5;
  input(s,0,'use');input(s,1,'use');
  for(let i=0;i<80;i++)tick(s);
  assert.deepEqual(s.bag,[2,0,0,0]);
});

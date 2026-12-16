import {test} from 'node:test';
import assert from 'node:assert/strict';
import {make,status,tick,input,clear,view,stations} from '../public/dive.js';

test('pilot and engineer have independent controls, cooldowns and safe snapshots',()=>{
  const s=make();
  input(s,0,1);assert.equal(s.echo,-20);
  input(s,1,16);assert.deepEqual(s.keys,[1,0]);
  input(s,1,1);assert.equal(s.energy,86);
  input(s,1,0);input(s,1,1);assert.equal(s.energy,86);
  const before=view(s);
  clear(s,1);assert.deepEqual(before.keys,[1,1]);assert.deepEqual(s.keys,[1,0]);
  clear(s,0);assert.deepEqual(s.keys,[0,0]);
});

test('arm alone cannot complete a recovery at a distance',()=>{
  const s=make();
  input(s,1,3);
  for(let i=0;i<600;i++)tick(s);
  assert.equal(s.stage,0);assert.equal(s.work,0);
});

test('entire voyage from launch to all three samples and docking via controls only',()=>{
  const s=make(),visited=[];
  for(let i=0;i<60*150&&!s.won;i++){
    const {goal,distance,pulse,inZone}=status(s);
    const dx=goal.x-s.x,dy=goal.y-s.y;
    let engineering=0;
    if(!s.found&&pulse>4.1)engineering|=1;
    if(distance>650&&s.t-s.surge>5.2&&s.energy>69)engineering|=4;
    if(s.found&&inZone)engineering|=2;
    input(s,1,engineering);
    const helm=distance<104?16:(Math.abs(dx)>58?(dx>0?2:1):0)|(Math.abs(dy)>55?(dy>0?8:4):0);
    input(s,0,helm);
    tick(s);
    if(s.stage>visited.length)visited.push(goal.name);
    assert.ok(s.energy>=0&&s.energy<=100);
  }
  assert.deepEqual(visited,stations.map(o=>o.name));
  assert.ok(s.won);
  const end=view(s);
  tick(s);assert.deepEqual(view(s),end);
});

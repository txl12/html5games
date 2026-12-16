import assert from 'node:assert/strict';
import {test} from 'node:test';
import {create,arrive,tick,action,bearing,diff,restore} from '../public/voyage.js';
import {islands} from '../public/atlas.js';
import {courses,raceAction,raceTick,raceHud} from '../public/regatta.js';

function challenge(s,course,boost){
  arrive(s,course.island);
  const before=s.bag[4];
  action(s,0,{a:'race',op:'start',id:course.id});
  let crossed=0;
  // Only the same steering, throttle, altitude and boost offered to a player.
  // The ship starts pointing north at the course's home pier.
  for(let frame=0;frame<30*180&&s.race;frame++){
    const b=s.ship,{target}=raceHud(s,0);
    const turn=diff(bearing(b,target),b.h),height=target.y-b.y;
    tick(s,[{
      x:Math.abs(turn)>.04?-Math.sign(turn):0,
      y:Math.abs(turn)<.47?1:0,
      up:Math.abs(height)>1?Math.sign(height):0,
      boost,
    }]);
    if(s.race){
      assert.ok(s.race.next>=crossed&&s.race.next<=crossed+1);
      crossed=s.race.next;
    }
  }
  assert.equal(crossed,course.gates.length-1,course.name);
  assert.equal(s.race,null);
  assert.equal(raceHud(s,0),null);
  return s.bag[4]-before;
}

for(const c of courses)test(c.name+' can be flown from its pier with starter controls, then replayed',()=>{
  let s=create();
  assert.equal(challenge(s,c,false),c.reward);
  const record=s.raceBest[c.id];
  assert.ok(record>15&&record<180);
  s=restore(structuredClone(s));
  s.online[0]=true;
  assert.equal(challenge(s,c,true),0);
  assert.ok(s.raceBest[c.id]<record);
  for(const g of c.gates){
    for(const o of islands){
      const d=Math.hypot(o.x-g.x,o.z-g.z);
      assert.ok(d>o.r+c.radius||g.y>o.y+c.radius+70,'gate overlaps '+o.name);
    }
  }
});

test('only the pilot starts, only a mate can widen a gate, and autopilot aborts',()=>{
  const s=create();
  s.online[1]=true;
  const start={a:'race',op:'start',id:0},assist={a:'race',op:'assist'};
  assert.equal(raceAction(s,1,start).fx,'error');
  assert.equal(raceAction(s,0,{...start,id:1000}).fx,'error');
  raceAction(s,0,start);
  assert.equal(raceAction(s,0,assist).fx,'error');
  const [{x,y,z}]=courses[0].gates;
  Object.assign(s.ship,{x,y:y+courses[0].radius+10,z});
  raceTick(s);assert.equal(s.race.next,0);
  raceAction(s,1,assist);
  raceTick(s);assert.equal(s.race.next,1);
  assert.equal(s.race.wide,false);
  assert.equal(raceAction(s,1,assist).fx,'error');
  s.time+=13;
  assert.equal(raceAction(s,1,assist).fx,'glide');
  s.ship.auto=true;raceTick(s);
  assert.equal(s.race,null);
  assert.equal(s.bag[4],0);
});

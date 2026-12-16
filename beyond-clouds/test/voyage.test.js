import test from 'node:test';
import assert from 'node:assert/strict';
import {islands,neighbors,towers,dock} from '../public/atlas.js';
import {create,restore,dt,tick,action,neutral,distance,closest,worldPos,currentGoal,tuneFor,prompt} from '../public/voyage.js';

const use=(s,i,a='use',k)=>action(s,i,{a,k});
function wait(s,n=1,i=0,keys={}){
  const inputs=[neutral(),neutral()];
  Object.assign(inputs[i],keys);
  for(let t=0;t<n;t++)tick(s,inputs);
}
function sail(s,i,id){
  use(s,i,'route',id);
  assert.equal(s.ship.target,id);
  for(let t=0;t<150/dt&&s.ship.auto;t++)tick(s,[]);
  assert.equal(s.ship.docked,id,'航线未能自动停靠 '+islands[id].name);
  assert.equal(distance(s.ship,dock(islands[id])),0);
  assert.equal(s.ship.y,islands[id].y);
}

// Drive both axes through the simulation, using main street and side roads.
// No teleportation, inventory edits or direct calls to interaction handlers.
function walk(s,i,x,z){
  const p=s.players[i];
  for(let t=0;t<1500;t++){
    const dx=x-p.x,dz=z-p.z,d=Math.hypot(dx,dz);
    if(d<.38)return;
    wait(s,1,i,{x:dx/d,y:-dz/d,boost:true});
  }
  assert.fail('Walk blocked '+JSON.stringify({target:[x,z],position:[p.x,p.z],island:p.land}));
}
function visit(s,i,kind,work,item){
  const id=s.players[i].land,isle=islands[id];
  const obj=neighbors[id].find(o=>o.kind===kind&&(item===undefined||o.item===item));
  assert.ok(obj);
  const branch=isle.z+(obj.z-isle.z)*.69;
  walk(s,i,isle.x,branch);
  walk(s,i,obj.x,obj.z);
  assert.equal(closest(s,i)?.id,obj.id);
  use(s,i);
  if(work)work(obj);
  walk(s,i,isle.x,branch);
}
function catchFish(s,i){
  visit(s,i,'fish',()=>{
    const p=s.players[i],start=s.bag[2];
    use(s,i);assert.equal(s.bag[2],start,'early strike');
    use(s,i);
    assert.ok(p.fish>s.time);
    while(s.time<p.fish)tick(s,[]);
    assert.match(prompt(s,i),/收线/);
    use(s,i);
    assert.equal(s.bag[2],start+2);
  });
}
test('manual steering, handover, autopilot override and walking the gangway both ways',()=>{
  const s=create();s.online[1]=true;
  use(s,1,'helm');assert.equal(s.ship.pilot,0);
  assert.match(s.players[0].tip,/搭档想接过船舵/);
  use(s,0,'helm');assert.equal(s.ship.pilot,1);
  assert.notEqual(s.players[0].x,s.players[1].x);
  use(s,1,'route',1);assert.ok(s.ship.auto);
  wait(s,30,1,{x:.32,y:1,up:1,boost:true});
  assert.equal(s.ship.auto,false);
  assert.ok(s.ship.y>148&&s.ship.z<468&&s.ship.h<0);
  sail(s,1,0);
  use(s,1,'helm');
  for(let k=0;k<170&&s.players[1].land===-1;k++)wait(s,1,1,{y:1});
  assert.equal(s.players[1].land,0);
  assert.equal(s.players[0].land,-1);
  assert.ok(distance(worldPos(s,0),s.ship)<3);
  wait(s,30,1,{y:-1});
  assert.equal(s.players[1].land,-1);
  use(s,1,'jump');wait(s,8,1);
  use(s,1,'jump');assert.equal(s.players[1].glide,true);
  wait(s,120);assert.equal(s.players[1].air,false);
});
test('collect resources, share a catch, tune four towers and wake the sky whale',()=>{
  let s=create();s.online[1]=true;
  assert.equal(currentGoal(s),0);
  sail(s,0,0);
  use(s,0);use(s,1);
  visit(s,0,'guide');
  assert.ok(s.guide);
  visit(s,0,'gather',()=>{
    const n=s.bag[0];use(s,0);
    assert.equal(s.bag[0],n,'harvest cooldown');
  },0);
  visit(s,0,'gather',null,3);
  visit(s,1,'chest',()=>{
    const n=s.bag[1];use(s,1);
    assert.equal(s.bag[1],n,'no repeated chest rewards');
  });
  catchFish(s,1);
  use(s,1,'cook');
  assert.ok(s.players.every(p=>p.boost>s.time));
  catchFish(s,0);visit(s,0,'shop');
  assert.equal(s.fox,true);
  use(s,0,'board');use(s,1,'board');
  for(const [j,k] of towers.entries()){
    const pilot=j%2,scout=1-pilot;
    assert.equal(currentGoal(s),k);
    sail(s,pilot,k);
    use(s,scout);
    visit(s,scout,'chest');
    visit(s,scout,'tower',obj=>{
      const tune=tuneFor(k);
      assert.equal(s.players[scout].doing,obj.id);
      use(s,scout,'note',tune[0]);
      use(s,scout,'note',(tune[1]+1)%3);
      assert.deepEqual(s.players[scout].tune,[]);
      for(const key of tune)use(s,scout,'note',key);
      assert.deepEqual(s.lit,towers.slice(0,j+1));
      assert.equal(s.players[scout].doing,-1);
    });
    use(s,scout,'board');use(s,pilot,'helm');
    if(j===1){
      s=restore(JSON.parse(JSON.stringify(s)));
      assert.deepEqual(s.online,[false,false]);
      assert.deepEqual(s.lit,towers.slice(0,2));
      s.online.fill(true);
    }
  }
  assert.equal(currentGoal(s),3);
  sail(s,0,3);use(s,1);
  visit(s,1,'gate',()=>{
    assert.equal(s.finished,true);
    assert.equal(currentGoal(s),-1);
    assert.equal(s.whale,s.time);
    const score=s.bag[4];use(s,1);assert.equal(s.bag[4],score);
  });
});
test('every chart destination is reachable, visiting twice never duplicates discovery rewards',()=>{
  const s=create();
  for(const o of islands)sail(s,0,o.id);
  sail(s,0,0);
  assert.equal(s.visits.length,islands.length);
  assert.equal(s.bag[4],islands.length);
});
test('workbench upgrades and planter harvest consume only earned resources',()=>{
  const s=create();
  use(s,0,'build');
  assert.equal(s.level,0);
  for(let i=0;i<4;i++){
    sail(s,0,i);
    use(s,0);
    visit(s,0,'gather',null,0);
    visit(s,0,'gather',null,1);
    if(i<=1)visit(s,0,'gather',null,3);
    if(i===1)catchFish(s,0);
    use(s,0,'board');
  }
  for(let j=1;j<=3;j++){
    use(s,0,'build');
    assert.equal(s.level,j);
  }
  const [,,,flowers,sand]=s.bag;
  use(s,0,'crop');
  assert.equal(s.bag[4],sand);
  wait(s,Math.ceil(71/dt));
  use(s,0,'crop');
  assert.equal(s.bag[3],flowers+1);
  assert.equal(s.bag[4],sand+1);
  use(s,0,'crop');
  assert.equal(s.bag[4],sand+1);
});
test('manual undocking clears the pier and permits a later second landing',()=>{
  const s=create();
  sail(s,0,0);
  const event=s.players[0].serial;
  wait(s,75,0,{y:-1,boost:true});
  assert.equal(s.ship.docked,-1);
  assert.ok(distance(s.ship,dock(islands[0]))>55);
  assert.equal(s.players[0].serial,event);
  for(let t=0;t<180&&s.ship.docked===-1;t++)wait(s,1,0,{y:1,boost:true});
  assert.equal(s.ship.docked,0);
  assert.equal(s.bag[4],1);
});

test('approaches from every island dock smoothly at top speed and permit manual override',()=>{
  for(const from of islands){
    for(const to of islands){
      if(from===to)continue;
      const s=create(),b=s.ship;
      s.level=3;Object.assign(b,dock(from),{docked:from.id});
      use(s,0,'route',to.id);
      for(let t=0;t<3300&&b.auto;t++){
        const {x,y,z}=b;
        tick(s,[]);
        assert.ok(Math.hypot(b.x-x,b.y-y,b.z-z)<5.5,'sudden movement '+from.id+' -> '+to.id);
      }
      assert.equal(b.docked,to.id);
    }
  }
  const s=create();
  use(s,0);
  for(let t=0;t<700&&!s.ship.berth;t++)tick(s,[]);
  assert.ok(s.ship.berth);
  wait(s,1,0,{y:-1});
  assert.equal(s.ship.auto,false);
  assert.equal(s.ship.docked,-1);
});

import {test} from 'node:test';
import assert from 'node:assert/strict';
import {catalog,collection,decorate,slots} from '../public/decor.js';
import {create,action,restore} from '../public/voyage.js';
import {makeFittings} from '../public/fittings.js';
import {Group,Box3} from '../public/three.js';

function crew(balance){
  const s=create();
  s.bag[4]=balance;s.online[1]=true;
  return s;
}
const fit=(slot,item,expect)=>({a:'decorate',slot,item,expect});
test('two crew share their cabinet, charge only once and can stow without losing items',()=>{
  const s=crew(12);
  assert.deepEqual(collection(s).owned,[]);
  action(s,0,fit('bow','arrow'));
  assert.equal(s.bag[4],10);
  action(s,1,fit('bow','arrow'));
  assert.equal(s.bag[4],10);
  action(s,1,fit('bow','orrery'));
  assert.equal(s.bag[4],5);
  action(s,0,fit('rail','mill'));
  action(s,1,fit('bow',null));
  const restored=restore(JSON.parse(JSON.stringify(s)));
  assert.equal(collection(restored).fitted.bow,null);
  restored.online.fill(true);
  action(restored,1,fit('bow','arrow'));
  assert.equal(restored.bag[4],1);
  assert.equal(collection(restored).by.bow,1);
  assert.equal(collection(restored).fitted.rail,'mill');
  assert.equal(collection(restored).owned.length,3);
});
test('a stale preview from the other browser cannot double-spend or replace an item',()=>{
  const s=crew(12);
  decorate(s,0,fit('stern','horn',null));
  const expected=structuredClone(s);
  for(const id of [null,'vessel','sakura']){
    assert.equal(decorate(s,1,fit('stern',id,null)).fx,'error');
    assert.deepEqual(s,expected);
  }
});
test('a bad slot, a forged price, lack of funds or shore leave never mutate inventory',()=>{
  const s=crew(1);
  const original=structuredClone(s);
  for(const m of [fit('stern','whale'),fit('__proto__','arrow'),fit('bow','valueOf'),fit('rail',false),
    fit('rail',undefined),fit('rail',{}),{...fit('rail','mill'),cost:-100}]){
    assert.equal(decorate(s,0,m).fx,'error');
    assert.deepEqual(s,original);
  }
  s.players[1].land=0;
  assert.equal(decorate(s,1,fit('rail','blooms')).fx,'error');
  assert.equal(s.bag[4],1);
});
test('all nine mounted pairs stay outside deck movement and the gangway',()=>{
  assert.equal(new Set(catalog.map(o=>o.id)).size,9);
  const root=new Group(),s=crew(100),update=makeFittings(root);
  for(const [j,slot] of slots.entries()){
    for(const item of catalog.filter(o=>o.slot===slot.id)){
      action(s,0,fit(slot.id,item.id));
      for(const t of [.1,.65,1.5,3.13,6.68]){
        update(s,t,.5);
        for(const mount of root.children.slice(j*2,j*2+2)){
          assert.equal(mount.children.length,1);
          const box=new Box3().setFromObject(mount,true);
          const x=Math.min(Math.abs(box.min.x),Math.abs(box.max.x));
          if(slot.id==='rail')assert.ok(x>3.06,item.id+' rail clearance '+x);
          else {
            assert.ok(Math.min(Math.abs(box.min.z),Math.abs(box.max.z))>7.6,item.id+' deck');
            assert.ok(x>1.12,item.id+' gangway');
          }
        }
      }
    }
  }
})

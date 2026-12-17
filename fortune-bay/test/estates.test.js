import test from 'node:test';
import assert from 'node:assert/strict';
import {buildAtlas} from '../public/atlas.js';
import {plotsFor} from '../public/parcel.js';
import {house,houseTitle} from '../public/models.js';
import {Box3,Group,Vector3} from '../public/three.js';

test('each purchasable lot gets a stable adjacent site off the road on every route',()=>{
 for(const n of [32,56,64])for(let seed=1;seed<=200;seed++){
  const tiles=buildAtlas(n,seed,4),plots=plotsFor(tiles);
  const used=new Set(tiles.map(t=>t.xy.join()));
  assert.deepEqual(plotsFor(structuredClone(tiles)),plots);
  for(const t of tiles){
   const plot=plots[t.id];
   if(t.kind!=='land'){assert.equal(plot,null);continue;}
   const [x,y]=plot;
   assert.equal(Math.abs(x-t.xy[0])+Math.abs(y-t.xy[1]),1);
   assert.ok(!used.has(plot.join()));used.add(plot.join());
  }
 }
});

test('regional model variants have matching preview names, a bounded footprint and three distinct heights',()=>{
 const root=new Group(),seen=new Set();
 for(const n of [32,56,64])for(let seed=1;seed<=6;seed++){
  for(const t of buildAtlas(n,seed,4)){
   if(t.kind!=='land'||seen.has(houseTitle(t)))continue;
   let height=0;
   for(const level of [1,2,3]){
    const model=house(root,2,level,t);
    const title=houseTitle(t,level);
    assert.equal(model.userData.title,title);
    const size=new Box3().setFromObject(model).getSize(new Vector3());
    assert.ok(size.x<=1.001&&size.z<=.691,title);
    assert.ok(size.y>height,title);
    height=size.y;seen.add(title);
   }
  }
 }
 assert.equal(seen.size,39);
});

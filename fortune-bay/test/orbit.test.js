import test from 'node:test';
import assert from 'node:assert/strict';
import {Group} from '../public/three.js';
import {mapExtent} from '../public/orbit.js';
import {buildEstate} from '../public/deeds.js';

test('all four outer corners of a rotated city fit the overview on portrait and landscape screens',()=>{
 for(const aspect of [390/844,1366/768,1])for(const [width,depth] of [[35,29],[21,23],[17.28,17.59]]){
  for(const angle of [34,47,63,76,79])for(let a=0;a<360;a+=5){
   const yaw=a*Math.PI/180,pitch=angle*Math.PI/180;
   const half=mapExtent(width,depth,yaw,pitch,1/aspect);
   for(const x of [-width,width])for(const z of [-depth,depth]){
    const u=x*Math.cos(yaw)-z*Math.sin(yaw);
    const v=(x*Math.sin(yaw)+z*Math.cos(yaw))*Math.sin(pitch);
    assert.ok(Math.abs(u)<=half*aspect+1e-8);
    assert.ok(Math.abs(v)+5.75*Math.cos(pitch)<=half+1e-8);
   }
  }
 }
});

test('the front row of houses keeps the same height and width as an open-water site',()=>{
 for(const region of ['cn','kr','us'])for(const level of [1,2,3]){
  const make=road=>buildEstate({
   x:0,z:0,root:new Group(),shape:'twin',t:{id:1,tier:2,region},
   site:{x:0,y:1,z:3.46,w:3.46,d:3.46,road}
  },0,level).building.scale;
  const inland=make({x:0,z:0,d:3.34}),ocean=make(null);
  assert.deepEqual(inland.toArray(),ocean.toArray());
  assert.ok(inland.y>=inland.x);
 }
});

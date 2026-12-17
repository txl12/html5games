import test from 'node:test';
import assert from 'node:assert/strict';
import {makeLayout} from '../public/layout.js';

function outline(points){
 // Remove start position, traversal direction, rotations and reflections.
 const variants=[];
 for(const swap of [false,true])for(const sx of [-1,1])for(const sz of [-1,1]){
  const transformed=points.map(([x,z])=>swap?[sx*z,sz*x]:[sx*x,sz*z]);
  const x0=Math.min(...transformed.map(p=>p[0])),z0=Math.min(...transformed.map(p=>p[1]));
  variants.push(transformed.map(([x,z])=>(x-x0)*64+z-z0).sort((a,b)=>a-b).join(','));
 }
 return variants.sort()[0];
}

function verify(size,{name,points},seed){
 const hint=name+' '+size+' seed='+seed;
 const xs=points.map(p=>p[0]),zs=points.map(p=>p[1]);
 const w=Math.max(...xs),h=Math.max(...zs),half=size/2;
 const radius=({32:2,56:3.5,64:4})[size];
 assert.equal(points.length,size,hint);
 assert.equal(Math.min(...xs),0,hint);assert.equal(Math.min(...zs),0,hint);
 assert.ok(Math.max(w,h)+1<=({32:10,56:16,64:18})[size],hint);
 assert.ok(Math.max(w/h,h/w)<=4/3,hint);
 const indices=new Map(points.map(([x,z],i)=>[x+z*64,i]));
 assert.equal(indices.size,size,hint);
 let twiceArea=0;
 for(let i=0;i<size;i++){
  const [x,z]=points[i],[nx,nz]=points[(i+1)%size];
  assert.ok(Number.isInteger(x)&&Number.isInteger(z),hint);
  // A closed unit-step circuit with distinct grid vertices cannot self-intersect.
  assert.equal(Math.abs(nx-x)+Math.abs(nz-z),1,hint);
  assert.ok(Math.max(Math.abs(x-w/2),Math.abs(z-h/2))>=radius,hint);
  twiceArea+=x*nz-z*nx;
  // Opposite banks cannot touch along an edge or even a corner. The only
  // diagonal neighbours allowed are the two ends of a single right turn.
  for(const [offset,limit] of [[1,1],[64,1],[63,2],[65,2]]){
   const j=indices.get(x+z*64+offset);
   if(j===undefined)continue;
   const d=Math.abs(i-j);
   assert.equal(Math.min(d,size-d),limit,hint);
  }
 }
 assert.ok(twiceArea>0,hint);
 const [startX,startZ]=points[0],[bankX,bankZ]=points[half];
 assert.ok(startX>w/2&&startZ>h/2&&bankX<w/2&&bankZ<h/2,hint);
 assert.ok(Math.hypot(startX-bankX,startZ-bankZ)>=.7*Math.hypot(w,h),hint);
 if(name==='口字环城')assert.equal(twiceArea,2*w*h,hint);
 if(name==='B形双湾'){
  assert.equal(xs.filter(x=>x===0).length,h+1,hint);
  assert.equal(xs.filter((x,i)=>x===w&&xs[(i+size-1)%size]!==w).length,2,hint);
 }
 if(size===64){
  const river=Math.floor(w/2);
  const crossings=xs.flatMap((x,i)=>x===river?[i]:[]);
  assert.equal(crossings.length,2,hint);
  for(const i of crossings){
   for(const offset of [-2,-1,1,2])assert.equal(zs[(i+offset+size)%size],zs[i],hint);
  }
 }
}

for(const size of [32,56,64])test(size+'-space circuits are reproducible, isolated and genuinely distinct',()=>{
 const layouts=new Set(),shapes=new Set(),names=new Set();
 for(let seed=0;seed<4096;seed++){
  const route=makeLayout(size,seed);
  const signature=JSON.stringify(route);
  assert.equal(JSON.stringify(makeLayout(size,seed)),signature);
  if(layouts.has(signature))continue;
  layouts.add(signature);names.add(route.name);
  verify(size,route,seed);
  shapes.add(outline(route.points));
 }
 assert.ok(shapes.size>=(size===32?20:150));
 for(const name of ['口字环城','B形双湾','凹字船坞','工字双堤','阶梯长街','岛屿环礁','曲折海峡','十字云台'])
  assert.ok(names.has(name),name);
 if(size!==32)assert.ok(names.has('连拱海堤'));
});

test('invalid route lengths fail and editing one instance cannot corrupt a later match',()=>{
 for(const n of [0,31,48,65,'64',null])assert.throws(()=>makeLayout(n,1),RangeError);
 const first=makeLayout(64,0xffffffff);
 const saved=structuredClone(first);
 first.points[0][0]=-1;
 assert.deepEqual(makeLayout(64,0xffffffff),saved);
 assert.deepEqual(makeLayout(64,-1),saved);
});

import * as T from './three.js';
import {colors} from './table.js';
const pi=Math.PI,cache=new Map(),mats=new Map();
export const group=(p,x=0,y=0,z=0)=>{
 const g=new T.Group();p.add(g);g.position.set(x,y,z);return g;
};
export function geo(p,shape,color,x,y,z){
 if(!color?.isMaterial&&!mats.has(color))mats.set(color,new T.MeshStandardMaterial({color,roughness:.62,metalness:.06}));
 const m=new T.Mesh(shape,color?.isMaterial||Array.isArray(color)?color:mats.get(color));m.position.set(x,y,z);p.add(m);m.castShadow=m.receiveShadow=true;return m;
}
function cached(id,fn){if(!cache.has(id))cache.set(id,fn());return cache.get(id);}
export function bevel(w,h,d,r,steps=4){
 return cached([w,h,d,r,steps].join(),()=>{
  const g=new T.BoxGeometry(w,h,d,steps,steps,steps),a=g.attributes.position,n=g.attributes.normal;
  const lim=new T.Vector3(w/2-r,h/2-r,d/2-r),min=lim.clone().negate(),p=new T.Vector3(),b=new T.Vector3();
  for(let i=0;i<a.count;i++){
   p.fromBufferAttribute(a,i);b.copy(p).clamp(min,lim);p.sub(b).normalize();
   n.setXYZ(i,p.x,p.y,p.z);p.multiplyScalar(r).add(b);a.setXYZ(i,p.x,p.y,p.z);
  }
  return g;
 });
}
const cube=new T.BoxGeometry(1,1,1),ball=new T.SphereGeometry(1,18,12);
export function box(p,c,x,y,z,w,h,d){const m=geo(p,cube,c,x,y,z);m.scale.set(w,h,d);return m;}
export function orb(p,c,x,y,z,w,h=w,d=w){const m=geo(p,ball,c,x,y,z);m.scale.set(w,h,d);return m;}
export function cyl(p,c,x,y,z,top,bottom,h,n=24){return geo(p,cached('c'+[top,bottom,h,n],()=>new T.CylinderGeometry(top,bottom,h,n)),c,x,y,z);}
export const gold=new T.MeshStandardMaterial({color:0xffbd44,roughness:.28,metalness:.38});
const ink=0x221927,white=0xfff7dc;
export function piece(scene,i){
 const base=group(scene),p=group(base,0,.18,0);
 const suit=colors[i],fur=[0xf37725,0xfff7e7,0xa55b32,0xffe1bd,0xfff6ea,0x20304b][i];
 cyl(base,gold,0,.07,0,.71,.72,.14,36);cyl(base,suit,0,.18,0,.64,.68,.18,36);
 cyl(p,suit,0,.36,0,.32,.51,.64);
 orb(p,white,0,.47,.34,.18,.22,.09);
 for(const j of [-1,1]){
  orb(p,suit,j*.38,.45,0,.134,.29,.16).rotation.z=j*.35;
  orb(p,fur,j*.46,.24,.05,.124);
  orb(p,0x433132,j*.21,.123,.28,.18,.105,.21);
 }
 for(const j of [-1,1])orb(p,i===0?0xea3928:gold,j*.1,.64,.39,.14,.08,.09).rotation.z=j*.21;
 const head=group(p,0,1.16,0);
 orb(head,fur,0,0,0,.65,.61,.57);
 for(const j of [-1,1]){
  if(i<2){
   const ear=cyl(head,fur,j*.402,.51,0,.04,.29,.57,5);ear.rotation.z=-j*.32;
   cyl(head,0xec907e,j*.43,.54,.132,.018,.15,.32,4).rotation.z=-j*.32;
  }else if(i===2||i===4){
   orb(head,i===4?ink:fur,j*.47,.43,0,.242,.241,.19);
   orb(head,i===4?0x4a4043:0x71301e,j*.47,.45,.12,.15,.15,.09);
  }else if(i===3){
   orb(head,fur,j*.26,.695,0,.165,.491,.14).rotation.z=-j*.21;
   orb(head,0xf59084,j*.27,.72,.105,.09,.37,.056).rotation.z=-j*.21;
  }
  if(i===0||i===5)orb(head,white,j*.28,i===0?-.15:-.07,.35,.334,i===0?.23:.39,.208);
  if(i===4)orb(head,ink,j*.262,.008,.461,.193,.219,.095).rotation.z=j*.48;
  orb(head,ink,j*.231,.025,.545,.084,.113,.06);
  orb(head,0xffffff,j*.231-.017,.069,.595,.028);
  if(i!==4)orb(head,0xf38d7c,j*.406,-.101,.455,.093,.045,.04);
 }
 orb(head,i===5?0xffa830:white,0,-.149,.513,.245,.177,.174);
 if(i!==5)orb(head,i===1||i===3?0xd97572:ink,0,-.101,.67,.105,.071,.06);
 if(i<=1||i===4){
  const hat=group(head,i===4?.16:0,.546,0);hat.rotation.z=i===4?-.25:.09;
  const c=i===4?0x169869:0xffcd61;
  cyl(hat,c,0,0,0,i===4?.426:.66,i===4?.41:.66,.071);
  cyl(hat,c,0,.113,0,.343,.41,.22);
  cyl(hat,i===0?0x16736a:suit,0,.074,0,.41,.417,.081);
 }
 if(i===5)for(let k=0;k<5;k++)orb(head,0xff4a8c,.43+.14*Math.cos(k*1.257),.41+.14*Math.sin(k*1.257),.28,.114);
 if(i===2)for(const j of [-1,1])geo(head,new T.TorusGeometry(.17,.018,6,16),gold,j*.226,.032,.623);
 head.rotation.x=-.33;p.rotation.x=-.2;
 return {base,head};
}
export function house(parent,owner,level){
 const p=group(parent),color=colors[owner],w=level===3?1.77:1.34,h=.44+level*.34;
 box(p,color,0,.08,0,w+.23,.16,1.16);
 box(p,0xffe2ae,0,h/2+.09,0,w,h,.91);
 for(let j=0;j<level;j++){
  for(let k of [-1,0,1])box(p,j===0&&k===0?color:0x205373,k*w*.31,.33+j*.385,.463,w*.15,.25,.06);
  if(j>0)box(p,color,0,.134+j*.39,0,w+.069,.06,.96);
 }
 box(p,white,0,h+.064,0,w+.15,.106,1.035);
 if(level===3){
  box(p,color,0,h+.214,0,w+.19,.25,1.04);
  cyl(p,gold,0,h+.5,0,.036,.5,.49,8);
 }else{
  const roof=cyl(p,color,0,h+.271,0,.10,.83,.4,4);
  roof.rotation.y=pi/4;roof.scale.x=1.33;
 }
 return p;
}
function dieFace(k){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=256;
 const c=canvas.getContext('2d');c.fillStyle='#fff6da';c.fillRect(0,0,256,256);
 const points=[[],[[0,0]],[[-1,-1],[1,1]],[[-1,-1],[0,0],[1,1]],[[-1,-1],[1,1],[1,-1],[-1,1]],[[-1,-1],[1,1],[1,-1],[-1,1],[0,0]],[[-1,-1],[1,1],[1,-1],[-1,1],[-1,0],[1,0]]];
 for(const [u,v] of points[k]){
  const x=128+u*61,y=128+v*61;
  c.fillStyle='#fffcf1';c.beginPath();c.arc(x,y+3,k===1?36:22,0,pi*2);c.fill();
  c.fillStyle=k===1?'#d33122':'#1b2b43';c.beginPath();c.arc(x,y,k===1?36:22,0,pi*2);c.fill();
 }
 const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
 return new T.MeshStandardMaterial({map,roughness:.32});
}
export function dice(scene){
 const faces=[3,4,1,6,2,5].map(dieFace);
 const cubes=[-1,1].map(v=>geo(scene,bevel(2.39,2.39,2.39,.31,12),faces,v*1.74,1.9,4.6));
 const up=[[0,0],[0,0],[-pi/2,0],[0,pi/2],[0,-pi/2],[pi/2,0],[pi,0]];
 return (pair,t)=>{
  cubes.forEach((m,j)=>{
   m.visible=t>=0&&t<1.41;
   if(!m.visible)return;
   const v=j*2-1,[x,z]=up[pair[j]],f=Math.min(1,t/.81),r=1-f;
   m.rotation.order='YXZ';m.rotation.set(x+2*pi*r,.18*v+pi*2*r*v,z+4*pi*r*v);
   m.position.set(v*(1.62+.95*r),2.27+Math.abs(Math.sin(f*pi*3))*3.35*r+.9*r,4.35+2*r);
   m.scale.setScalar(Math.min(1,t*8,(1.41-t)*6.5));
  });
 };
}

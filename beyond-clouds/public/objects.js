import * as T from './three.js';
import {locations,towers,islands} from './atlas.js';
import {distance} from './voyage.js';
import {makeTraveler} from './vessels.js';
const {PI,cos,sin}=Math;
const mat=new Map(),geo=new Map(),Y=new T.Vector3(0,1,0);
function obj(g,type,color,x,y,z,w,h,d,hot=false){
 const key=color+(hot?'*':'');
 if(!mat.has(key))mat.set(key,hot?new T.MeshBasicMaterial({color}):new T.MeshStandardMaterial({color,roughness:.67,metalness:color===0xe0a24c?.52:0}));
 if(!geo.has(type))geo.set(type, type==='box'?new T.BoxGeometry():type==='stone'?new T.DodecahedronGeometry(.5):
  type==='gem'?new T.OctahedronGeometry(.5):type==='ring'?new T.TorusGeometry(.5,.03,8,48):new T.CylinderGeometry(.5,.5,1,12));
 const m=new T.Mesh(geo.get(type),mat.get(key));m.position.set(x,y,z);m.scale.set(w,h,d);m.castShadow=!hot;m.receiveShadow=true;g.add(m);return m;
}
const brass=0xe0a24c,wood=0x723920,trim=0x433449,ivory=0xe6d5b6,blue=0x33d9ed;
function pole(g,start,end,w,color){
 const v=new T.Vector3(...end),a=new T.Vector3(...start),dir=v.clone().sub(a);
 const m=obj(g,'pole',color,0,0,0,w,dir.length(),w);m.position.lerpVectors(a,v,.5);m.quaternion.setFromUnitVectors(Y,dir.normalize());return m;
}
function build(o){
 const group=new T.Group();group.position.set(o.x,o.y,o.z);
 const box=(...args)=>obj(group,'box',...args);
 const post=(...args)=>obj(group,'pole',...args);
 const gem=(...args)=>obj(group,'gem',...args);
 let core,actor,ring;
 if(o.kind==='tower'||o.kind==='gate'){
  const end=o.kind==='gate';
  for(let j=0;j<3;j++)post(j===1?brass:ivory,0,.13+.26*j,0,5-j*.7,.26,5-j*.7);
  for(let j=0;j<4;j++){
   const a=j*PI/2+.785,x=cos(a)*2.3,z=sin(a)*2.3,h=j>1?(end?8:5):1.6;
   box(trim,x,h/2,z,.6,h,.6);box(ivory,x,h/2,z,.53,h,.67);
   for(const y of [.3,h-.26,h])box(brass,x,y,z,.79,.13,.79);
   gem(blue,x,h+.45,z,.52,.88,.52,true);
  }
  core=gem(0x72f7ed,0,2.8,0,1.4,3,1.4,true);
  ring=obj(group,'ring',brass,0,2.86,0,4,4,4);
  const inner=obj(group,'ring',0xffefae,0,2.86,0,3.35,3.35,3.35,true);inner.rotation.y=.86;
  if(end)group.scale.setScalar(1.6);
 }else if(o.kind==='gather'){
  if(o.item===0){
   for(let j=0;j<5;j++){
    const x=(j<3?j-1:j-3.5)*.42,y=j<3?.21:.59;
    const m=post(j%2?wood:0x9f5830,x,y,0,.41,1.86,.41);m.rotation.x=PI/2;
    post(0xebbb78,x,y,.936,.32,.02,.32).rotation.x=PI/2;
   }
   for(const a of [-.6,.6])box(0xc79b64,0,.39,a,1.32,.8,.072);
  }else if(o.item===1){
   for(let i=0;i<7;i++){
    const a=i*2.4;obj(group,'stone',0x546282,.65*cos(a),.2,.65*sin(a),.6,.65,.5);
    const g=gem(i%3?0x42d6f1:0x91fffc,.44*cos(a),.7,.43*sin(a),.48,1.4+i*.18,.49,i%2===0);
    g.rotation.z=-.6*cos(a);g.rotation.x=.55*sin(a);
   }
  }else for(let j=0;j<10;j++){
   const x=cos(j*2.4)*.56,z=sin(j*2.4)*.52,h=.6+.13*(j%4);
   post(0x468548,x,h/2,z,.045,h,.045);
   const p=obj(group,'stone',j%2?0xff737e:0xffc954,x,h,z,.36,.44,.38);p.rotation.z=x;
  }
 }else if(o.kind==='chest'){
  box(wood,0,.49,0,1.65,.92,.97);
  post(0xa45a31,0,.9,0,1,1.66,1).rotation.z=PI/2;
  for(const x of [-.67,.67]){
   box(brass,x,.51,0,.14,1.02,1.02);
   post(brass,x,.92,0,1.04,.14,1.04).rotation.z=PI/2;
  }
  box(brass,0,.85,.505,1.72,.12,.08);box(brass,0,.74,.56,.33,.36,.1);
  gem(0x95ffff,0,.75,.619,.19,.24,.05,true);
 }else if(o.kind==='fish'){
  for(let j=0;j<6;j++)box(j%2?0x99542f:0xb46e3c,0,.04,j*.48,2.8,.15,.45);
  pole(group,[-.9,0,1],[-.75,3,3],.09,wood);
  pole(group,[-.75,3,3],[-.75,1,3.55],.018,ivory);
  obj(group,'stone',0xe94032,-.75,1,3.55,.19,.28,.19);post(0x37718c,.88,.31,.45,.65,.66,.65);
 }else if(o.kind==='letter'){
  post(wood,0,.74,0,.21,1.48,.21);box(0x9f3040,0,1.45,0,1.1,.63,.64);box(brass,0,1.45,.327,.74,.09,.03);
  box(ivory,0,1.84,0,1.23,.17,.79);
 }else{
  actor=makeTraveler(o.kind==='guide'?1:0);actor.root.rotation.y=PI;group.add(actor.root);
  const side=o.kind==='shop'?1:-1;
  post(wood,1.36*side,1.5,0,.1,3.35,.1);
  box(0xad392d,1.36*side,2.45,0,.82,1.1,.09);
  gem(0xffdc8d,1.36*side,2.45,.06,.52,.68,.04,true);
 }
 return {group,core,ring,actor};
}
export function objects(scene){
 const all=new Map(),lights=new T.Group();scene.add(lights);
 const markers=locations.map(o=>{
  const m=obj(lights,'gem',o.kind==='tower'||o.kind==='gate'?0x7affef:0xffdf72,o.x,o.y+3,o.z,.3,.55,.3,true);
  m.visible=false;return m;
 });
 const beacons=[];
 for(const i of [...towers,3]){
  const point=locations.find(o=>o.island===i&&(o.kind==='tower'||o.kind==='gate'));
  const g=new T.Group();g.position.set(point.x,point.y,point.z);
  for(let j=0;j<3;j++){
   const m=new T.Mesh(new T.CylinderGeometry(.6+j*1.6,.3+j*.9,138,10),new T.MeshBasicMaterial({color:0x80fcfb,opacity:[.75,.24,.08][j],transparent:true,blending:T.AdditiveBlending,depthWrite:false}));
   m.position.y=69;g.add(m);
  }
  scene.add(g);beacons.push([i,g]);
 }
 return (s,focus,t)=>{
  for(const [i,g] of beacons)g.visible=i===3?s.finished:s.lit.includes(i);
  for(const o of locations){
   const d=distance(focus,o);
   const visible=d<138&&Math.abs(focus.y-o.y)<84&&
    !(s.harvest[o.id]>s.time||o.kind==='chest'&&s.chests.includes(o.island));
   const mark=markers[o.id];mark.visible=visible&&d<80;
   if(!visible){if(all.has(o.id))all.get(o.id).group.visible=false;continue;}
   if(!all.has(o.id)){const v=build(o);all.set(o.id,v);scene.add(v.group);}
   const a=all.get(o.id);a.group.visible=true;
   mark.position.y=o.y+(a.core?6.7:a.actor?3.2:2.4)+.18*sin(t*2+o.id);
   mark.rotation.y=t;
   a.actor?.update(t,{speed:0,air:false,glide:false,working:false,sitting:false});
   if(a.core){a.core.rotation.y=t;a.core.position.y=2.8+.18*cos(t*2);a.ring.rotation.y=t*.52;}
  }
 };
}

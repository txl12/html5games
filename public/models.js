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
const cream=0xfff3d2,ink=0x25182a,ivory=0xfff7e3,gilt=0xffbd36,navy=0x113459;
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const hoop=(p,c,x,y,z,r,tube,horizontal=false,n=28)=>{
 const m=geo(p,cached('hoop'+[r,tube,n],()=>new T.TorusGeometry(r,tube,6,n)),c,x,y,z);
 if(horizontal)m.rotation.x=-pi/2;
 return m;
};
function bud(p,c,x,y,z,w,h=w,d=w){
 const m=geo(p,cached('bud',()=>new T.SphereGeometry(1,10,7)),c,x,y,z);
 m.scale.set(w,h,d);
 return m;
}
function thread(p,c,points,width){
 const line=new T.CatmullRomCurve3(points.map(t=>V(...t)));
 return geo(p,new T.TubeGeometry(line,Math.max(5,points.length*2),width,5,false),c,0,0,0);
}

// Local vertex colours and finish values keep all inlays and gold trim in
// the same batch as the porcelain. Each part has one shared GPU material.
const enamel=new T.MeshStandardMaterial({vertexColors:true,roughness:.44,metalness:.04});
enamel.onBeforeCompile=s=>{
 s.vertexShader='attribute vec2 finish; varying vec2 vFinish;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvFinish=finish;');
 s.fragmentShader='varying vec2 vFinish;\n'+s.fragmentShader
  .replace('#include <roughnessmap_fragment>','float roughnessFactor=vFinish.x;')
  .replace('#include <metalnessmap_fragment>','float metalnessFactor=vFinish.y;')
  .replace('#include <opaque_fragment>',`
   float rim=1.-clamp(normal.z,0.,1.);
   vec3 skyBox=mix(vec3(1.,.8,.57),vec3(.78,.92,1.),normal.y*.5+.5);
   float gloss=(1.-roughnessFactor);
   float panel=pow(max(0.,dot(normal,normalize(vec3(-.34,.53,.82)))),75.)+
         .36*pow(max(0.,dot(normal,normalize(vec3(.53,.29,.82)))),52.);
   outgoingLight+=skyBox*gloss*(.08*pow(rim,2.)+.54*gloss*panel);
   outgoingLight+=vColor.rgb*metalnessFactor*(.47+.32*smoothstep(-.1,.02,normal.y));
   #include <opaque_fragment>`);
};
function bake(root,key){
 const mesh=cached('baked'+key,()=>{
  const list=[];
  let verts=0,indices=0;
  root.updateMatrixWorld(true);
  root.traverse(m=>{
   if(!m.isMesh)return;
   const g=m.geometry;
   list.push(m);
   verts+=g.attributes.position.count;indices+=g.index?.count??g.attributes.position.count;
  });
  const p=new Float32Array(verts*3),n=new Float32Array(verts*3),c=new Float32Array(verts*3);
  const f=new Float32Array(verts*2),ix=verts<65536?new Uint16Array(indices):new Uint32Array(indices);
  const v=V(),mat=new T.Matrix3(),parentInverse=root.matrixWorld.clone().invert(),local=new T.Matrix4();
  let i=0,j=0;
  for(const m of list){
   const g=m.geometry,a=g.attributes,color=m.material.color;
   local.multiplyMatrices(parentInverse,m.matrixWorld);mat.getNormalMatrix(local);
   const metal=m.material===gold||m.material===mats.get(gilt);
   const shine=metal||m.material===mats.get(ink)||m.material===mats.get(0xffffff);
   const offset=i;
   for(let k=0;k<a.position.count;k++,i++){
    v.fromBufferAttribute(a.position,k).applyMatrix4(local).toArray(p,3*i);
    v.fromBufferAttribute(a.normal,k).applyNormalMatrix(mat).toArray(n,3*i);
    color.toArray(c,3*i);
    f[2*i]=shine?.22:.46;f[2*i+1]=metal?.47:.018;
   }
   if(g.index)for(const index of g.index.array)ix[j++]=offset+index;
   else for(let k=offset;k<i;k++)ix[j++]=k;
  }
  const shape=new T.BufferGeometry();
  for(const [k,b,size] of [['position',p,3],['normal',n,3],['color',c,3],['finish',f,2]])
   shape.setAttribute(k,new T.BufferAttribute(b,size));
  shape.setIndex(new T.BufferAttribute(ix,1));shape.computeBoundingSphere();
  return shape;
 });
 root.clear();
 geo(root,mesh,enamel,0,0,0);
 return root;
}
function bow(parent,c,x,y,z,r,turn=0){
 const p=group(parent,x,y,z);p.rotation.z=turn;p.scale.setScalar(r);
 for(const j of [-1,1]){
  const wing=cyl(p,c,j*.111,0,0,.116,.049,.141,10);wing.rotation.z=-j*1.48;
  bud(p,c,j*.12,.008,0,.099,.111,.091).rotation.z=-j*.31;
  bud(p,0xffdf91,j*.098,.039,.082,.043,.009,.01).rotation.z=j*.39;
 }
 bud(p,c,0,0,.039,.066,.074,.069);
}
function eyes(h,i,j){
 const x=j*(i===4?.24:i===5?.246:.224),y=i===2?.092:.053;
 const iris=[0x995004,0x76a335,0x934918,0xb66d1d,0x874119,0x2777a6][i];
 if(i===4)orb(h,0x1b1825,x,0,.448,.221,.257,.087).rotation.z=j*.54;
 const e=group(h,x,y,i===4?.534:.486);
 e.rotation.y=j*.212;
 orb(e,ink,0,.006,0,.144,.163,.074);
 orb(e,0xfffdec,0,-.006,.016,.138,.143,.071);
 orb(e,iris,-j*.012,-.012,.055,.107,.121,.054);
 orb(e,0x140f18,-j*.012,-.012,.069,.083,.099,.054);
 bud(e,0xffffff,-.04,.035,.121,.034,.034,.015);
 bud(e,0xffffff,.041,-.055,.119,.014);
 if(i===1||i===3||i===5)for(let k=0;k<2;k++)
  bud(e,ink,j*(.145-k*.02),.082+k*.04,.021,.054,.014,.018).rotation.z=j*(.52+.2*k);
 if(i!==5)thread(h,i===3||i===1?0xa15637:ink,[[j*.112,.26,.506],[j*.216,.302,.449],[j*.353,.265,.413]],i===2?.038:.023);
}
function smile(h,i){
 const rabbit=i===3,penguin=i===5;
 const muzzle=i===2?0xf6c584:ivory;
 const cheek=i===0?0xffe4c0:i===2?0xae5825:penguin?0xfff4df:i===3?0xffe8cc:i===1?0xffe6cd:ivory;
 for(const j of [-1,1]){
  if(penguin)orb(h,ivory,j*.247,-.073,.397,.335,.369,.165).rotation.z=-j*.177;
  else if(i!==4)orb(h,cheek,j*.293,-.14,.305,.343,.241,.202).rotation.z=j*.17;
  if(i===0)for(const k of [0,1])
   bud(h,k===0?0xfd8c29:0xffe5bd,j*.506,-.072-k*.101,.218,.201,.119,.138).rotation.z=j*.237;
  if(i!==4)bud(h,i===2?0xe2835d:0xff998f,j*.397,-.092,.495,.099,.041,.026);
 }
 orb(h,penguin?0xff9b0e:muzzle,0,-.216,.45,.28,.205,.112);
 orb(h,0x501b2a,0,-.232,.551,.173,.134,.054);
 bud(h,0xff7178,0,-.306,.587,.099,.051,.032);
 for(const j of [-1,1]){
  if(!penguin){
   orb(h,muzzle,j*.097,-.124,.543,.179,.11,.11);
   if(i===0||i===1)for(let k=0;k<2;k++)
    thread(h,0x64362a,[[j*.217,-.112-k*.049,.613],[j*.357,-.126-k*.059,.572],[j*.51,-.121-k*.081,.545]],.006);
   if(rabbit)box(h,0xffffff,j*.032,-.226,.607,.05,.067,.037);
  }
 }
 const nose=i===1||i===3?0xfa7978:ink;
 if(penguin){
  orb(h,0xffa20e,0,-.106,.578,.188,.094,.138);
  for(const j of [-1,1])bud(h,0x9a410c,j*.051,-.061,.684,.014);
 }else{
  orb(h,nose,0,-.069,.645,i===2?.147:.104,i===2?.084:.065,.072);
  bud(h,0xffffff,-.027,-.046,.711,.024,.008,.006);
 }
}
function accessory(h,i,fur){
 if(i===0||i===1){
  const hat=group(h,i===0?-.027:0,.506,-.069);
  hat.rotation.set(-.085,0,i===0?.089:-.145);
  const size=i===0?.553:.782,straw=0xffc466;
  if(i===1){
   // A broad brim tilted behind the kitten's eyes.
   hat.position.y=.455;hat.rotation.x=-.11;hat.rotation.z=.17;
  }
  cyl(hat,straw,0,0,0,size,size,.061,40);
  hoop(hat,0xffdf8a,0,.013,0,size,.026,true,40);
  cyl(hat,straw,0,.142,0,.354,.432,.267,36);
  for(let k=0;k<4;k++)hoop(hat,0xe8a453,0,.155+k*.034,0,.39-k*.01,.008,true,32);
  const ribbon=i===1?0xff950c:0x007574;
  cyl(hat,ribbon,0,.089,0,.403,.439,.118,36);
  hoop(hat,gilt,0,.141,0,.407,.013,true);
  if(i===1){
   bow(hat,0xff9d14,.47,.089,.289,1.15,-.38);
   bud(h,0xfdcb8d,-.114,.357,.431,.151,.087,.085).rotation.z=.297;
   for(const j of [-1,1])bud(h,0xfffbf0,j*.494,-.295,.375,.065);
  }else{
   const tag=box(hat,gilt,.177,.098,.389,.113,.092,.031);
   tag.rotation.y=.348;
  }
 }else if(i===2){
  for(const j of [-1,1]){
   const g=group(h,j*.305,-.073,.636);g.rotation.y=j*.231;g.rotation.z=j*.162;
   hoop(g,gold,0,0,0,.146,.018).scale.y=.749;
   orb(g,0x9f7aa6,0,0,-.004,.139,.106,.018);
   bud(g,0xfbe8c4,-.031,.047,.018,.066,.014,.006).rotation.z=.223;
   bud(g,gilt,j*.148,0,0,.033);
  }
  thread(h,gilt,[[-.15,-.05,.677],[0,.039,.707],[.15,-.05,.677]],.017);
 }else if(i===3){
  for(const j of [0,1,2])bud(h,0xffd498,-.092+.067*j,.482+j*.018,.287,.084,.164,.076).rotation.z=-.483;
 }else if(i===4){
  const cap=group(h,-.137,.526,-.051);cap.rotation.z=.286;
  cyl(cap,0x094f34,0,.014,0,.355,.342,.111,32);
  orb(cap,0x198449,0,.094,0,.465,.168,.406);
  bud(cap,0x105336,0,.265,0,.044,.073,.039).rotation.z=.35;
  bud(cap,gilt,.219,.121,.331,.049);
 }else{
  const flower=group(h,.423,.363,.292);
  flower.rotation.y=.336;
  for(let k=0;k<6;k++){
   const a=k*pi/3;
   bud(flower,k%2?0xff326a:0xff6496,.143*Math.cos(a),.143*Math.sin(a),0,.157,.097,.093).rotation.z=a;
  }
  bud(flower,gilt,0,0,.092,.087);
  for(const j of [-1,0,1])bud(flower,0xffda78,j*.04,.051,.144,.016);
 }
}
export function piece(scene,i){
 const base=group(scene),foot=group(base),head=group(base,0,1.411,-.306);
 const suit=colors[i],fur=[0xee7422,0xfff2dc,0x93502f,0xffd29f,0xfffcf2,0x202033][i];
 const cloth=[0x0f6c71,0xffb12d,0x683e9b,0xfff4d8,0x155d42,0x242139][i];
 const tie=[0xda1c2e,0xfea926,0x882ac7,0xf5920a,0x208844,0xee377a][i];
 cyl(foot,navy,0,.041,0,.707,.684,.067,40);
 cyl(foot,gold,0,.088,0,.71,.72,.063,40);
 cyl(foot,suit,0,.163,0,.649,.694,.121,40);
 hoop(foot,gilt,0,.217,0,.631,.026,true,40);
 cyl(foot,suit,0,.225,0,.62,.631,.023,40);
 for(let k=0;k<18;k++)bud(foot,0xffde81,.661*Math.sin(k*pi/9),.162,.661*Math.cos(k*pi/9),.019);
 const p=group(foot,0,.329,.316);p.rotation.x=-.481;
 cyl(p,cloth,0,.354,0,.331,.439,.655);
 orb(p,ivory,0,.42,.329,.186,.261,.095);
 for(const j of [-1,1]){
  bud(p,i===1||i===3?tie:0x372839,j*.221,-.02,.104,.182,.131,.218);
  orb(p,cloth,j*.37,.388,.01,.147,.281,.164).rotation.z=j*.35;
  bud(p,ivory,j*.437,.259,.09,.138,.044,.141).rotation.z=j*.32;
  orb(p,i===4?ink:fur,j*.453,.218,.153,.118);
  bud(p,ivory,j*.137,.604,.348,.089,.157,.057).rotation.z=-j*.515;
  bud(p,suit,j*.212,.342,.315,.054,.205,.045).rotation.z=-j*.44;
 }
 for(const a of [.259,.107])bud(p,gilt,0,a,.417,.031);
 bow(p,tie,i===3?-.251:i===5?.235:0,.537,.428,1.19,i===5?-.311:.035);
 if(i===1)for(let k=-4;k<=4;k++)bud(p,0xffffff,.072*k,.471+.013*k*k,.434-.009*k*k,.046);
 if(i===3||i===5)hoop(p,tie,0,.611,0,.342,.083,true);
 if(i===5)for(let k=-3;k<=3;k++)bud(p,ivory,k*.093,.621,.424-k*k*.012,.023);
 bake(foot,'foot'+i);
 head.rotation.order='XYZ';head.rotation.x=-.908;
 orb(head,fur,0,0,0,.637,.59,.531);
 for(const j of [-1,1]){
  if(i===0){
   const ear=group(head,j*.476,.451,-.049);ear.rotation.z=-j*.44;
   cyl(ear,fur,0,0,0,.029,.211,.56,7);
   cyl(ear,0xffb1a1,0,.03,.087,.009,.119,.369,5);
   cyl(ear,0x442129,0,.244,0,.025,.069,.104,7);
  }else if(i===2||i===4){
   orb(head,i===4?ink:fur,j*.459,.375,-.031,.245,.244,.181);
   orb(head,i===4?0x423448:0x612612,j*.471,.403,.092,.148,.148,.084);
  }else if(i===3){
   const ear=group(head,j*.276,.674,-.056);
   ear.rotation.z=j>0?-.236:.646;
   orb(ear,fur,0,0,0,.158,.442,.136);
   orb(ear,0xf18c76,0,.027,.074,.091,.346,.079);
   if(j<0)orb(ear,fur,-.121,.237,.059,.127,.261,.126).rotation.z=-.446;
  }
 }
 smile(head,i);
 for(const j of [-1,1])eyes(head,i,j);
 accessory(head,i,fur);
 bake(head,'head'+i);
 return {base,head};
}
export function house(parent,owner,level){
 const p=group(parent),color=colors[owner],w=[1.34,1.34,1.6,1.77][level];
 const key='property'+owner+'.'+level;
 if(cache.has('baked'+key))return bake(p,key);
 const height=[0,.696,1.051,1.37][level];
 const ledge=level===3?gold:ivory;
 box(p,navy,0,.054,0,w+.207,.108,1.144);
 box(p,color,0,.121,0,w+.216,.056,1.16);
 box(p,0xffdda1,0,.146+height*.5,0,w,height,.901);
 for(let j=0;j<level;j++){
  const y=j*.389+.325;
  if(j>0){
   box(p,ledge,0,y-.168,0,w+.084,.054,.97);
   box(p,color,0,y-.123,0,w+.034,.042,.94);
  }
  const columns=level===1?3:5;
  for(let k=0;k<columns;k++){
   const x=(k-(columns-1)/2)*w/(columns+.1);
   const entrance=j===0&&k===(columns-1)/2;
   const width=entrance?.245:level===1?.21:.174;
   box(p,ivory,x,y+.015,.462,width+.052,entrance?.382:.269,.041);
   box(p,entrance?color:navy,x,y+.017,.478,width,entrance?.358:.222,.031);
   box(p,entrance?navy:0x297899,x,y+.047,.496,width-.035,entrance?.133:.108,.013);
   box(p,gilt,x,y+.064,.507,.013,.149,.017);
   if(!entrance)box(p,level===1?color:gold,x,y-.094,.494,width+.052,.037,.067);
  }
  for(const sign of [-1,1]){
   for(const k of [-1,0,1])box(p,navy,sign*(w*.5+.004),y+.029,k*.261,.024,.193,.124);
   if(level===3)cyl(p,ivory,sign*.789,y,.451,.051,.052,.376,9);
  }
 }
 const y=height+.147;
 box(p,0x894c38,0,y,0,w+.08,.051,.964);
 box(p,ivory,0,y+.031,0,w+.135,.054,1.009);
 if(level===1){
  // Two ceramic slopes and terracotta ridge, striped cottage awning.
  for(const sign of [-1,1]){
   const slope=group(p,0,y+.22,sign*.262);slope.rotation.x=sign*.549;
   box(slope,color,0,0,0,1.572,.083,.643);
   for(let j=-5;j<=5;j++)box(slope,color,.144*j,.046,0,.016,.012,.62);
  }
  box(p,gilt,0,y+.41,0,1.574,.065,.076);
  box(p,cream,.437,y+.353,-.203,.144,.281,.165);
  box(p,navy,.437,y+.499,-.203,.197,.045,.201);
  for(let k=-2;k<=2;k++)box(p,k%2?ivory:color,k*.094,.558,.522,.094,.055,.183).rotation.x=.34;
 }else if(level===2){
  // Recessed Art Deco roof terrace with a clear turquoise pool and plant pots.
  box(p,color,0,y+.14,0,w+.09,.18,.959);
  box(p,ivory,0,y+.224,0,w+.084,.055,1.017);
  box(p,0x19a9c6,-.246,y+.255,0,.956,.024,.731);
  box(p,0x92ecf3,-.246,y+.27,-.317,.907,.016,.037);
  box(p,0xffedb9,.48,y+.335,-.113,.46,.187,.597);
  box(p,color,.48,y+.45,-.113,.499,.076,.65);
  for(let j=0;j<5;j++)box(p,gilt,.48,y+.496,-.339+j*.109,.446,.013,.02);
  for(const x of [-.608,.608])bud(p,0x167b51,x,y+.276,.363,.129,.125,.113);
  box(p,color,0,.491,.513,.672,.111,.195);
  box(p,ivory,0,.539,.514,.678,.041,.201);
 }else{
  // Twin wings and a gilded cupola with hand-laid ribs.
  for(const sign of [-1,1]){
   box(p,color,sign*.655,y+.146,0,.467,.182,.959);
   box(p,gilt,sign*.655,y+.242,0,.427,.035,.939);
   box(p,color,sign*.655,y+.281,0,.343,.054,.83);
  }
  cyl(p,navy,0,y+.158,0,.438,.461,.24,20);
  for(let k=0;k<12;k++){
   const a=k*pi/6;
   cyl(p,gilt,.439*Math.cos(a),y+.158,.439*Math.sin(a),.033,.043,.231,7);
  }
  cyl(p,gold,0,y+.276,0,.478,.478,.089,32);
  orb(p,gold,0,y+.311,0,.425,.339,.425);
  for(let k=0;k<12;k++){
   const a=k*pi/6;
   thread(p,0xffdf74,Array.from({length:6},(_,j)=>{
    const r=.432*Math.cos(j*.293);
    return [r*Math.sin(a),y+.311+.344*Math.sin(j*.293),r*Math.cos(a)];
   }),.014);
  }
  cyl(p,gilt,0,y+.703,0,.027,.087,.15,10);
  bud(p,gilt,0,y+.791,0,.055);
  box(p,navy,0,.481,.55,.755,.081,.181);
  box(p,gilt,0,.536,.55,.79,.031,.201);
 }
 return bake(p,key);
}
// Dice use six planar panels with real holes. The shell below spans only
// the rounded edges and corners; there is no hidden plane across the pip wells.
const half=1.195,corner=.307,flat=half-corner;
const pipLayout=[
 [],[[0,0]],[[-1,-1],[1,1]],[[-1,-1],[0,0],[1,1]],
 [[-1,-1],[1,1],[1,-1],[-1,1]],[[-1,-1],[1,1],[1,-1],[-1,1],[0,0]],
 [[-1,-1],[1,1],[1,-1],[-1,1],[-1,0],[1,0]]
];
function roundShell(){
 const cuts=11,g=new T.BoxGeometry(2,2,2,cuts,cuts,cuts),a=g.attributes.position,n=g.attributes.normal;
 const remain=[];
 for(let j=0;j<g.index.count;j+=6){
  if(Math.floor(j/6)%(cuts*cuts)===(cuts*cuts-1)/2)continue;
  for(let k=0;k<6;k++)remain.push(g.index.array[j+k]);
 }
 g.setIndex(remain);
 const v=V(),center=V();
 for(let i=0;i<a.count;i++){
  v.fromBufferAttribute(a,i);
  for(let k=0;k<3;k++){
   const u=v.getComponent(k),sign=Math.sign(u);
   center.setComponent(k,flat*sign);
   v.setComponent(k,sign*Math.max(0,Math.abs(u)-1/cuts));
  }
  v.normalize();
  n.setXYZ(i,v.x,v.y,v.z);
  v.multiplyScalar(corner).add(center);
  a.setXYZ(i,v.x,v.y,v.z);
 }
 return g;
}
function dieFace(root,k,rotation){
 const face=group(root);face.rotation.set(...rotation);
 const panel=new T.Shape();
 panel.moveTo(-flat,-flat);panel.lineTo(flat,-flat);panel.lineTo(flat,flat);
 panel.lineTo(-flat,flat);panel.closePath();
 const radius=k===1?.317:.192,depth=k===1?.126:.083;
 const bowl=cached('well'+radius,()=>{
  const section=[];
  for(let j=0;j<=6;j++){
   const t=j*pi/12;
   section.push(new T.Vector2(radius*Math.cos(t),-depth*Math.sin(t)));
  }
  return new T.LatheGeometry(section,24);
 });
 for(const [u,v] of pipLayout[k]){
  const x=u*.486,y=v*.486;
  const path=new T.Path();path.absarc(x,y,radius,0,pi*2,true);panel.holes.push(path);
  geo(face,bowl,k===1?0xb11a16:0x132038,x,y,half).rotation.x=pi/2;
  hoop(face,gold,x,y,half-.004,radius+.008,.018,false,24);
 }
 geo(face,new T.ShapeGeometry(panel,12),ivory,0,0,half);
 // Slim continuous gilt fillet follows the perimeter of the playing face.
 for(const s of [-1,1]){
  box(face,gold,s*.827,0,half,.024,1.302,.011);
  box(face,gold,0,s*.827,half,1.302,.024,.011);
  for(const u of [-1,1]){
   const m=geo(face,cached('lineArc',()=>new T.TorusGeometry(.177,.012,5,9,pi/2)),
      gold,s*.65,u*.65,half);
   m.rotation.z=s>0?(u>0?0:-pi/2):(u>0?pi/2:pi);
  }
 }
}
function carvedDie(){
 const p=new T.Group();
 geo(p,roundShell(),ivory,0,0,0);
 const h=pi/2;
 [[-h,0,0],[0,0,0],[0,h,0],[0,-h,0],[0,pi,0],[h,0,0]].forEach((r,i)=>dieFace(p,i+1,r));
 return bake(p,'dice');
}
export function dice(scene){
 const first=carvedDie(),cubes=[first,first.clone()];
 scene.add(...cubes);
 const up=[[0,0],[0,0],[-pi/2,0],[0,pi/2],[0,-pi/2],[pi/2,0],[pi,0]];
 const rotation=new T.Matrix4();
 const arc=(f,a,b,h)=>{
  const u=(f-a)/(b-a);
  return u>0&&u<1?4*u*(1-u)*h:0;
 };
 return (pair,t)=>{
  cubes.forEach((m,j)=>{
   const values=up[pair?.[j]];
   m.visible=!!values&&t>=0&&t<1.41;
   if(!m.visible)return;
   const s=j*2-1,[x,z]=values;
   const f=Math.min(1,Math.max(0,(t-j*.029)/.778)),r=1-f;
   const spin=r*r*(1.41-.41*r);
   const tilt=.23*Math.sin(12*pi*f)*f*r;
   // The YXZ order first turns the selected face up. Final yaw can then
   // vary with the throw without affecting which number the player reads.
   m.rotation.set(x+pi*2*spin+tilt,s*(.138+pi*2*spin),z+pi*4*s*spin,'YXZ');
   const R=rotation.makeRotationFromEuler(m.rotation).elements;
   const support=corner+flat*(Math.abs(R[1])+Math.abs(R[5])+Math.abs(R[9]));
   const scale=Math.min(1,t*8,(1.41-t)*6.5);
   const jump=arc(f,0,.487,2.41)+arc(f,.487,.762,.73)+arc(f,.762,.91,.216)+arc(f,.91,1,.062);
   m.position.set(s*(1.622+1.749*r),1.075+support*scale+jump+.936*r*r,
     4.35+2.5*r*r+s*.139*Math.sin(pi*f));
   m.scale.setScalar(scale);
  });
 };
}

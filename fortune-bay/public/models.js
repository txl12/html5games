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
// Scaled cross sections along a curved centerline give the forelocks
// and curled ends an actual silhouette at every viewing angle.
function lock(h,c,points,r,d=.73){
 const path=new T.CatmullRomCurve3(points.map(a=>V(...a)));
 const g=new T.TubeGeometry(path,14,r,10,false),p=g.attributes.position;
 const v=V();
 for(let j=0;j<=14;j++){
  const mid=path.getPointAt(j/14);
  const f=.055+.945*Math.pow(Math.sin(pi*j/14),.59);
  for(let k=0;k<=10;k++){
   const a=j*11+k;
   v.fromBufferAttribute(p,a).sub(mid).multiplyScalar(f);v.z*=d;v.add(mid);
   p.setXYZ(a,v.x,v.y,v.z);
  }
 }
 g.computeVertexNormals();geo(h,g,c,0,0,0);
}
function hairstyle(h,i,c){
 const light=[0x63372b,0x302739,0x442426,0xffda70,0xffffff,0x83342a][i];
 orb(h,c,0,.158,-.122,.674,.595,.539);
 if(i===2){
  for(let y=0;y<4;y++){
   const n=[17,14,10,6][y],r=[.536,.477,.353,.162][y];
   for(let k=0;k<n;k++){
    const a=2*pi*k/n+y*.23;
    const x=Math.sin(a),z=Math.cos(a);
    bud(h,k%5===2?0x382021:c,x*r,.28+y*.148+.141*z-y*z*.03,z*r*.885-.048,.169,.149,.145);
   }
  }
  return;
 }
 if(i===1){
  for(const j of [-1,1]){
   orb(h,c,j*.52,-.001,-.082,.215,.569,.445).rotation.z=j*.17;
   for(let k=0;k<3;k++)
    lock(h,k===1?light:c,[[j*.4,.48,.224],[j*(.53+k*.032),.224,.266-k*.059],[j*(.601+k*.045),-.19,.27-k*.05],[j*.52,-.48,.223-k*.071]],.098);
  }
  for(let k=-4;k<=4;k++){
   const x=k*.12;
   orb(h,c,x,.461-.008*Math.abs(k),.451-x*x*.66,.128,.255,.117).rotation.z=k*.062-.07;
  }
  const cap=group(h,.052,.584,-.012);cap.rotation.z=.184;
  cyl(cap,0x10274a,0,.01,0,.601,.604,.128,36);
  orb(cap,0x1553ab,-.046,.126,-.029,.728,.266,.631);
  bud(cap,0x102961,-.046,.388,0,.064,.051,.06);
  bud(cap,gold,.366,.095,.49,.089);bud(cap,0xffe192,.366,.095,.544,.048);
  return;
 }
 if(i===3){
  for(const j of [-1,1]){
   for(let k=0;k<5;k++){
    const a=(k-1)*.57;
    const x=j*.546*Math.cos(a),z=-.546*Math.sin(a);
    orb(h,c,x,-.236,z,.266,.421,.221).rotation.z=-j*.292;
    orb(h,k%2?c:light,x,-.477,z+.028,.19,.174,.186);
   }
   lock(h,light,[[j*.139,.5,.411],[j*.468,.3,.373],[j*.548,.096,.349],[j*.622,-.168,.35],[j*.514,-.375,.254]],.123);
  }
  const cap=group(h,-.037,.535,.015);cap.rotation.z=-.137;
  orb(cap,0xffcd65,0,0,0,.938,.073,.856);
  hoop(cap,0xffe29a,0,.009,0,.884,.023,true,44).scale.y=.922;
  cyl(cap,0xffd578,0,.17,0,.54,.634,.325,40);
  orb(cap,0xffdc85,0,.309,0,.541,.089,.536);
  cyl(cap,0xe3651c,0,.134,0,.597,.635,.126,40);
  bow(cap,0xe76718,-.414,.141,.486,.85,.23);
  return;
 }
 if(i===5){
  orb(h,c,.038,.721,-.046,.324,.275,.295);
  for(let k=0;k<5;k++)orb(h,k%2?c:light,(k-2)*.086,.734,-.015,.107,.245,.265).rotation.z=.48;
  hoop(h,gold,0,.567,0,.348,.034,true);
 }
 for(const j of [-1,1]){
  const part=i===4?0:i===5?-.11:.193,swirl=i===4?.748:.66;
  for(let k=0;k<3;k++){
   lock(h,k===1?light:c,[[part,.397,.489],[part+j*.154,swirl-k*.089,.323+k*.062],[j*.457,.563-k*.092,.183+k*.104],[j*.589,.28-k*.067,.12+k*.051],[j*.559,-.05,.19]],.176-k*.018);
  }
  if(i===5)lock(h,c,[[j*.51,.308,.326],[j*.55,.03,.332],[j*.495,-.196,.361],[j*.55,-.429,.259]],.04);
 }
 if(i===5){
  const brooch=group(h,.469,.423,.331);brooch.rotation.y=.465;
  for(let k=0;k<5;k++){
   const a=k*pi*.4;
   bud(brooch,k%2?0xf84682:0xff83a6,.097*Math.cos(a),.097*Math.sin(a),0,.099,.079,.064).rotation.z=a;
  }
  bud(brooch,gold,0,0,.036,.073);
 }
}
function portrait(h,i,skin){
 const hair=[0x381e1a,0x181522,0x241619,0xf2a435,0xc5bfd0,0x511f19][i];
 const lady=i%2===1;
 orb(h,skin,0,0,0,.623,.608,.543);
 hairstyle(h,i,hair);
 for(const j of [-1,1]){
  orb(h,skin,j*.598,-.074,.018,.104,.14,.074);
  bud(h,i===2?0x7c3925:0xe68d65,j*.627,-.076,.082,.049,.079,.023);
  if(lady){
   bud(h,gold,j*.617,-.183,.113,.041);
   bud(h,i===5?gold:ivory,j*.617,-.249,.136,.067,.082,.065);
  }
  const e=group(h,j*.232,-.012,.499);
  e.rotation.y=j*.324;
  orb(e,ink,0,.012,0,.118,.145,.057);
  orb(e,0xfffbf4,0,-.004,.009,.114,.131,.054);
  orb(e,i===3?0x28615c:0x693722,-j*.009,.002,.037,.093,.118,.048);
  orb(e,0x1d1120,-j*.009,.012,.053,.074,.096,.041);
  bud(e,0xffffff,-.033,.056,.096,.031,.033,.012);
  bud(e,0xffe9c7,.036,-.035,.093,.013);
  if(lady)for(let k=0;k<2;k++)bud(e,ink,j*(.107-k*.02),.086+k*.028,.012,.05,.013,.012).rotation.z=j*(.51+.22*k);
  const y=i===1?.158:.187;
  lock(h,i===3?0x91441c:hair,[[j*.103,y,.505],[j*.202,y+.041,.476],[j*.319,y+.044,.419],[j*.378,y+.001,.394]],i===4?.054:lady?.021:.033);
  if(i!==2)orb(h,i===5?0xe5765e:0xff9d81,j*.356,-.155,.422,.081,.031,.018).rotation.y=j*.54;
  if(i===2){
   hoop(h,gold,j*.235,0,.604,.189,.021);
   thread(h,gold,[[j*.426,.024,.605],[j*.527,.032,.421],[j*.589,.034,.072]],.017);
   lock(h,hair,[[0,-.19,.518],[j*.123,-.207,.503],[j*.176,-.266,.455]],.03);
   lock(h,hair,[[j*.183,-.313,.414],[j*.143,-.433,.353],[0,-.458,.355]],.053);
  }
  if(i===4)lock(h,0xf4e6dc,[[0,-.188,.535],[j*.114,-.211,.534],[j*.249,-.221,.47],[j*.311,-.164,.416]],.074);
 }
 if(i===2)thread(h,gold,[[-.053,0,.603],[0,.024,.623],[.053,0,.603]],.019);
 orb(h,skin,0,-.128,.525,.061,.047,.058);
 const mouth=group(h,0,i===4?-.318:-.296,.464);mouth.rotation.x=.475;
 orb(mouth,0x681f26,0,0,0,.147,.092,.032);
 bud(mouth,0xfe7871,0,-.047,.021,.073,.03,.02);
 bud(mouth,ivory,0,.04,.026,.119,.026,.018);
}
export function piece(scene,i,seat=i){
 const base=group(scene),foot=group(base),head=group(base,0,1.411,-.306);
 const suit=colors[seat],skin=[0xffbf8f,0xffd2ae,0xa05430,0xffc99a,0xf8b47e,0xe9a076][i];
 const cloth=[0xbc2222,0x16428f,0x652f91,0xff8117,0x105641,0xda3166][i];
 const tie=[0xda1c2e,0xfea926,0x882ac7,0xf5920a,0x208844,0xee377a][i];
 cyl(foot,navy,0,.041,0,.707,.684,.067,40);
 cyl(foot,gold,0,.088,0,.71,.72,.063,40);
 cyl(foot,suit,0,.163,0,.649,.694,.121,40);
 hoop(foot,gilt,0,.217,0,.631,.026,true,40);
 cyl(foot,suit,0,.225,0,.62,.631,.023,40);
 for(let k=0;k<18;k++)bud(foot,0xffde81,.661*Math.sin(k*pi/9),.162,.661*Math.cos(k*pi/9),.019);
 const p=group(foot,0,.329,.316);p.rotation.x=-.481;
 cyl(p,cloth,0,.354,0,.331,.439,.655);
 if(i&&i!==5)orb(p,ivory,0,.42,.329,.186,.261,.095);
 for(const j of [-1,1]){
  bud(p,i===1||i===3?tie:0x372839,j*.221,-.02,.104,.182,.131,.218);
  orb(p,cloth,j*.37,.388,.01,.147,.281,.164).rotation.z=j*.35;
  bud(p,ivory,j*.437,.259,.09,.138,.044,.141).rotation.z=j*.32;
  orb(p,skin,j*.453,.218,.153,.118);
  if(i&&i!==5)bud(p,ivory,j*.137,.604,.348,.089,.157,.057).rotation.z=-j*.515;
  if(i&&i!==5)bud(p,cloth,j*.212,.342,.315,.054,.205,.045).rotation.z=-j*.44;
 }
 for(const a of [.259,.107])bud(p,gilt,0,a,.417,.031);
 if(i===0||i===5){
  for(const y of [.476,.327,.168]){
   bud(p,gold,0,y,.398,.149,.018,.019);
   bud(p,gold,0,y,.421,.039);
  }
  hoop(p,gold,0,.64,0,.326,.031,true);
 }else if(i===4)cyl(p,0x188961,0,.429,.426,.021,.075,.312,7);
 else bow(p,tie,i===3?-.251:0,.537,.428,1.19,.035);
 if(i===1)for(let k=-4;k<=4;k++)bud(p,0xffffff,.072*k,.471+.013*k*k,.434-.009*k*k,.046);
 if(i===3||i===5)hoop(p,tie,0,.611,0,.342,.083,true);
 if(i===5)for(let k=-3;k<=3;k++)bud(p,ivory,k*.093,.621,.424-k*k*.012,.023);
 bake(foot,'foot'+i+'-'+seat);
 head.rotation.order='XYZ';head.rotation.x=-.908;
 if(!cache.has('bakedhead'+i))portrait(head,i,skin);
 bake(head,'head'+i);
 return {base,head};
}
// Sloped and swept eaves use actual curved surfaces to keep the roof legible
// from the high board camera. Each style is baked once per level.
function roofRib(p,c,points,r){
 const path=new T.CatmullRomCurve3(points.map(t=>V(...t)));
 return geo(p,new T.TubeGeometry(path,Math.max(5,points.length-1),r,4),c,0,0,0);
}
function pavilion(p,color,level){
 const wood=level===1?0xa35e3e:0x9f3528,roof=level===3?0x147170:color;
 const ridge=(x,z)=>.031*x*x+.11*x*x*x*x*z*z+.248*(1-Math.abs(z))**1.65;
 function eaves(y,w,d){
  const shell=cached('eave'+[w,d],()=>{
   const g=new T.PlaneGeometry(2,2,14,10),v=g.attributes.position;
   for(let j=0;j<v.count;j++){
    const x=v.getX(j),z=-v.getY(j);
    v.setXYZ(j,w*x,ridge(x,z),d*z);
   }
   g.computeVertexNormals();return g;
  });
  geo(p, shell,roof,0,y,0);
  for(const z of [-1,1]){
   const path=Array.from({length:11},(_,i)=>{const x=(i-5)/5;return [x*w,y+ridge(x,z)-.012,d*z];});
   roofRib(p,level===1?wood:gilt,path,.033);
  }
  for(let j=-5;j<=5;j++){
   const x=j/5;
   const path=Array.from({length:9},(_,i)=>{const z=(i-4)/4;return [w*x,y+ridge(x,z)+.014,d*z];});
   roofRib(p,Math.abs(j)===5?gilt:level===1?0x513b36:navy,path,Math.abs(j)===5?.026:.015);
  }
  box(p,gold,0,y+.268,0,2*w+.05,.052,.056);
  for(const sign of [-1,1]){
   bud(p,gold,w*sign,y+.32,0,.045,.071,.042);
   if(level>=2)for(const side of [-1,1]){
    const x=w*sign*.85,z=d*side*.85;
    cyl(p,wood,x,y,z,.009,.01,.18,6);
    bud(p,0xf1472d,x,y-.093,z,.065,.078,.065);
    cyl(p,gilt,x,y-.195,z,.017,.027,.064,6);
   }
  }
 }
 for(let n=0;n<level;n++){
  const y=.18+n*.51,w=.68-.079*n,d=.39-.035*n;
  box(p,wood,0,y+.205,0,2*w,.443,2*d);
  box(p,n===0?ivory:gold,0,y,0,w*2+.13,.067,d*2+.11);
  for(const sign of [-1,1]){
   for(let j=-2;j<=2;j++){
    const x=j*w*.365,z=sign*(d+.015);
    box(p,navy,x,y+.19,z,w*.31,.303,.026);
    box(p,level===1?0xffeb9f:0xffce63,x,y+.212,z+sign*.02,w*.255,.218,.016);
    box(p,wood,x,y+.212,z+sign*.031,.022,.226,.012);
    box(p,wood,x,y+.241,z+sign*.032,w*.26,.02,.014);
   }
   for(let j=-1;j<=1;j++){
    box(p,gilt,sign*(w+.01),y+.21,j*d*.63,.02,.182,d*.49);
   }
   for(const side of [-1,1]){
    cyl(p,wood,w*sign,y+.218,d*side,.043,.051,.43,9);
    cyl(p,gilt,w*sign,y+.069,d*side,.05,.064,.101,9);
   }
   if(n){
    box(p,wood,0,y+.099,(d+.061)*sign,2*w+.16,.024,.024);
    for(let k=-3;k<=3;k++)box(p,gilt,k*w/3,y+.056,(d+.061)*sign,.021,.11,.018);
   }
  }
  box(p,color,0,y+.411,0,w*2+.16,.089,d*2+.14);
  eaves(y+.46,w+.19,d+.197);
 }
 if(level===3){
  cyl(p,gold,0,1.996,0,.019,.076,.261,12);
  bud(p,gold,0,2.09,0,.054);
 }
}
function exchangeTower(p,color,level){
 // Stacked Art Deco setbacks, curtains of glass and an illuminated crown.
 const stone=0xffe8b6,glass=0x146783;
 const wings=level===1?[0]:[-1,1,0];
 for(const sign of wings){
  const w=level===1?1.35:sign?.46:.73,x=.591*sign;
  const stories=level===1?2:sign?level:level+1;
  const h=.154+stories*.34;
  box(p,glass,x,(h+.16)/2,0,w,h-.16,.91);
  for(let j=0;j<stories;j++){
   const y=.16+j*.34;
   box(p,stone,x,y,0,w+.034,.063,.94);
   box(p,color,x,y+.069,0,w+.04,.068,.963);
   for(const side of [-1,1]){
    box(p,0x5fcbd5,x,y+.265,side*.46,w-.05,.041,.024);
    for(let k=0;k<3;k++)box(p,side>0?stone:color,x+side*(w/2+.005),y+.226,(k-1)*.28,.026,.187,.044);
   }
  }
  for(let j=0;j<=4;j++)for(const side of [-1,1]){
   box(p,j%2?ivory:gilt,x+w*(j/4-.5),h*.5+.084,side*.47,.027,h-.14,.037);
  }
  box(p,gilt,x,h,0,w+.092,.07,1.022);
  box(p,color,x,h+.064,0,w+.04,.093,.968);
  box(p,sign?0x12bcc3:stone,x,h+.13,0,w-.036,.058,.868);
  if(sign===0){
   box(p,glass,x,h+.194,0,w*.77,.132,.663);
   box(p,gold,x,h+.273,0,w*.85,.048,.703);
  if(level<3){
   box(p,0x66d6d7,x,h+.308,0,w*.67,.044,.483);
   for(let j=-2;j<=2;j++)box(p,ivory,x+j*w*.146,h+.342,0,.022,.019,.519);
   for(const s of [-1,1])box(p,gilt,x,h+.351,s*.252,w*.694,.041,.033);
  }
   if(level===3){
    cyl(p,gold,x,h+.405,0,.108,.234,.231,8);
    cyl(p,gilt,x,h+.592,0,.013,.038,.199,10);
    bud(p,ivory,x,h+.704,0,.044);
   }
  }else{
   for(const z of [-.29,.29])bud(p,0x208250,x,h+.18,z,.098);
  }
 }
 box(p,gold,0,.51,.521,.558,.066,.2);
 box(p,woodDoor,0,.33,.486,.219,.333,.037);
}
const woodDoor=0x7c392a;
// Brownstone stoops and cast-iron cornices give way to a stepped skyline.
function libertyHarbor(p,color,level){
 const brick=0xbb4f33,trim=0xffdbc0,slate=0x39495c,steel=0x273744;
 function brownstone(x,w,floors,tone){
  const h=.22+floors*.312;
  box(p,tone,x,(h+.16)/2,-.056,w,h-.16,.844);
  for(const side of [-1,1]){
   const z=side*.42-.056;
   for(let n=0;n<floors;n++){
    const y=.354+n*.312;
    for(const j of [-1,1]){
     const cx=x+j*w*.212,door=!n&&j===1&&side>0;
     box(p,trim,cx,y,z+side*.003,w*.32,.271,.037);
     box(p,door?color:navy,cx,y,z+side*.021,w*.255,.224,.027);
     box(p,door?gilt:(n+j+(x>0))%3===0?0xffbd4d:0x79c8d0,cx,y+.042,z+side*.039,w*.185,.083,.016);
     if(!door)box(p,trim,cx,y-.127,z+side*.036,w*.355,.036,.062);
    }
    for(const j of [-1,1])box(p,steel,x+side*w*.502,y,-.06+j*.162,.028,.204,.125);
    for(const j of [-1,1])box(p,0xf49a73,x+j*w*.445,y+.055,z+side*.009,.057,.044,.02);
   }
   for(let j=-2;j<=2;j++)box(p,trim,x+w*.187*j,h-.067,z+side*.025,.042,.089,.052);
  }
  box(p,trim,x,h,0,w+.049,.071,1.005);
  box(p,color,x,h+.064,0,w+.036,.068,.959);
  box(p,slate,x,h+.115,0,w-.057,.048,.81);
  for(const j of [-1,1])box(p,trim,x+j*(w/2-.015),h+.132,0,.052,.055,.918);
  const cx=x+w*.212;
  for(let i=0;i<2;i++)box(p,trim,cx,.181+.043*i,.476-.04*i,w*.39,.043,.221-.08*i);
  box(p,color,cx,.517,.469,w*.428,.056,.219).rotation.x=.18;
  return h+.13;
 }
 if(level===1){
  for(const side of [-1,1]){
   const x=side*.412,y=brownstone(x,.784,2,side<0?brick:0xdf7844);
   const cx=x+side*.231;
   box(p,brick,cx,y+.089,-.183,.154,.182,.217);
   box(p,trim,cx,y+.185,-.183,.196,.045,.252);
   for(const j of [-1,1])cyl(p,slate,cx,y+.227,-.183+j*.057,.042,.047,.064,8);
   box(p,0x7bcad1,x-side*.115,y+.028,.104,.264,.073,.32);
   box(p,trim,x-side*.115,y+.067,.104,.284,.019,.038);
  }
  return;
 }
 if(level===2){
  brownstone(-.438,.781,3,0xc9573c);
  const y=brownstone(.379,.814,3,0xa74332);
  // Rooftop cedar tank with a conical zinc cap and two iron bands.
  for(const x of [-.15,.15])for(const z of [-.15,.15])box(p,steel,.365+x,y+.093,z,.04,.205,.04);
  cyl(p,0xc0773f,.365,y+.266,0,.245,.243,.331,14);
  for(const a of [.15,.383])cyl(p,steel,.365,y+a,0,.249,.249,.027,14);
  cyl(p,slate,.365,y+.501,0,.02,.292,.155,14);
  bud(p,gilt,.365,y+.587,0,.037);
  for(const z of [-.22,.22]){
   box(p,trim,-.394,y+.077,z,.482,.154,.248);
   for(let k=-2;k<=2;k++)box(p,slate,-.394+k*.083,y+.16,z,.044,.019,.189);
  }
  for(let k=0;k<2;k++){
   const a=.571+k*.31;
   box(p,steel,-.106,a,.479,.512,.032,.18);
   box(p,steel,-.106,a+.113,.571,.512,.023,.022);
   for(let j=-2;j<=2;j++)box(p,steel,-.106+j*.116,a+.054,.571,.016,.119,.018);
  }
  for(const sign of [-1,1])box(p,slate,-.106,.721,.499+sign*.048,.499,.026,.021).rotation.z=.776;
  for(let j=-2;j<=2;j++)box(p,slate,-.106+j*.062,.721+j*.061,.501,.046,.019,.133);
  return;
 }
 const glass=0x11517b,blue=0x35a4c8,stone=0xffcf86;
 function block(x,y,w,d,h,stories,panes){
  box(p,glass,x,y+h/2,0,w,h,d);
  for(const sign of [-1,1]){
   for(let i=0;i<stories;i++){
    const a=y+h*(i+.55)/stories;
    box(p,i%3?blue:0x7de1ed,x,a,sign*d*.502,w,h*.5/stories,.023);
    box(p,i===1?0xffd765:blue,x+sign*w*.506,a,0,.023,h*.49/stories,d);
   }
   for(let j=0;j<=panes;j++){
    const t=j/panes-.5;
    box(p,j===0||j===panes?stone:gilt,x+w*t,y+h/2,sign*(d/2+.017),.036,h+.05,.043);
    box(p,stone,x+sign*(w/2+.018),y+h/2,t*d,.037,h+.05,.034);
   }
  }
  box(p,gold,x,y+h,0,w+.108,.066,d+.103);
  box(p,color,x,y+h+.052,0,w+.059,.052,d+.064);
 }
 block(0,.16,1.646,.939,.429,2,7);
 for(const sign of [-1,1]){
  block(sign*.598,.64,.408,.784,.461,2,2);
  block(sign*.598,1.159,.302,.567,.174,1,2);
 }
 block(0,.65,.698,.846,.88,5,4);
 block(0,1.596,.525,.636,.245,2,3);
 box(p,stone,0,1.935,0,.374,.114,.403);
 cyl(p,gold,0,2.064,0,.075,.241,.191,8);
 cyl(p,ivory,0,2.233,0,.012,.046,.221,8);
 bud(p,gilt,0,2.326,0,.035);
 box(p,gold,0,.448,.508,.6,.062,.163);
 box(p,navy,0,.304,.492,.249,.283,.053);
}
// Low, hipped giwa roof. Both the tile seams and the diagonal hip caps
// follow the same surface, so the curved overhang also reads from above.
function hanokRoof(p,y,w,d){
 const slate=0x354353,ridge=0x5f6c75;
 const point=(u,v,dy=0)=>{
  const h=Math.max(Math.abs(v),(Math.abs(u)-.5)*2);
  return [u*w,y+dy+.038*u*u+.059*u*u*v*v+.33*(1-h)**1.45,d*v];
 };
 const g=cached('giwa'+[w,d],()=>{
  const geo=new T.PlaneGeometry(2,2,16,8),v=geo.attributes.position;
  for(let i=0;i<v.count;i++)v.setXYZ(i,...point(v.getX(i),-v.getY(i),-y));
  geo.computeVertexNormals();return geo;
 });
 geo(p,g,slate,0,y,0);
 const seam=path=>roofRib(p,ridge,path,.016);
 for(const s of [-1,1]){
  const edge=axis=>Array.from({length:9},(_,i)=>{
   const t=i/4-1;
   return axis?point(s,t,-.012):point(t,s,-.012);
  });
  for(const a of [0,1]){
   const path=edge(a);
   roofRib(p,cream,path,.034);
   roofRib(p,slate,path.map(([x,b,z])=>[x,b+.035,z]),.028);
  }
  for(let i=-7;i<=7;i++){
   const u=i/8;
   const path=Array.from({length:5},(_,j)=>point(u,s*(1-(2-2*Math.max(.5,Math.abs(u)))*j/4),.012));
   seam(path);
   const [x,b,z]=path[0];
   cyl(p,ridge,x,b,z+s*.026,.024,.024,.04,7).rotation.x=pi/2;
  }
  for(let i=-3;i<=3;i++){
   const v=i/4;
   seam(Array.from({length:5},(_,j)=>point(s*(1-(1-Math.abs(v))*j/8),v,.011)));
  }
  for(const j of [-1,1]){
   const path=Array.from({length:6},(_,k)=>point(s*(.5+k/10),j*k/5,.037));
   roofRib(p,slate,path,.039);
   roofRib(p,ridge,path.map(([x,b,z])=>[x,b+.037,z]),.017);
  }
 }
 thread(p,ivory,[[-w*.54,y+.395,0],[0,y+.35,0],[w*.54,y+.395,0]],.045);
 thread(p,slate,[[-w*.56,y+.438,0],[0,y+.398,0],[w*.56,y+.438,0]],.037);
}
function haeunHarbor(p,color,level){
 const cedar=0x955633,bark=0x5e372a,stone=0xb3bbc2,jade=0x228977;
 const blossom=(x,y,z,s)=>{
  cyl(p,bark,x,y+.117*s,z,.022*s,.04*s,.234*s,7);
  bud(p,0xf67e9f,x-.097*s,y+.213*s,z,.141*s,.108*s,.139*s);
  bud(p,0xffaac0,x+.069*s,y+.261*s,z,.158*s,.131*s,.135*s);
  bud(p,0xffc7dc,x-.055*s,y+.323*s,z,.127*s,.107*s,.116*s);
 };
 if(level<=2){
  box(p,stone,0,.213,0,1.624,.126,.934);
  box(p,ivory,0,.269,0,1.708,.047,1.011);
  const top=.749+(level-1)*.516;
  for(let n=0;n<level;n++){
   const y=.282+n*.516,w=.711-.066*n,d=.377-.045*n;
   box(p,ivory,0,y+.219,0,w*2,.448,d*2);
   for(const s of [-1,1]){
    for(let j=-2;j<=2;j++){
     const x=j*w*.36,z=d*s;
     box(p,cedar,x,y+.21,z,w*.335,.399,.063);
     box(p,level===2&&!n?0x338c9c:0xffd988,x,y+.227,z+s*.035,w*.272,.321,.024);
     for(const i of [-1,1]){
      box(p,cedar,x,y+.218+i*.09,z+s*.049,w*.291,.018,.014);
      box(p,bark,x+w*i*.046,y+.228,z+s*.049,.014,.341,.016);
     }
    }
    for(let j=-1;j<2;j++)box(p,bark,w*s,y+.233,j*.201,.035,.365,.033);
    for(const sign of [-1,1]){
     const x=w*s,z=sign*(d+.053);
     cyl(p,cedar,x,y+.21,z,.036,.048,.481,9);
     cyl(p,stone,x,y+.048,z,.053,.075,.094,8);
     box(p,jade,x,y+.436,z,.159,.085,.13);
    }
    if(n){
     box(p,cedar,0,y+.069,s*(d+.141),1.493,.036,.036);
     for(let j=-4;j<=4;j++)box(p,cedar,.18*j,y+.022,s*(d+.141),.031,.127,.031);
    }
   }
   box(p,bark,0,y+.43,0,2*w+.19,.063,2*d+.206);
   box(p,color,0,y+.481,0,2*w+.236,.081,2*d+.235);
  }
  hanokRoof(p,top+.072,.876,.532);
  for(const z of [-.49,.49])box(p,stone,0,.228,z,.651,.092,.183);
  if(level===2){
   for(let j=-3;j<=3;j++)box(p,j%2?color:cream,.124*j,.697,.491,.121,.089,.181).rotation.x=.22;
   blossom(.722,.218,.428,.92);
   blossom(-.753,.22,.428,.78);
  }else blossom(-.725,.22,.418,.78);
  return;
 }
 // Curved sea-glass towers, twin silver roof fins and a blossom sky garden.
 const glass=0x16718e,steel=0xc9e2ed;
 box(p,glass,0,.334,0,1.625,.352,.96);
 for(const s of [-1,1])for(let j=-4;j<=4;j++){
  box(p,ivory,j*.188,.317,s*.483,.024,.306,.033);
 }
 box(p,steel,0,.497,0,1.771,.078,1.065);
 box(p,color,0,.563,0,1.701,.08,1.014);
 box(p,0x4e9951,0,.606,0,1.562,.022,.936);
 function wave(x,z,r,stories){
  const h=.208*stories,y=.619,cap=y+h;
  cyl(p,glass,x,y+h/2,z,r*.726,r,h,20);
  for(let i=0;i<=stories;i++){
   const a=y+.208*i,b=r*(1-.274*i/stories);
   cyl(p,i===stories?gold:ivory,x,a,z,b+.019,b+.024,.04,20);
   if(i<stories)cyl(p,i%2?0x57cadc:0x348ebb,x,a+.12,z,b-.008,b-.003,.067,20);
  }
  for(let j=0;j<10;j++){
   const a=j*pi/5,cos=Math.cos(a),sin=Math.sin(a);
   const bar=box(p,j%5?steel:color,x+(r*.863+.008)*cos,y+h/2,z+(r*.863+.008)*sin,.028,h+.03,.033);
   bar.rotation.order='YXZ';bar.rotation.y=pi/2-a;bar.rotation.x=-Math.atan2(.274*r,h);
  }
  cyl(p,color,x,cap+.069,z,r*.734,r*.74,.102,20);
  cyl(p,0x133a63,x,cap+.134,z,r*.67,r*.71,.044,20);
  cyl(p,0x73d8e1,x,cap+.186,z,r*.253,r*.322,.097,10);
  cyl(p,gold,x,cap+.241,z,r*.181,r*.212,.026,10);
  for(const s of [-1,1]){
   const fin=box(p,steel,x+s*r*.357,cap+.165,z,r*.128,r*.523,r*.92);
   fin.rotation.x=.41*s;fin.rotation.z=s*.158;
  }
 }
 wave(.477,.033,.325,4);
 wave(-.252,-.048,.451,7);
 blossom(-.688,.618,.329,.89);
 blossom(.162,.618,.366,.63);
 box(p,gold,0,.447,.516,.574,.051,.147);
}
// The deck, the preview and the property sheet all derive a style from the
// same immutable parcel. A sale or an upgrade never rerolls the architecture.
const estates={
 cn:[['garden','pavilion','resort'],['pavilion','garden','resort','pearl'],
     ['tower','resort','pearl','pavilion'],['pearl','tower','resort','pavilion']],
 us:[['cape','us','miami'],['us','clock','cape','miami'],
     ['miami','us','cape','clock'],['clock','us','miami']],
 kr:[['kr','cafe','gate'],['cafe','kr','gate','signal'],
     ['gate','signal','kr','cafe'],['signal','kr','gate','cafe']]
};
const estateNames={
 garden:['水巷人家','月门茶院','揽月书楼'],
 pavilion:['灯市小铺','迎客楼','飞檐金阁'],
 resort:['彩瓦别墅','花园酒店','金顶行宫'],
 tower:['滨江商铺','江畔公馆','金融中心'],
 pearl:['明珠展馆','观江餐厅','江城明珠塔'],
 us:['红砖联排','水塔公寓','金冠摩天楼'],
 cape:['白帆小屋','灯塔旅馆','海岬度假村'],
 miami:['泳池别墅','棕榈酒店','海滨俱乐部'],
 clock:['钟楼邮局','铜顶车站','中央大钟楼'],
 kr:['瓦舍韩屋','木庭茶馆','海云双子塔'],
 cafe:['街角咖啡','温室花房','天空烘焙坊'],
 gate:['石拱门楼','彩绘城门','丹青城楼'],
 signal:['灯光剧场','空中餐厅','海云观景塔']
};
function styleOf(t){
 const tier=t?.tier;
 if(Number.isInteger(t?.id)&&Object.hasOwn(estates,t.region)){
  const pool=estates[t.region][tier]??estates[t.region][0];
  return pool[(t.id+Math.floor(t.id/7))%pool.length];
 }
 // Older saves and previews may have no region, ID or tier.
 if(t?.region==='us'||t?.region==='kr')return t.region;
 return tier===0||tier===1?'pavilion':tier===3?'tower':'resort';
}
export function houseTitle(tile,level=1){return estateNames[styleOf(tile)][level-1];}

// Gables are solid at both ends, with individually raised ribs on each slope.
function gable(p,x,y,z,w,d,rise,roof,face,trim,n=6){
 const prism=cached('gable',()=>{
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute([
   .5,0,.5, .5,0,-.5, .5,1,0, -.5,0,-.5, -.5,0,.5, -.5,1,0
  ],3));
  g.computeVertexNormals();return g;
 });
 geo(p,prism,face,x,y,z).scale.set(w-.107,rise,d-.062);
 const length=Math.hypot(rise,d/2);
 for(const s of [-1,1]){
  const a=group(p,x,y+rise/2,z+s*d/4);
  a.rotation.x=s*Math.atan2(2*rise,d);
  box(a,roof,0,0,0,w,.054,length+.032);
  box(a,trim,0,-.011,s*length/2,w+.01,.038,.038);
  for(let j=0;j<=n;j++){
   box(a,j===0||j===n?trim:roof,(w-.032)*(j/n-.5),.034,0,.027,.022,length);
  }
 }
 box(p,trim,x,y+rise+.022,z,w+.045,.049,.064);
}
function shopFloor(p,x,y,z,w,d,h,wall,frame,panes,glass=0x156189){
 box(p,wall,x,y+h*.5,z,w,h,d);
 for(const s of [-1,1]){
  const front=z+s*d/2;
  for(let j=0;j<panes;j++){
   const cx=x+w*((j+.5)/panes-.5),a=w/panes*.736;
   box(p,frame,cx,y+h*.5,front,a+.053,h*.814,.047);
   box(p,glass,cx,y+h*.5,front+s*.026,a,h*.677,.024);
   box(p,(j+s)%3?0x94dfdf:0xffd680,cx,y+h*.65,front+s*.043,a*.84,h*.159,.014);
   box(p,frame,cx,y+.056,front+s*.04,a+.079,.037,.073);
  }
  for(let j=-1;j<=1;j++){
   box(p,glass,x+s*w/2,y+h*.52,z+j*d*.281,.038,h*.58,d*.196);
  }
 }
 box(p,frame,x,y+h,z,w+.069,.062,d+.087);
}
function waterGarden(p,color,level){
 const wall=0xfffaeb,stone=0x455065,red=0xcd3424;
 box(p,0xbfcabf,0,.174,0,1.789,.036,1.101);
 box(p,0x3bafbf,-.32,.197,.278,.846,.021,.373);
 for(const x of [-.6,-.51,-.179])cyl(p,0x6ca25f,x,.214,.245,.063,.064,.013,9);
 for(let i=0;i<level;i++){
  shopFloor(p,-.064,.205+i*.425,-.194,1.482,.532,.42,wall,woodDoor,5,0xd48a46);
 }
 const top=.21+.425*level;
 gable(p,-.064,top,-.194,1.678,.708,.295,stone,wall,navy,12);
 for(const s of [-1,1]){
  // Stepped white firewalls with black stone caps.
  for(let j=-2;j<=2;j++){
   const h=.455-Math.abs(j)*.112,z=-.194+j*.137,x=s*.738-.065;
   box(p,wall,x,top+h/2,z,.071,h,.138);
   box(p,stone,x,top+h+.017,z,.104,.041,.158);
  }
  const x=s*.623-.064;
  for(let j=0;j<level;j++){
   const y=top-.135-.425*j;
   bud(p,red,x,y,.163,.071,.081,.071);
   cyl(p,gold,x,y-.089,.163,.021,.032,.057,8);
  }
 }
 const wing=group(p,.519,.233,.226);
 wing.rotation.y=-pi/2;
 shopFloor(wing,0,0,0,.626,.463,.364,wall,woodDoor,2);
 gable(wing,0,.371,0,.717,.587,.196,stone,wall,navy);
 for(const s of [-1,1]){
  box(p,wall,-.331+s*.379,.337,.49,.31,.302,.07);
  box(p,stone,-.331+s*.379,.492,.49,.339,.052,.111);
 }
 hoop(p,stone,-.331,.373,.491,.23,.051,false,20);
 hoop(p,gold,-.331,.373,.519,.212,.019,false,20);
 box(p,color,-.331,.214,.503,.452,.068,.176);
 if(level===3){
  const lantern=group(p,-.066,top+.25,-.19);
  shopFloor(lantern,0,0,0,.673,.457,.312,red,gilt,3,0xa03c1d);
  gable(lantern,0,.336,0,.804,.618,.252,color,wall,gilt);
  bud(lantern,gold,0,.692,0,.071);
 }
}
function headland(p,color,level){
 const red=0xd63d38,blue=0x234574;
 const x=-.343;
 for(let i=0;i<level;i++){
  const y=.19+i*.389;
  shopFloor(p,x,y,-.028,.938,.823,.389,ivory,blue,3);
  for(const s of [-1,1])box(p,color,x,y+.083,s*.474,1,.044,.071);
 }
 const y=.192+.389*level;
 gable(p,x,y,-.037,1.053,1.056,.316,color,cream,ivory,9);
 for(const s of [-1,1]){
  const dormer=group(p,x+.22*s,y+.065,.248);
  box(dormer,cream,0,.082,0,.206,.221,.245);
  box(dormer,blue,0,.077,.127,.131,.151,.018);
  box(dormer,ivory,0,.077,.139,.023,.151,.021);
  const roof=group(dormer);roof.rotation.y=pi/2;
  gable(roof,0,.183,0,.313,.266,.105,blue,cream,ivory,3);
 }
 for(let k=-2;k<=2;k++)box(p,k%2?color:ivory,x+.145*k,.53,.504,.145,.063,.213).rotation.x=.22;
 const tower=group(p,.509,.172,-.044),h=.35+.412*level;
 cyl(tower,ivory,0,h/2,0,.201,.351,h,12);
 for(let j=0;j<level;j++){
  const f=(j+.42)/level,r=.359-.15*f;
  cyl(tower,red,0,h*f,0,r-.012,r+.012,.149,12);
 }
 cyl(tower,navy,0,h,0,.338,.242,.103,16);
 cyl(tower,0xffdb80,0,h+.126,0,.181,.193,.181,12);
 for(let k=0;k<8;k++){
  const a=k*pi/4;
  cyl(tower,blue,.186*Math.cos(a),h+.127,.186*Math.sin(a),.018,.021,.199,6);
 }
 cyl(tower,red,0,h+.282,0,.044,.287,.174,12);
 bud(tower,gold,0,h+.401,0,.048);
 for(const z of [.284,.441])bud(p,0x42945e,.618,.262,z,.124,.139,.123);
}
function oceanClub(p,color,level){
 const coral=0xf68569,sky=0x1d94b5;
 function deck(y,h,w,c){
  const r=w/2;
  box(p,c,0,y,0,1.022,h,w);
  for(const s of [-1,1])cyl(p,c,s*.511,y,0,r,r,h,16);
 }
 for(let i=0;i<level;i++){
  const y=.178+i*.471;
  deck(y+.192,.391,.711,sky);
  deck(y+.269,.061,.724,0x9de4eb);
  deck(y+.036,.079,.816,coral);
  deck(y+.368,.073,.795,color);
  deck(y+.436,.087,.851,ivory);
  for(const s of [-1,1]){
   for(let j=-3;j<=3;j++)box(p,ivory,.166*j,y+.21,.367*s,.032,.321,.029);
   for(let k=-1;k<=1;k++)box(p,cream,s*.858,y+.222,k*.187,.041,.282,.043);
  }
 }
 const top=.189+level*.471;
 deck(top,.038,.786,0xead9bf);
 box(p,ivory,-.037,top+.034,.015,.871,.067,.571);
 box(p,0x23c6de,-.037,top+.074,.015,.802,.026,.518);
 for(const z of [-.181,.207])box(p,0xb2f5e9,-.037,top+.091,z,.739,.013,.022);
 for(const s of [-1,1]){
  const x=s*.619,z=-s*.111;
  box(p,ivory,x,top+.087,z+.163,.232,.071,.119);
  box(p,coral,x,top+.127,z+.163,.19,.021,.124);
  const pole=group(p,x,top,z-.08);
  cyl(pole,ivory,0,.201,0,.014,.021,.35,7);
  for(let i=0;i<8;i++){
   const wedge=cached('umbrella'+i,()=>new T.CylinderGeometry(.024,.198,.105,1,1,false,i*pi/4,pi/4));
   geo(pole,wedge,i%2?cream:coral,0,.371,0);
  }
  bud(pole,gold,0,.451,0,.031);
 }
 if(level>1){
  // A terraced penthouse and vertical neon blade face the promenade.
  const y=top+.175;
  box(p,coral,0,y,-.368,.819,.35,.282);
  box(p,sky,0,y,-.21,.731,.189,.044);
  box(p,color,0,y+.182,-.368,.908,.077,.359);
  if(level===3){
   cyl(p,gold,0,y+.359,-.361,.018,.043,.357,9);
   bud(p,0xff7d69,0,y+.559,-.361,.078);
  }
 }
 const h=.362*level;
 box(p,coral,-.415,.254+h/2,.428,.184,h,.121);
 for(let j=-1;j<=1;j++)box(p,0xffe099,-.416+j*.051,.269+h/2,.495,.016,h-.059,.031);
 box(p,navy,0,.341,.401,.327,.308,.071);
 box(p,gold,0,.502,.47,.56,.052,.233);
}
function clockHall(p,color,level){
 const copper=0x278679,brick=0xb84c37;
 const h=.417*level+.188;
 for(let i=0;i<level;i++)shopFloor(p,0,.191+.417*i,0,1.582,.748,.411,brick,cream,7);
 gable(p,0,h,0,1.743,.976,.241,copper,cream,0x84c1a2,14);
 const y=h+.312;
 box(p,cream,0,(y+.439)/2,0,.638,y+.089,1.013);
 box(p,brick,0,y,.003,.559,.453,1.056);
 for(const s of [-1,1]){
  box(p,copper,0,y-.234,.534*s,.707,.052,.101);
  for(const j of [-1,1]){
   box(p,color,.266*j,h/2+.092,s*.518,.062,h-.09,.079);
   box(p,gilt,.27*j,y,s*.53,.038,.453,.032);
  }
  box(p,navy,0,.395,s*.522,.321,.472,.033);
  cyl(p,navy,0,.603,s*.526,.161,.161,.031,18).rotation.x=pi/2;
  for(let j=-1;j<=1;j++)box(p,gold,j*.108,.429,s*.546,.015,.426,.016);
  if(level>1)for(let j=0;j<level-1;j++){
   const center=.929+j*.383;
   box(p,copper,0,center,s*.517,.339,.221,.057);
   for(let k=-1;k<=1;k++)box(p,gilt,k*.11,center,s*.552,.034,.175,.029);
   box(p,gold,0,center-.118,s*.549,.411,.039,.081);
  }
  cyl(p,gold,0,y,s*.539,.222,.222,.059,24).rotation.x=pi/2;
  cyl(p,ivory,0,y,s*.566,.189,.189,.024,24).rotation.x=pi/2;
  box(p,navy,.049*s,y+.035,s*.583,.141,.027,.019).rotation.z=.624*s;
  box(p,navy,-.046*s,y+.067,s*.584,.033,.174,.019).rotation.z=.592*s;
 }
 box(p,copper,0,y+.248,0,.746,.095,1.086);
 box(p,color,0,y+.322,0,.662,.057,.868);
 const spire=level===3?.492:.298;
 cyl(p,copper,0,y+.346+spire/2,0,.109,.545,spire,4).rotation.y=pi/4;
 cyl(p,gold,0,y+.394+spire,0,.018,.079,.144,9);
 bud(p,gold,0,y+.488+spire,0,.058);
}
function skyCafe(p,color,level){
 const rose=0xf68e82,frame=0x654539,glass=0x448ba0;
 for(let j=0;j<level;j++){
  const y=.181+j*.447;
  shopFloor(p,0,y,0,1.547,.862,.445,j%2?rose:0xffd39d,frame,j?5:3,glass);
  box(p,ivory,0,y+.42,0,1.691,.082,1.01);
  for(let k=-3;k<=3;k++){
   box(p,k%2?color:cream,k*.184,y+.361,.488,.184,.082,.231).rotation.x=.31;
  }
 }
 const h=.211+.447*level;
 box(p,color,0,h,0,1.704,.092,.987);
 box(p,0x60aa79,0,h+.059,0,1.562,.046,.838);
 // A sculpted porcelain coffee cup with a loop handle and a rosette.
 const c=group(p,-.364,h+.072,.019);
 cyl(c,ivory,0,.024,0,.369,.331,.074,18);
 cyl(c,rose,0,.201,0,.311,.194,.342,18);
 cyl(c,cream,0,.372,0,.325,.306,.055,18);
 cyl(c,woodDoor,0,.399,0,.273,.273,.024,18);
 hoop(c,cream,-.312,.254,0,.126,.04,false,16);
 for(let j=-2;j<=2;j++){
  bud(c,cream,.009*j,.414,.065*j,.133-.025*Math.abs(j),.012,.029);
 }
 if(level>1){
  shopFloor(p,.404,h+.065,0,.606,.665,.276,glass,cream,3);
  gable(p,.404,h+.362,0,.743,.793,.214,0x6ac9d1,glass,ivory);
 }
 if(level===3){
  for(const s of [-1,1]){
   const x=.412+s*.243;
   cyl(p,gilt,x,h+.653,0,.024,.024,.324,8);
   bud(p,rose,x,h+.836,0,.132,.156,.132);
   bud(p,0xffcaae,x+.077,h+.894,0,.094);
  }
 }
 for(const s of [-1,1]){
  const x=.682*s;
  cyl(p,rose,x,.248,.481,.088,.059,.175,9);
  bud(p,0x44905d,x,.376,.488,.106,.113,.102);
 }
 if(level===1)for(let j=-1;j<=1;j++)bud(p,j?0x2d8755:0x69bc79,.486,h+.244,j*.237,.181,.234,.188);
}
function cityGate(p,color,level){
 const vermilion=0xbb3e2d,jade=0x10735b,slate=0x223444;
 const stone=0xe3d5b6;
 box(p,stone,0,.393,0,1.648,.456,.832);
 for(const s of [-1,1]){
  const z=s*.431;
  for(let j=-3;j<=3;j++){
   box(p,0xbcae98,j*.221,.389,z,.205,.102,.028);
  }
  cyl(p,woodDoor,0,.356,z+s*.03,.205,.205,.053,18).rotation.x=pi/2;
  box(p,woodDoor,0,.263,z+s*.032,.411,.196,.054);
  box(p,gilt,0,.337,z+s*.061,.016,.346,.012);
  for(const j of [-1,1])bud(p,gilt,j*.049,.348,z+s*.079,.02);
 }
 box(p,ivory,0,.618,0,1.734,.063,.934);
 for(let i=0;i<level;i++){
  const y=.646+i*.573,w=.743-i*.116,d=.388-i*.052;
  box(p,vermilion,0,y+.138,0,w*1.87,.286,d*1.791);
  for(const s of [-1,1]){
   for(let j=-2;j<=2;j++){
    const x=j*w*.411;
    box(p,jade,x,y+.149,d*s,w*.331,.19,.032);
    box(p,0xffc453,x,y+.139,d*s+s*.021,w*.214,.137,.018);
    box(p,woodDoor,x,y+.138,d*s+s*.034,.025,.16,.01);
   }
   for(const j of [-1,1]){
    cyl(p,vermilion,s*w,y+.149,j*d,.041,.046,.302,9);
    cyl(p,gilt,s*w,y+.022,j*d,.049,.061,.066,9);
   }
  }
  const w2=w+.16,d2=d+.151;
  box(p,jade,0,y+.271,0,w2*2-.147,.084,d2*2-.119);
  box(p,color,0,y+.313,0,w2*2,.053,d2*2);
  for(const s of [-1,1]){
   for(let j=-5;j<=5;j++)box(p,j%2?vermilion:ivory,j*w2*.173,y+.269,d2*s-.02*s,.067,.072,.067);
  }
  // Double-curved, tiled roof on a narrower frame at each successive level.
  const eave=cached('gate'+i,()=>{
   const g=new T.PlaneGeometry(2,2,16,8),v=g.attributes.position;
   for(let k=0;k<v.count;k++){
    const x=v.getX(k),z=-v.getY(k);
    const a=Math.max(Math.abs(z),Math.max(0,(Math.abs(x)-.5)*2));
    v.setXYZ(k,x*w2,.229*(1-a)**1.56+.089*(x*z)**2,z*d2);
   }
   g.computeVertexNormals();return g;
  });
  geo(p,eave,slate,0,y+.346,0);
  for(const s of [-1,1]){
   const edge=Array.from({length:7},(_,k)=>{
    const x=(k-3)/3;
    return [w2*x,y+.35+.089*x*x,s*d2];
   });
   roofRib(p,ivory,edge,.027);
   roofRib(p,slate,edge.map(([x,a,z])=>[x,a+.024,z]),.028);
   for(let j=-3;j<=3;j++){
    const x=j*w2/7;
    box(p,0x516371,x,y+.452,d2*.497*s,.024,.03,d2*1.074).rotation.x=s*Math.atan2(.216,d2);
   }
   for(const j of [-1,1]){
    roofRib(p,0x45546a,[[w2*j*.48,y+.586,0],[w2*j*.753,y+.458,d2*s*.5],[w2*j,y+.44,d2*s]],.036);
    bud(p,gold,j*w2,y+.464,d2*s,.037);
   }
  }
  box(p,ivory,0,y+.562,0,w2*1.119,.079,.103);
  box(p,slate,0,y+.611,0,w2*1.189,.034,.119);
 }
}
function observatory(p,color,level,pearl){
 const glass=pearl?0xa12d4b:0x2755a4,strip=pearl?0xf67d57:0x59dddc;
 const h=level===1?.662:.791;
 shopFloor(p,0,.189,0,1.589,.889,h-.218,pearl?ivory:0x225368,color,6,0x174973);
 box(p,ivory,0,h,0,1.687,.098,1.039);
 box(p,pearl?0x468859:0x3d6a9d,0,h+.058,0,1.594,.046,.919);
 box(p,navy,0,.348,.498,.319,.34,.062);
 box(p,gold,0,.491,.528,.55,.049,.158);
 box(p,ivory,0,.31,.535,.018,.239,.021);
 for(const s of [-1,1]){
  for(let j=-1;j<=1;j++){
   const x=s*(.658-.109*Math.abs(j));
   bud(p,j===0?0x67b581:0x238a58,x,h+.161,j*.266,.122,.144,.126);
  }
 }
 if(pearl){
  const globe=(y,r)=>{
   cyl(p,gold,0,y-r*.694,0,r*.744,r*.626,.083,16);
   orb(p,glass,0,y,0,r,r*.903,r);
   cyl(p,navy,0,y,0,r*1.024,r*1.024,.111,24);
   for(const a of [-1,1])cyl(p,gold,0,y+a*.061,0,r*1.038,r*1.038,.028,24);
   for(let j=0;j<16;j++){
    const a=pi*j/8;
    cyl(p,j%3?0xffd16b:ivory,r*1.024*Math.cos(a),y,r*1.024*Math.sin(a),.016,.016,.104,5);
   }
  };
  const y=level===1?.957:1.284;
  for(let j=0;j<3;j++){
   const a=j*pi*2/3;
   const leg=cyl(p,ivory,.282*Math.sin(a),(y+h)/2,.282*Math.cos(a),.053,.093,y-h+.204,10);
   leg.rotation.order='YXZ';leg.rotation.y=a;leg.rotation.x=-.44;
  }
  globe(y,level===1?.336:.423);
  if(level===3){
   for(const s of [-1,1])cyl(p,ivory,s*.12,1.764,0,.069,.078,.624,10);
   globe(2.09,.263);
  }
  const top=level===3?2.262:level===1?1.196:1.623;
  cyl(p,gold,0,top+.137,0,.012,.084,.339,10);
  bud(p,strip,0,top+.283,0,.048);
 }else{
  const y=.638+.437*level;
  cyl(p,ivory,0,(y+h)/2,0,.102,.198,y-h,12);
  for(let j=0;j<level;j++)cyl(p,color,0,h+.137+j*.369,0,.186-.021*j,.189-.021*j,.051,16);
  if(level===3){
   cyl(p,glass,0,1.338,0,.176,.313,.213,16);
   cyl(p,gold,0,1.235,0,.322,.284,.045,16);
   for(const s of [-1,1]){
    box(p,ivory,.265*s,1.068,0,.047,.523,.043).rotation.z=s*.286;
    bud(p,gold,.619*s,h+.404,0,.042);
    cyl(p,ivory,.619*s,h+.269,0,.012,.024,.258,7);
   }
  }
  cyl(p,ivory,0,y-.108,0,.447,.223,.188,18);
  cyl(p,glass,0,y+.007,0,.386,.446,.207,18);
  for(let j=0;j<12;j++){
   const a=j*pi/6;
   box(p,j%4?strip:0xffca6e,.414*Math.sin(a),y,.414*Math.cos(a),.091,.105,.046).rotation.y=a;
  }
  cyl(p,ivory,0,y+.123,0,.333,.434,.063,18);
  cyl(p,color,0,y+.202,0,.26,.29,.109,18);
  cyl(p,gilt,0,y+.281,0,.192,.297,.059,18);
  const h2=level===1?.166:.374;
  cyl(p,ivory,0,y+.268+h2/2,0,.02,.069,h2,10);
  cyl(p,0xf74f41,0,y+.254+h2*.69,0,.039,.052,h2*.24,10);
  bud(p,0xf74f41,0,y+.261+h2,0,.038);
 }
}
// One merged template per silhouette. Seat colours replace a marker in the
// colour buffer only, sharing positions, normals and indices across owners.
const paintSlot=0xff00ff;
function estateGeometry(style,level,owner){
 const key='home:'+style+':'+level;
 const template=cached(key,()=>{
  const p=new T.Group(),color=paintSlot;
  if(style==='resort')resort(p,color,level);
  else{
   box(p,navy,0,.063,0,1.868,.113,1.17);
   box(p,color,0,.132,0,1.869,.066,1.18);
   const build={pavilion,tower:exchangeTower,us:libertyHarbor,kr:haeunHarbor,
    cape:headland,garden:waterGarden,miami:oceanClub,clock:clockHall,cafe:skyCafe,
    gate:cityGate,signal:observatory,pearl:observatory};
   build[style](p,color,level,style==='pearl');
  }
  const shape=bake(p,key).children[0].geometry;
  shape.computeBoundingBox();
  const bounds=shape.boundingBox,extent=bounds.getSize(V()),center=bounds.getCenter(V());
  const scale=Math.min(1/extent.x,.69/extent.z,1.35/extent.y);
  shape.translate(-center.x,-bounds.min.y,-center.z);
  shape.scale(scale,scale,scale);
  const a=shape.attributes.color,slots=[];
  for(let j=0;j<a.count;j++)if(a.getX(j)===1&&a.getY(j)===0&&a.getZ(j)===1)slots.push(j);
  return {shape,slots};
 });
 return cached(key+':seat:'+owner,()=>{
  const {shape,slots}=template,g=new T.BufferGeometry();
  const paint=shape.attributes.color.clone(),c=new T.Color(colors[owner]??colors[0]);
  for(const j of slots)paint.setXYZ(j,c.r,c.g,c.b);
  for(const [name,attribute] of Object.entries(shape.attributes))g.setAttribute(name,name==='color'?paint:attribute);
  g.setIndex(shape.index);
  g.boundingBox=shape.boundingBox;g.boundingSphere=shape.boundingSphere;
  return g;
 });
}
export function house(parent,owner,level,tile){
 const style=styleOf(tile),p=group(parent);
 p.userData.style=style;p.userData.title=houseTitle(tile,level);
 geo(p,estateGeometry(style,level,owner),enamel,0,0,0);
 return p;
}
function resort(p,color,level){
 const w=[1.34,1.34,1.6,1.77][level];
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
   roofRib(p,0xffdf74,Array.from({length:6},(_,j)=>{
    const r=.432*Math.cos(j*.293);
    return [r*Math.sin(a),y+.311+.344*Math.sin(j*.293),r*Math.cos(a)];
   }),.014);
  }
  cyl(p,gilt,0,y+.703,0,.027,.087,.15,10);
  bud(p,gilt,0,y+.791,0,.055);
  box(p,navy,0,.481,.55,.755,.081,.181);
  box(p,gilt,0,.536,.55,.79,.031,.201);
 }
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

import * as T from './three.js';
import {bevel,group,house} from './models.js';
import {colors} from './table.js';

// A stone quay with an enamel edge in the owner's colour. Bake its brass
// steps, corner lights and walkway together so each quay costs one draw.
const cache=new Map(),finish=new T.MeshStandardMaterial({vertexColors:true,roughness:.68,metalness:.094});
function pier(w,d,h,owner,a,b){
 const key=[w,d,h,owner,a,b].join();
 if(cache.has(key))return cache.get(key);
 const pos=[],norm=[],tints=[],idx=[];
 function stone(col,x,y,z,W,H,D,r=.018){
  const g=bevel(W,H,D,Math.min(r,W*.475,H*.475,D*.475),3);
  const rgb=new T.Color(col),pts=g.attributes.position,n=g.attributes.normal;
  const offset=pos.length/3;
  for(let i=0;i<pts.count;i++){
   pos.push(x+pts.getX(i),y+pts.getY(i),z+pts.getZ(i));
   norm.push(n.getX(i),n.getY(i),n.getZ(i));
   tints.push(rgb.r,rgb.g,rgb.b);
  }
  for(const i of g.index.array)idx.push(offset+i);
 }
 const gold=0xffbb50,ivory=0xffe6b7,tint=colors[owner];
 // The deep bridge sites rest on pile caps instead of solid walls.
 const high=h>1.71;
 if(high){
  stone(0x234354,0,-.397,0,.918*w,.282,.918*d,.083);
  for(const s of [-1,1])for(const f of [-1,1]){
   const x=s*w*.31,z=f*d*.313;
   stone(0x173950,x,-h*.5-.17,z,w*.165,h-.32,d*.169,.083);
   stone(0xc3894c,x,-.61,z,w*.187,.207,d*.188,.042);
   stone(0x254a66,x,-h+.26,z,w*.223,.509,d*.23,.055);
   stone(gold,x,-h+.479,z,w*.215,.073,d*.22,.021);
  }
 }else stone(0x284655,0,-h*.5,0,.918*w,h-.24,.918*d,.128);
 stone(gold,0,-.287,0,w*.946,.087,d*.946,.033);
 stone(tint,0,-.183,0,.966*w,.163,.966*d,.061);
 stone(ivory,0,-.063,0,.944*w,.126,.944*d,.058);
 stone(tint,0,-.013,0,.885*w,.052,.882*d,.019);
 stone(0xffedcc,0,.007,0,.842*w,.04,.846*d,.014);
 // These steps touch only the edge of the corresponding playing card.
 const L=a?w:d,B=a?d:w;
 function step(x,z,y,length,width,height,c){
  stone(c,a*x+b*z,y,b*x-a*z,a?length:width,height,a?width:length);
 }
 step(.477*L,0,-.016,L*.127,B*.443,.121,gold);
 step(.472*L,0,.048,L*.112,B*.38,.057,tint);
 for(const s of [-1,1]){
  step(.43*L,s*.226*B,.023,.149,.147,.136,0x704325);
  step(.43*L,s*.226*B,.115,.127,.126,.089,0xffd78a);
 }
 if(w>2.5&&d>2.5){
  for(const s of [-1,1]){
   const x=s*w*.336,z=d*.392;
   stone(0xbb7644,x,.075,z,.427,.119,.188,.029);
   stone(0xffe09a,x,.139,z,.447,.038,.204);
   stone(0x438653,x,.186,z,.391,.11,.166,.049);
   stone(0xa1cc5e,x-.093,.237,z,.166,.116,.143,.053);
   stone(0xff8f7b,x+.068,.23,z,.127,.097,.122,.045);
  }
 }
 const g=new T.BufferGeometry();
 for(const [name,array] of Object.entries({position:pos,normal:norm,color:tints})){
  g.setAttribute(name,new T.Float32BufferAttribute(array,3));
 }
 g.setIndex(idx);
 cache.set(key,g);return g;
}

export function buildEstate(pad,owner,level){
 const {x,y,z,w,d,road}=pad.site;
 const a=Math.sign(Math.round(pad.x-x)),b=Math.sign(Math.round(pad.z-z));
 const dock=group(pad.root,x-pad.x,.163,z-pad.z);
 const base=new T.Mesh(pier(w,d,y+(pad.shape==='twin'?.17:1.08),owner,a,b),finish);
 base.receiveShadow=base.castShadow=true;dock.add(base);
 const building=house(dock,owner,level,pad.t);
 const k=Math.min(w*.837,d*1.092);
 const depth=Math.min(k,d*(road?.863:1.062));
 const shift=d*(road?.096:.026);
 building.position.set(0,.031,shift);
 // Test the actual roof silhouette against the rear street. A narrow
 // steeple can rise higher than a flat roof without obscuring a price.
 let ceiling=k;
 if(road){
  building.updateWorldMatrix(true,true);
  const inv=building.matrixWorld.clone().invert(),v=new T.Vector3();
  const clearance=z+shift-road.z-road.d*.5-.051;
  building.traverse(mesh=>{
   if(!mesh.isMesh)return;
   const g=mesh.geometry.attributes.position,local=inv.clone().multiply(mesh.matrixWorld);
   for(let i=0;i<g.count;i++){
    v.fromBufferAttribute(g,i).applyMatrix4(local);
    if(v.y<.02)continue;
    ceiling=Math.min(ceiling,(clearance+v.z*depth)/v.y);
   }
  });
 }
 return {dock,building,k,depth,ceiling:road?Math.max(.12,ceiling):Infinity};
}

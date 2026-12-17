// Build a complete waterfront from the exact grid recorded with this game.
// No map generator is run by the renderer, including when an old room rejoins.
import * as T from './three.js';
import {Model,bakeCity,cityFinish,grain,linerModel} from './city.js';
import {channel,glows} from './river.js';
import {planDistrict,landmarks,streets} from './quays.js';

const {sin,cos,abs,PI,floor,max,min}=Math;
const pitch=3.46,edge=pitch/2,level=.478;
const white=0xfff6df,nightBlue=0x162f4b,leaf=0x66ac47,ink=0x284255;
const red=0xc9362a,gold=0xffba42,concrete=0xded0b2,wood=0x9c4625;
const hash=(i,j)=>i+96*j;


function survey(tiles,reservations){
 const reserved=new Set(reservations.map(([i,j])=>hash(i,j)));
 const w=max(...tiles.map(t=>t.xy[0])),d=max(...tiles.map(t=>t.xy[1]));
 const X=i=>(i-w*.5)*pitch,Z=j=>(j-d*.5)*pitch;
 const region=tiles.find(t=>t.region)?.region||({64:'cn',56:'us',32:'kr'})[tiles.length];
 const road=new Set(tiles.map(({xy:[i,j]})=>hash(i,j)));
 const px=floor(w*.5),land=new Set(),blocks=[];
 const river=region==='cn';
 // The two Chinese bridge decks cross three successive deeds each. The
 // generation invariant is a five-cell straight at both river crossings.

 const positions=tiles.map(({xy:[i,j]})=>{
  const distance=abs(i-px);
  const y=river&&distance<2?(distance===0?2.43:1.918):river&&distance===2?1.228:.956;
  return {x:X(i),y,z:Z(j),w:3.34,d:3.34,shape:'twin'};
 });
 // Even-odd intersections put courtyards on the inside of the polygon.
 // Use a fractional test point so a horizontal run is never counted twice.
 function inside(i,j){
  let result=false;
  for(let k=0;k<tiles.length;k++){
   const [a,b]=tiles[k].xy,[,v]=tiles[(k+1)%tiles.length].xy;
   if(a>i&&((b>j+.23)!==(v>j+.23)))result=!result;
  }
  return result;
 }
 for(let i=0;i<=w;i++)for(let j=0;j<=d;j++){
  const key=hash(i,j),route=road.has(key);
  if((river&&abs(i-px)<=1)||(!route&&!inside(i,j)))continue;
  land.add(key);
  if(!route&&!reserved.has(key)){
   let clearance=0;
   while(clearance<j&&!road.has(hash(i,j-clearance-1)))clearance++;
   blocks.push({x:X(i),z:Z(j),i,j,clearance});
  }
 }
 const m={w,d,X,Z,px,region,road,land,blocks,positions,reserved,pitch,
  halfX:(w+3)*edge+.7,halfZ:(d+3)*edge+1.4};
 planDistrict(m);
 return m;
}

function shrub(b,x,y,z,h,sakura=false){
 b.box(x,y+h*.4,z,.117*h,.79*h,.117*h,0x5b3020);
 const tones=sakura?[0xf989a4,0xffa7b9,0xffcfdd]:[0x337849,0x4c9e42,0xa5c84a];
 for(let i=0;i<3;i++){
  const a=i*2.27+x;
  b.oval(x+.184*h*sin(a),y+h*(.669+i*.137),z+.146*h*cos(a),h*.389,h*.346,h*.35,tones[i],0,.123);
 }
}
function promenade(b,m){
 const {X,Z,land,road,region,channelAt}=m;
 const dirs=[[1,0],[0,1],[-1,0],[0,-1]],kr=region==='kr',us=region==='us';
 const stone=us?0xb3afb2:kr?0xecd4b3:0xe0c290;
 for(const key of land){
  const i=key%96,j=(key-i)/96,x=X(i),z=Z(j);
  const corner=[[x+edge,z-edge],[x+edge,z+edge],[x-edge,z+edge],[x-edge,z-edge]];
  const top=corner.map(([u,v])=>[u,level,v]);
  b.layer=2;b.face(stone,top[3],top[2],top[1],top[0]);b.layer=0;
  if(m.reserved.has(key)){
   // Inlaid paving sits below a future foundation. No tree, lamp or
   // ornamental rail protrudes through a building when the deed is bought.
   b.lathe(x,.488,z,[[0,1.056],[.085,1.056,0xbf8767],[.117,.953,white],[.118,0,0x619840]],20);
   for(let n=0;n<8;n++){
    const a=n*PI*.25;
    const px=x+.673*cos(a),pz=z+.676*sin(a);
    b.oval(px,.631,pz,.232,.112,.221,n%2?0x37823b:0x9bb837);
    b.oval(px,.729,pz,.121,.07,.117,(n%2||kr)?0xff8884:0xffde51);
   }
   b.oval(x,.688,z,.368,.126,.353,0x338848);
  }
  for(let k=0;k<4;k++){
   const [u,v]=dirs[k],next=hash(i+u,j+v);
   if(land.has(next))continue;
   const deck=road.has(key)&&!channelAt(i+u,j+v);
   const [A,B]=[corner[k],corner[(k+1)%4]];
   const offset=deck?1.167:0;
   const ax=A[0]+u*offset,az=A[1]+v*offset,bx=B[0]+u*offset,bz=B[1]+v*offset;
   if(deck){
    b.layer=2;b.face(stone,top[k],top[(k+1)%4],[bx,level,bz],[ax,level,az]);b.layer=0;
    for(const [a,c] of [A,B]){
     b.face(0xad855f,[a,level,c],[a,-.04,c],[a+offset*u,-.04,c+offset*v],[a+offset*u,level,c+offset*v]);
    }
   }
   b.layer=4;b.face(0xae896c,[ax,level,az],[bx,level,bz],[bx,-.033,bz],[ax,-.033,az]);b.layer=0;
   b.rod([ax,level,az],[bx,level,bz],.094,white);
   b.rod([ax,.116,az],[bx,.116,bz],.074,0x966950);
   if(road.has(next))continue;
   b.rod([ax,.726,az],[bx,.726,bz],.04,us?nightBlue:wood);
   for(let n=0;n<3;n++){
    const a=ax+(bx-ax)*n/3,c=az+(bz-az)*n/3;
    b.box(a,.621,c,.048,.327,.048,ink);
    b.oval(a,.767,c,.054,.061,.054,gold,1.081);
   }
   if(!deck)continue;
   const p=x+u*2.356,q=z+v*2.356,season=abs(key*71+k*13)%5;
   if(m.reserved.has(next)){
    b.box(p,.528,q,abs(v)*1.732+.45,.11,abs(u)*1.732+.45,white);
    b.box(p,.602,q,abs(v)*1.703+.32,.087,abs(u)*1.703+.32,leaf);
    for(let n=-2;n<=2;n++)b.oval(p+n*.353*v,.66,q+n*.353*u,.153,.092,.156,n%2?0xf58463:0x529048);
    continue;
   }
   // Low plantings along the front kerb never cover the route captions.
   if(season===0){
    b.box(p,.983,q,.058,.973,.058,ink);b.box(p,1.461,q,.191,.245,.183,white,1.32);
    b.box(p,1.608,q,.222,.058,.217,ink);
   }else if(season===1){
    for(const side of [-1,1])b.box(p+side*.106*u,.788,q+side*.106*v,abs(v)*.811+.15,.073,abs(u)*.811+.15,wood);
    for(const side of [-1,1])b.box(p+side*.317*v,.639,q+side*.317*u,.166,.311,.169,ink);
   }else{
    b.box(p,.58,q,.679,.208,.679,white);b.box(p,.703,q,.58,.071,.58,leaf);
    shrub(b,p,.722,q,v===1?.613:.835,kr||(!us&&x<0&&season===2));
   }
  }
 }
}
function spanBridge(b,x,z,north){
 const color=north?0x147598:red;
 const arch=u=>2.43-1.18*(u/5.237)**2;
 for(let j=-1;j<=1;j++){
  const y=j?1.918:2.43;
  b.box(x+j*pitch,y-.611,z,pitch,.479,3.73,ink);
  b.box(x+j*pitch,y-.45,z,pitch,.081,3.793,gold);
 }
 for(const s of [-1,1]){
  const Z=z+s*1.841;
  for(const j of [-1,1]){
   b.box(x+3.957*j,.593,Z,.777,1.285,.459,concrete);
   b.box(x+3.957*j,.238,Z,1.136,.397,.692,nightBlue);
  }
  for(let j=-12;j<12;j++){
   const u=j*.432,v=u+.432;
   b.rod([x+u,arch(u)-.509,Z],[x+v,arch(v)-.509,Z],.147,color);
   b.rod([x+u,arch(u)-.057,Z],[x+v,arch(v)-.057,Z],.071,gold);
   b.rod([x+u,arch(u)-.486,Z],[x+v,arch(v)-.067,Z],.057,color);
   if(!(j%2)){
    b.box(x+u,arch(u)-.143,Z,.081,.643,.097,color);
    b.oval(x+u,arch(u)+.17,Z,.084,.084,.084,gold,1.256);
   }
  }
 }
 const rear=z-1.91;
 if(north){
  const H=j=>1.61+2.84*sin(PI*j/24);
  for(let j=0;j<24;j++){
   const q=x-5.184+j*.432;
   b.rod([q,H(j),rear],[q+.432,H(j+1),rear],.178,color);
   b.rod([q,H(j)+.12,rear],[q+.432,H(j+1)+.12,rear],.066,white,.52);
   b.box(q,(H(j)+arch(q-x))*.5-.09,rear,.043,H(j)-arch(q-x)+.218,.043,white);
   b.oval(q,H(j)+.17,rear,.066,.079,.066,white,1.251);
  }
 }else for(const s of [-1,1]){
  const U=x+s*3.19;
  for(const j of [-1,1]){
   b.rod([U+j*.371,.18,rear],[U+j*.091,4.909,rear],.243,color);
   for(let k=1;k<=5;k++){
    const X=U+j*k*(s===j?.377:.579);
    b.rod([U+j*.119,4.721-.102*(5-k),rear],[X,arch(X-x)-.156,rear],.043,white,.213);
   }
  }
  b.box(U,3.231,rear,.63,.143,.261,color);
  b.box(U,4.926,rear,.616,.168,.433,gold,1.28);
 }
}

export function createDistrict(scene,tiles,{reserved=[]}={}){
 const root=new T.Group();scene.add(root);
 const m=survey(tiles,reserved),ticks=[],b=new Model();
 const time={value:0},dusk={value:0},festival={value:0},heights={value:null},pattern={value:grain()},ship={value:new T.Vector4()};
 const mat=cityFinish(time,dusk,festival,pattern,heights,80);
 const center=m.X(m.px),river=m.region==='cn';
 const bridges=river?m.positions.filter(q=>q.x===center).sort((a,c)=>a.z-c.z):[];
 promenade(b,m);
 for(const [i,q] of bridges.entries())spanBridge(b,center,q.z,i===0);
 landmarks(b,m,root,mat,ticks);
 streets(b,m,root,mat,ticks,shrub);
 heights.value=bakeCity(b,80,768);root.add(b.bake(mat));
 const harbor=river?null:m.sites[0];
 channel(root,time,dusk,heights,pattern,ship,m.region,center,harbor);
 const lights=glows(root,b,dusk,time),ferry=linerModel(mat);
 root.add(ferry);ferry.scale.setScalar(harbor?.047*min(harbor.width,harbor.depth):1.19);
 // Turn before reaching the bridge abutments or the island docks. The same
 // position and heading drive the foam in the water shader.
 const U=harbor?harbor.width*.165:1.936;
 const V=harbor?harbor.depth*.057:(bridges[1].z-bridges[0].z)*.5-7.46;
 const midX=harbor?harbor.x:center;
 const midZ=harbor?harbor.z+harbor.depth*.334:(bridges[1].z+bridges[0].z)*.5;
 function tick(t,n,extra){
  time.value=t;dusk.value=n;festival.value=extra?.festival?1:0;
  lights();for(const animate of ticks)animate(t);
  const a=river?t*.087+1.282:t*.19+.277;
  const x=midX+U*sin(a),z=midZ+V*cos(a);
  ferry.position.set(x,.039+.015*sin(t*2.5),z);ferry.rotation.y=Math.atan2(-U*cos(a),V*sin(a));
  ship.value.set(x,z,-sin(ferry.rotation.y),-cos(ferry.rotation.y));
 }
 function dispose(){
  scene.remove(root);
  const materials=new Set();
  root.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material)materials.add(o.material);});
  for(const material of materials)material.dispose();
  heights.value.dispose();pattern.value.dispose();
 }
 return {tick,dispose,positions:m.positions,halfX:m.halfX,halfZ:m.halfZ};
}

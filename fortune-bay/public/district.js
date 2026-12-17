// Build a complete waterfront from the exact grid recorded with this game.
// No map generator is run by the renderer, including when an old room rejoins.
import * as T from './three.js';
import {Model,bakeCity,cityFinish,grain,bank,hotel,linerModel,cruiser} from './city.js';
import {pagoda,tower,channel,glows} from './river.js';
import {liberty,ballpark,spire,hanok,observationTower} from './ports.js';

const {sin,cos,abs,PI,floor,max,min}=Math;
const pitch=3.46,edge=pitch/2,level=.478;
const white=0xfff6df,nightBlue=0x162f4b,ocean=0x168ca7,leaf=0x66ac47,ink=0x284255;
const red=0xc9362a,gold=0xffba42,concrete=0xded0b2,wood=0x9c4625,teal=0x05695e;
const hash=(i,j)=>i+96*j;
const circle=(x,z,r)=>Array.from({length:24},(_,i)=>[x+r*cos(i*PI/12),z+r*sin(i*PI/12)]);

function survey(tiles){
 const w=max(...tiles.map(t=>t.xy[0])),d=max(...tiles.map(t=>t.xy[1]));
 const X=i=>(i-w*.5)*pitch,Z=j=>(j-d*.5)*pitch;
 const region=tiles.find(t=>t.region)?.region||({64:'cn',56:'us',32:'kr'})[tiles.length];
 const road=new Set(tiles.map(({xy:[i,j]})=>hash(i,j)));
 const px=floor(w*.5),pz=floor(d*.5),land=new Set(),blocks=[];
 const river=region==='cn';
 // The two Chinese bridge decks cross three successive deeds each. The
 // generation invariant is a five-cell straight at both river crossings.
 const channelAt=(i,j)=>river?abs(i-px)<=1:
    abs(i-px)<=1&&abs(j-pz)<=1&&!road.has(hash(i,j));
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
  if(channelAt(i,j)||(!route&&!inside(i,j)))continue;
  land.add(key);
  if(!route){
   let clearance=0;
   while(clearance<j&&!road.has(hash(i,j-clearance-1)))clearance++;
   blocks.push({x:X(i),z:Z(j),i,j,clearance});
  }
 }
 return {w,d,X,Z,px,pz,region,road,land,blocks,positions,channelAt,
  halfX:(w+1)*edge+2.117,halfZ:(d+1)*edge+2.117};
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
function park(b,x,z,k,kr){
 const pool=k%3===0;
 b.rounded(x,.553,z,2.66,.151,2.48,.225,white);
 if(pool){
  b.layer=6;b.rounded(x,.643,z,2.417,.08,2.223,.266,0x0b9fbb);b.layer=0;
  b.lathe(x,.683,z,[[0,.312],[.367,.174,concrete],[.471,.41,white],[.55,0,0x52e2fa]],9);
  b.oval(x,1.331,z,.096,.156,.096,0x98ffff,.471);
 }else{
  b.box(x,.646,z,2.42,.062,2.29,0x8bb94a);
  for(let j=-1;j<=1;j++)shrub(b,x+j*.771,.682,z+.446*cos(k+j*3),.898+.184*cos(k*j),kr||k%5===0);
 }
}
function streetBlock(b,x,z,n,h,region){
 const us=region==='us',roof=us?0x52647c:n%2?0xd05236:0x117a87;
 const walls=[0xf0bb8f,0xd7d8c8,0xd78260,0xffedcf,0xf0a578];
 b.box(x,.507,z,2.904,.062,2.768,0xf5dbc0);
 b.box(x,.537+h*.5,z,2.137,h,1.84,walls[n%5]);
 for(let j=0;j<3;j++){
  const y=.529+h*(j+.5)/3;
  b.box(x,y,z+.928,1.759,.183*h,.032,0x214564,j===n%3?.593:.062);
  for(let s of [-1,1])b.box(x+.365*s,y,z+.966,.092,h*.259,.092,white);
 }
 b.box(x,h+.561,z,2.259,.134,1.968,white);
 b.box(x,h+.648,z,2.098,.092,1.847,roof);
 if(us&&n%3===1){
  for(let j=-1;j<=1;j++)b.box(x+.435*j,h+.764,z,.293,.194,.528,0xb9bec1);
 }else if(us&&n%2===0){
  b.lathe(x,h+.69,z,[[0,.382],[.26,.382,red],[.492,.382,white],[.671,.382,red],[.967,0,ink]],10);
 }else if(n%3===2||us){
  const y=h+.752,f=us?0x954b36:0xd83d24;
  for(const s of [-1,1]){
   const a=[x-1.136,y,z+s],d=[x+1.136,y,z+s];
   const u=[x-.713,y+.496,z],v=[x+.713,y+.496,z];
   b.layer=1;b.face(f,a,d,v,u);b.layer=0;
   b.rod(a,u,.056,gold);b.rod(d,v,.056,gold);
   b.face(f,[x+s*1.136,y,z-1],[x+s*1.136,y,z+1],[x+s*.713,y+.496,z]);
  }
  b.box(x,y+.508,z,1.468,.071,.088,gold);
 }else{
  b.layer=6;b.box(x-.159,h+.702,z,1.179,.046,1.328,0x25c9da);b.layer=0;
  b.box(x+.617,h+.819,z-.403,.489,.266,.519,white);
 }
}
// Convert a long, unobstructed row into an avenue. Each vehicle stays
// between the two termini regardless of the outline or its orientation.
function avenue(b,scene,mat,blocks,used,ticks,region){
 const us=region==='us',kr=region==='kr';
 const cells=new Map(blocks.filter(q=>!used.has(q)).map(q=>[hash(q.i,q.j),q]));
 let run=[];
 for(const [key] of cells){
  if(cells.has(key-1))continue;
  const row=[];
  for(let i=key;cells.has(i);i++)row.push(cells.get(i));
  if(row.length>run.length)run=row;
 }
 if(run.length<3)return;
 const z=run[0].z,x=(run[0].x+run.at(-1).x)/2,length=run.length*pitch-.84;
 b.box(x,.509,z,length,.063,1.956,us?0x3b495a:0xb07759);
 if(!us)for(const side of [-1,1])b.box(x,.593,z+side*.296,length,.07,.062,ink);
 for(const q of run){
  used.add(q);
  for(const s of [-1,1]){
   b.box(q.x,.546,z+s*.962,3.45,.068,.121,white);
   shrub(b,q.x+.757*s,.49,z+s*1.322,.827,kr||(!us&&q.i%2));
   if(us)b.box(q.x+s*.814,.565,z,.563,.019,.046,gold);
   else for(let j=-3;j<=3;j++)b.box(q.x+1.611*s+j*.224,.549,z,.103,.028,.908,wood);
  }
 }
 for(const s of [-1,1]){
  const X=x+s*(length/2-.687);
  if(us)for(let j=-3;j<=3;j++)b.box(X,.552,z+j*.236,.559,.022,.115,white);
  else{
   for(const j of [-1,1])b.box(X,.998,z+.63*j,.084,1.031,.098,red);
   b.box(X,1.586,z,1.449,.179,1.532,teal);
   b.box(X,1.706,z,1.531,.095,1.623,nightBlue);
  }
 }
 for(const s of us?[-1,1]:[1]){
  const v=new Model();
  for(const j of us?[0]:[-1,0,1]){
   const X=j*1.223,tint=us?(s>0?0xffac0a:red):kr?(j?0xf5709c:0xffc038):0xd43422;
   v.rounded(X,.234,0,1.186,.307,.597,.078,tint);
   v.rounded(X,.489,0,us?.711:1.084,.257,.531,.099,nightBlue,.116);
   v.rounded(X,.651,0,us?.733:1.172,.08,.59,.066,us?tint:white);
   if(us)v.box(X,.763,0,.283,.118,.163,white,.657);
   for(let a of [-1,1]){
    v.box(X+.568*a,.248,.179,.058,.123,.116,white,1.01);
    v.oval(X+.344*a,.106,.242,.12,.117,.071,ink);
    v.box(X+.209*a,.531,.264,.046,.265,.05,white);
   }
  }
  const car=v.bake(mat);scene.add(car);
  ticks.push(t=>car.position.set(x+(length*.5-(us?1.368:2.063))*sin(.329*t+s*1.42),.595,z+(us?s*.477:0)));
 }
}
function boroughs(b,m,scene,mat,ticks){
 const {region,blocks,px,pz,X,Z}=m,us=region==='us',kr=region==='kr';
 const centerX=X(px),centerZ=Z(pz);
 const used=new Set();
 function nearest(x,z,north=0){
  let cell,dist=Infinity;
  for(const q of blocks){
   if(used.has(q)||q.clearance<north)continue;
   const d=(q.x-x)**2+(q.z-z)**2;
   if(d<dist){dist=d;cell=q;}
  }
  if(cell)used.add(cell);
  return cell;
 }
 if(region==='cn'){
  const bridges=m.positions.filter(q=>q.x===centerX).sort((a,c)=>a.z-c.z);
  for(const q of bridges)spanBridge(b,centerX,q.z,q===bridges[0]);
  for(const side of [-1,1])for(let j=-1;j<=1;j++){
   const q=nearest(centerX+3.173*side*pitch,centerZ+j*8.86,2);
   if(!q)continue;
   if(side===1)tower(b,q.x,q.z,j===0?10:7,2.371,j===0?teal:gold);
   else b.place(q.x,level,q.z,.087,.823,()=>pagoda(b,0,0,0,j===0?5:3,0));
  }
 }else{
  // A clear three-by-three inlet is guaranteed even on the compact route.
  const island=kr?2.168:2.356;
  bank(b,circle(centerX,centerZ,island),.449,0x99c668);
  if(kr){
   b.oval(centerX,.417,centerZ,1.867,.779,1.946,0x79b94b,0,.101,true);
   b.place(centerX,1.063,centerZ,0,.779,()=>b.place(-7.647,-1.36,-7.39,0,1,()=>observationTower(b)));
  }else b.place(centerX,.478,centerZ,0,1.057,()=>b.place(-7.58,-.476,-7.173,0,1,()=>liberty(b)));
  for(let i=0;i<16;i++)shrub(b,centerX+(island-.285)*cos(i*.393),.484,centerZ+(island-.285)*sin(i*.393),kr?.881:.687,kr);
  ticks.push(cruiser(scene,mat,.96,kr?0xe85c8f:gold,true,
   [[-3.465,-2.975],[.08,-4.128],[3.157,-3.536],[4.031,1.5],[1.821,3.799],[-2.442,3.973],[-4.015,1.757]].map(([x,z])=>[centerX+x,centerZ+z]),.037,.29));
  if(us){
   const stadium=nearest(-m.halfX*.665,centerZ,1);
   if(stadium)b.place(stadium.x,.49,stadium.z,0,.509,()=>b.place(6.631,-.51,-2.063,0,1,()=>ballpark(b)));
   for(let j=-3;j<=3;j++){
    const q=nearest(j*pitch,-m.halfZ*.562,2);if(!q)break;
    spire(b,q.x,q.z-.903,2.248,8+(j+3)%4,[0xb86f49,0x59839b,0x1c7496][(j+3)%3],!(j%2));
   }
  }else{
   for(let j=-1;j<=1;j++){
    const q=nearest(j*4,-m.halfZ*.592,1);
    if(q){hanok(b,q.x,.493,q.z,2.119,0,teal);hanok(b,q.x,1.63,q.z,1.493,0,nightBlue);}
   }
  }
 }
 avenue(b,scene,mat,blocks,used,ticks,region);
 if(us||region==='cn')avenue(b,scene,mat,blocks,used,ticks,region);
 // Streets follow the same grid as the lots. Reserve a lower skyline in the
 // first interior row to avoid hiding the text beyond at a shallow tilt.
 let detailed=0;
 for(const q of blocks){
  if(used.has(q))continue;
  const {x,z,i,j,clearance}=q,k=floor(abs(sin(i*165.21+j*91.33))*6877);
  const upper=clearance>0,front=m.road.has(hash(i,j+1));
  if(k%4===0||(!upper&&k%3===0))park(b,x,z,k,kr);
  else if(kr||(region==='cn'&&x<centerX&&k%4===1)){
   hanok(b,x,level,z,upper?2.045:1.79,.103*sin(i*j),kr?0x345a70:0x256961);
   shrub(b,x-1.047,level,z+.969,.798,true);
  }else if(detailed<14&&upper&&(front||k%5===0)){
   hotel(b,x,.484,z,2.318,1.769+.674*(k%3),2.11,.083*sin(k),white,k%2?0:0xc74729,true);detailed++;
  }else if(upper&&region==='cn'&&k%6===1){
   if(x>centerX)tower(b,x,z,4,1.929,k%2?gold:white);
   else b.place(x,.512,z,.12,.728,()=>pagoda(b,0,0,0,2));
  }else {
   const s=.855+.107*(k%5)*.444;
   b.place(x,level*(1-s),z,.052*sin(k),s,()=>streetBlock(b,0,0,k,upper?1.231+.257*(k%7):.94,region));
  }
 }
}

export function createDistrict(scene,tiles){
 const root=new T.Group();scene.add(root);
 const m=survey(tiles),ticks=[],b=new Model();
 const time={value:0},dusk={value:0},festival={value:0},heights={value:null},pattern={value:grain()},ship={value:new T.Vector4()};
 const mat=cityFinish(time,dusk,festival,pattern,heights,80);
 promenade(b,m);boroughs(b,m,root,mat,ticks);
 heights.value=bakeCity(b,80,768);root.add(b.bake(mat));
 const center=m.X(m.px);
 channel(root,time,dusk,heights,pattern,ship,m.region,center);
 const lights=glows(root,b,dusk,time),ferry=linerModel(mat);
 root.add(ferry);ferry.scale.setScalar(.946);
 function tick(t,n,extra){
  time.value=t;dusk.value=n;festival.value=extra?.festival?1:0;
  lights();for(const animate of ticks)animate(t);
  const a=t*.087;
  const U=m.region==='cn'?1.671:m.halfX*1.096;
  const V=m.region==='cn'?m.halfZ*1.297:1.062;
  const x=U*sin(a)+(m.region==='cn'?center:0),z=V*cos(a)+(m.region==='cn'?0:m.halfZ+1.887);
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

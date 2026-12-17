// Temporary card effects never enter the board picking hierarchy. Only a
// deployed barricade is a tappable part of its tile.
import * as T from './three.js';
import {Model} from './city.js';
import {dice} from './models.js';
import {colors} from './table.js';
import {foreground} from './orbit.js';

const {sin,cos,min,max,hypot,PI}=Math,tau=2*PI;
const clamp=u=>max(0,min(1,u));
const smooth=u=>u*u*(3-2*u);
const navy=0x152a42,cream=0xfff7dc,orange=0xff5216,gold=0xffb31f,
      mint=0x33ffda,violet=0xca85ff,ice=0xb1faff;
const enamel=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.49,metalness:.13});
function solid(b){
 const mesh=b.bake(enamel);
 mesh.castShadow=mesh.receiveShadow=false;
 return mesh;
}

// The sloping reflector is legible even with the camera nearly overhead.
// A complete A-frame, rubber feet, coloured lower beam and two lamps share
// one indexed mesh per owner.
function barricade(owner){
 const b=new Model(),stripe=colors[owner];
 for(const x of [-.67,.67]){
  for(const z of [-.25,.25]){
   b.box(x,.046,z,.34,.092,.205,navy);
   b.rod([x,.09,z],[x,.635,0],.128,orange);
  }
  b.box(x,.703,-.121,.251,.081,.252,navy);
  b.lathe(x,.733,-.121,[[0,.106],[.108,.096,orange],[.169,.054,gold],[.177,0,cream]],9);
 }
 b.box(0,.237,.193,1.637,.134,.111,stripe);
 b.box(0,.222,.256,1.53,.034,.025,cream);
 const panel=(x,y,z)=>[x,.502+.628*y+.778*z,.084-.778*y+.628*z];
 const tape=(color,x,w,h,z,slant=0)=>b.face(color,panel(x-w-slant,-h,z),panel(x+w-slant,-h,z),
   panel(x+w+slant,h,z),panel(x-w+slant,h,z));
 tape(navy,0,1.023,.25,0);
 tape(cream,0,.996,.217,.016);
 for(let i=-2;i<=2;i++)tape(0xee2c0d,i*.39,.109,.216,.034,.096);
 for(const x of [-1,1])b.rod(panel(x,-.232,0),panel(x,.232,0),.05,navy);
 // Match the seat colour and number on deeds, including in a solo game.
 tape(navy,0,.247,.296,.048);
 tape(0xffcf65,0,.228,.277,.056);
 tape(stripe,0,.205,.256,.065);
 const segments=['bc','abged','abgcd','fgbc','afgcd','afgecd'][owner];
 const rects=[[0,.166,.112,.033],[.084,.083,.03,.091],[.084,-.083,.03,.091],
              [0,-.166,.112,.033],[-.084,-.083,.03,.091],[-.084,.083,.03,.091],[0,0,.112,.033]];
 for(const c of segments){
  let [x,y,w,h]=rects[c.charCodeAt(0)-97];
  if(!owner)x=0;
  b.face(cream,panel(x-w,y-h,.078),panel(x+w,y-h,.078),panel(x+w,y+h,.078),panel(x-w,y+h,.078));
 }
 return solid(b);
}

function doubloon(){
 const b=new Model();
 b.lathe(0,0,0,[[-.088,0],[-.088,.36,cream],[-.052,.416,gold],
                [.043,.416,0xc7660c],[.091,.357,cream],[.091,0,gold]],18);
 for(const sign of [-1,1]){
  const point=i=>{const a=i*PI/5,r=i%2?.133:.292;return [r*sin(a),sign*.104,r*cos(a)];};
  for(let j=0;j<10;j++)b.face(0xad480d,[0,sign*.126,0],point(j),point(j+1));
 }
 return solid(b);
}

function guard(){
 const b=new Model();
 const rim=[[0,1],[.886,.712],[.815,-.19],[.61,-.62],[0,-1.1],[-.61,-.62],[-.815,-.19],[-.886,.712]];
 for(let j=0;j<8;j++){
  const p=(i,r,z)=>[rim[i%8][0]*r,rim[i%8][1]*r,z];
  const band=(r,h,R,H,f)=>b.face(f,p(j,r,h),p(j+1,r,h),p(j+1,R,H),p(j,R,H));
  band(1,-.134,1,0,navy);
  band(1,0,.88,.097,j<2||j>5?cream:gold);
  band(.88,.097,.79,.021,0x064982);
  b.face(j<4?0x0777c8:0x03c0cb,p(j,.79,.021),p(j+1,.79,.021),[0,0,.189]);
 }
 b.rod([-.467,.001,.207],[-.12,-.342,.221],.176,cream);
 b.rod([-.156,-.353,.221],[.428,.391,.207],.176,cream);
 return solid(b);
}

// Reuse instance buffers across plays and game restores, including colour.
function batch(parent,geometry,limit){
 const mesh=new T.InstancedMesh(geometry,new T.MeshBasicMaterial({side:T.DoubleSide}),limit);
 mesh.frustumCulled=false;mesh.visible=false;
 mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
 parent.add(mesh);
 const obj=new T.Object3D(),tint=new T.Color();
 let n=0;
 function add(x,y,z,size,color,quat,rotation=0,aspect=1){
  if(size<=.003)return;
  obj.position.set(x,y,z);obj.scale.set(size,size*aspect,size);
  if(quat)obj.quaternion.copy(quat);
  else obj.rotation.set(-PI/2,0,0);
  if(rotation)obj.rotateZ(rotation);
  obj.updateMatrix();
  mesh.setMatrixAt(n,obj.matrix);mesh.setColorAt(n++,tint.setHex(color));
 }
 function flush(){
  mesh.visible=n>0;
  if(n){mesh.count=n;mesh.instanceMatrix.needsUpdate=mesh.instanceColor.needsUpdate=true;}
  n=0;
 }
 return {add,flush};
}

export function createTactics(scene){
 const root=new T.Group(),fx=new T.Group();
 scene.add(root,fx);
 const star=new T.Shape();
 for(let i=0;i<8;i++){
  const a=i*PI/4,r=i%2?.31:1;
  if(!i)star.moveTo(0,1);
  else star.lineTo(sin(a)*r,cos(a)*r);
 }
 star.closePath();
 const sparks=batch(fx,new T.ShapeGeometry(star),64);
 const rings=batch(fx,new T.RingGeometry(.919,1,40),12);
 foreground(fx,6);
 const pieces=[],signs=[],tmp=new T.Vector3();
 let shield,tray,showDice,previous,seenItem,seenRoll,cue,impact,angle;
 function clear(){
  for(const m of pieces)m.visible=false;
  if(shield)shield.visible=false;
  if(tray)tray.visible=false;
 }
 function set(s,action,pads,speed=1){
  const move=s.move,a=s.interaction,start=performance.now();
  const item=action?.a==='item'&&a&&a.k>=6&&a.k<=9&&action.k===a.k&&a.id!==seenItem;
  const hit=action?.a==='roll'&&move?.barrier&&move.id!==seenRoll;
  if(!item&&!hit&&action&&previous===pads&&
    ((cue&&a?.id===cue.id&&action.a==='item'&&action.k===cue.k)||
     (impact&&move?.id===impact.id&&action.a==='roll')))return;
  previous=pads;
  seenItem=a?.id;seenRoll=move?.id;
  clear();root.clear();
  cue=item&&pads[a.from]&&pads[a.to]?{...a,start,speed,from:pads[a.from],to:pads[a.to]}:null;
  impact=hit?{id:move.id,start:start+(960+116*move.steps)/speed,speed}:null;
  function deploy({id,owner},breaking){
   const pad=pads[id];
   if(!pad)return;
   const m=signs[owner]??=barricade(owner);
   m.userData={id,pad,breaking,occupied:s.players.some(p=>!p.out&&p.pos===id)};
   root.add(m);
  }
  for(const b of s.blocks||[])deploy(b,false);
  if(impact)deploy(move.barrier,true);
 }

 function burst(p,u,color,q){
  if(u<=0||u>=1)return;
  const h=sin(u*PI),r=1-(1-u)**3;
  rings.add(p.x,p.y+.075,p.z,r*2.31*(1-u**7),color);
  for(let i=0;i<15;i++){
   const a=i*2.4,k=r*(1.18+i%4*.411);
   sparks.add(p.x+k*cos(a),p.y+.19+h*(1.05+i%6*.453),p.z+k*sin(a),
              h*(.091+i%3*.077),i%3?color:cream,q,a+u*3);
  }
 }

 function signsFrame(ms,q){
  const a=Math.round(angle/(PI/2))*PI/2,dx=sin(a),dz=cos(a);
  for(let j=root.children.length-1;j>=0;j--){
   const m=root.children[j],{pad:p,breaking,id,occupied}=m.userData;
   const place=cue?.k===6&&id===cue.target?clamp((ms-cue.start)*cue.speed/650):1;
   const hit=breaking?clamp((ms-impact.start)*impact.speed/360):0;
   if(hit>=1){root.remove(m);impact=null;continue;}
   const fly=clamp(1-1.97*place);
   const h=fly*fly*5+sin(PI*clamp((place-.51)*3.6))*.35+sin(hit*PI)*1.79;
   const unit=min(1,min(p.w,p.d)/3.31),k=unit*(occupied?.62:p.owner>=0?.794:1)*(1-hit**2);
   const x=(occupied?-.941:p.owner>=0?-.51:0)*unit,z=-.653*unit;
   m.position.set(p.x+x*dz+z*dx,p.y+.062+h,p.z+z*dz-x*dx);
   m.rotation.set(hit*PI,a,hit*tau+.17*fly,'YXZ');m.scale.setScalar(k);
   for(const sign of [-1,1]){
    const pulse=max(0,.53+sign*.47*sin(ms*.011+id));
    tmp.set(sign*.67,.932,-.121).multiplyScalar(k).applyQuaternion(m.quaternion).add(m.position);
    sparks.add(tmp.x,tmp.y,tmp.z,k*(.083+.145*pulse),pulse>.55?cream:gold,q);
   }
   if(hit>0)burst(p,hit,orange,q);
  }
 }

 function portal(p,u,color,q){
  const h=sin(PI*u),radius=h*1.51;
  rings.add(p.x,p.y+.148,p.z,radius,color);
  rings.add(p.x,p.y+.084,p.z,radius*.79,cream);
  for(let i=0;i<10;i++){
   const a=i*2.4+tau*u;
   sparks.add(p.x+radius*cos(a),p.y+.21+h*(i%5)*.47,p.z+radius*sin(a),
              h*(.116+.081*(i%3)),i%4?color:cream,q,a);
  }
 }
 function swap(from,to,u,q){
  portal(from,u,mint,q);portal(to,u,violet,q);
  const x=to.x-from.x,z=to.z-from.z,d=max(.1,hypot(x,z)),jump=max(3.6,min(9.5,d*.29));
  for(const sign of [-1,1]){
   for(let i=0;i<11;i++){
    const v=clamp(u-.016*i),t=sign>0?smooth(v):1-smooth(v),arc=sin(v*PI),side=1.38*arc*sign/d;
    sparks.add(from.x+t*x-z*side,from.y+t*(to.y-from.y)+arc*jump+.374,from.z+t*z+x*side,
               (1-u**9)*arc*(.303-.02*i),i%4?sign>0?mint:violet:cream,q,i*.6+u*6);
   }
  }
 }
 function steal(thief,victim,u,blocked,q){
  if(blocked){
   if(!shield){shield=guard();foreground(shield,8);fx.add(shield);}
   shield.visible=true;
   shield.position.set(1.291,2.31,3.79).applyQuaternion(q).add(victim);
   shield.quaternion.copy(q);shield.rotateY(.293*sin(tau*u));
   shield.scale.setScalar(min(1.36,u*7,(1-u)*8));
   burst(victim,clamp((u-.17)*1.21),ice,q);
   return;
  }
  const x=thief.x-victim.x,z=thief.z-victim.z,r=max(.1,hypot(x,z)),height=min(9.1,3.7+r*.26);
  for(let j=0;j<7;j++){
   if(!pieces[j]){
    const m=pieces[j]=j?pieces[0].clone():doubloon();
    if(!j)foreground(m,8);
    fx.add(m);
   }
   const m=pieces[j],f=clamp((u-j*.043)*1.47);
   m.visible=f>0&&f<1;
   if(!m.visible)continue;
   const t=smooth(f),arc=sin(PI*f),k=(j%3-1)*.55*arc;
   const X=victim.x+x*t-z/r*k,Z=victim.z+z*t+x/r*k;
   const Y=victim.y+(thief.y-victim.y)*t+.79+arc*(height+.46*(j%2));
   m.position.set(X,Y,Z);
   m.quaternion.copy(q);m.rotateX(PI/2+f*tau);m.rotateY(j+f);
   m.scale.setScalar(min(1.12,arc*3));
   sparks.add(X+.38,Y+.376,Z,.221*arc,cream,q,j+u*PI);
   sparks.add(X-.45,Y-.29,Z,.157*arc,gold,q,j-u*PI);
  }
  burst(thief,clamp((u-.61)*2.57),gold,q);
 }

 function lock(from,to,total,u,q){
  if(!tray){
   tray=new T.Group();
   const pair=new T.Group();tray.add(pair);fx.add(tray);
   showDice=dice(pair);pair.position.set(0,-2.075,-4.35);foreground(pair,10);
  }
  const h=min(1,u*6,(1-u)*6);
  tray.visible=true;
  // Place the selected faces a fixed distance above the pawn on screen,
  // including the near-vertical camera, without changing the actual roll.
  tray.position.set(0,3.204,4.2).applyQuaternion(q).add(from);
  tray.quaternion.copy(q);tray.rotateX(PI/2);
  tray.scale.setScalar(.61*h);
  showDice([Math.floor(total/2),Math.ceil(total/2)],.96);
  portal(to,u,mint,q);
  const r=h*2.293,aspect=.562;
  rings.add(tray.position.x,tray.position.y,tray.position.z,r,mint,q,0,aspect);
  for(let j=0;j<12;j++){
   const a=tau*(j/12+u*.25);
   tmp.set(cos(a)*r,sin(a)*r*aspect,0).applyQuaternion(q).add(tray.position);
   sparks.add(tmp.x,tmp.y,tmp.z,h*(j%3?.091:.213),j%3?ice:gold,q,a);
  }
 }

 function frame(ms,camera){
  const q=camera.quaternion;
  if(root.children.length){
   tmp.set(0,0,1).applyQuaternion(q);
   angle=Math.atan2(tmp.x,tmp.z);
   signsFrame(ms,q);
  }
  if(cue){
   const {from,to,k,start,speed,blocked,target}=cue;
   const u=clamp((ms-start)*speed/[650,850,950,800][k-6]);
   if(u>=1){clear();cue=null;}
   else if(k===6)burst(to,clamp((u-.49)*1.96),orange,q);
   else if(k===7)swap(from,to,u,q);
   else if(k===8)steal(from,to,u,blocked,q);
   else if(k===9)lock(from,to,target,u,q);
  }
  rings.flush();sparks.flush();
 }
 return {set,frame,root};
}

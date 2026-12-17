import * as T from './three.js';
import {tilesFor,rent,actor} from './rules.js';
import {group,box,orb,cyl,geo,gold,bevel,piece,dice,house} from './models.js';
import {createCity} from './city.js';
import {riverLayout,createRiver} from './river.js';
import {createPort} from './ports.js';
import {createDistrict} from './district.js';
const {PI,sin,cos,min,max}=Math;
const V=(...x)=>new T.Vector3(...x);
import {tileTexture,marquetry} from './gilt.js';

// Four 3×3 corner plazas surround the same 21×21 harbour on both routes.
// Adjacent spaces divide the remaining side length evenly and face the player.
function layout(count){
 if(count===64)return riverLayout();
 const length=count/4,spacing=21/(length-1);
 return Array.from({length:count},(_,id)=>{
  const i=id%length,side=Math.floor(id/length);
  const k=i?10.5-spacing*(i-.5):12;
  const [x,z]=[[k,12],[-12,k],[-k,-12],[12,-k]][side];
  const shape=!i||count===32?'square':side%2?'wide':'tall';
  return {x,z,y:.455,shape,w:shape==='tall'?spacing:3,d:shape==='wide'?spacing:3};
 });
}
function playerFor(s){return s.phase==='over'?s.ranking[0]:actor(s);}
function ocean(scene,region){
 const shader=new T.ShaderMaterial({
  uniforms:{t:{value:0},night:{value:0},accent:{value:new T.Color(region==='us'?0x9ad3ff:region==='kr'?0xb5fff8:0xffffff)}},
  vertexShader:'varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`uniform float t,night;uniform vec3 accent;varying vec2 p;
   void main(){
    float r=length(p*vec2(.87,1.));
    float x=p.x+sin(p.y*1.7+t*.3)*.27;float y=p.y+cos(x*1.2+t*.6)*.21;
    float wave=sin(y*12.+x*2.+t*2.)*.25+sin(y*5.-x*3.+t)*.28+sin(x*.8+y*2.-t*.3)*.2+sin(x*1.3+y*17.+t*1.1)*.27;
    vec3 col=mix(vec3(.008,.32,.42),vec3(.003,.058,.152),smoothstep(9.,25.,r+wave));
    col+=vec3(.003,.025,.035)*sin(2.*wave+y*.49);
    float ledge=max(abs(p.x),abs(p.y));
    float shade=smoothstep(13.7,15.8,ledge+wave*.31);
    col*=mix(.33,1.,shade);
    col+=smoothstep(.92,1.,sin(ledge*6.+wave*.9-t*1.3))*.047*(1.-smoothstep(14.,16.,ledge));
    col*=1.-night*.79;
    col+=smoothstep(.66,.95,wave)*vec3(.45,.72,.77)*(.7-.5*night)*shade;
    gl_FragColor=vec4(col*accent,1.);
    #include <colorspace_fragment>
   }`
 });
 const m=geo(scene,new T.PlaneGeometry(170,170),shader,0,-.93,0);m.rotation.x=-PI/2;m.castShadow=false;
 const fleet=[];
 for(const v of [-1,1]){
  for(let j=0;j<2;j++){
   const b=group(scene,v*(16.3+j*2.3),-.87,j?8:-7);
   orb(b,0xffffff,0,0,0,.46,.21,1.2);box(b,0x995339,0,.15,0,.56,.17,1.33);
   cyl(b,gold,0,1.05,0,.023,.045,2.2);const sail=cyl(b,j?0xffbf49:0xfffdf3,0,1.16,0,.02,.79,1.7,3);sail.scale.x=.34;
   sail.rotation.y=.54;
   fleet.push({b,k:j+v*1.8});
  }
 }
 return (t,n)=>{shader.uniforms.t.value=t;shader.uniforms.night.value=n;for(const {b,k} of fleet){b.position.z=sin(t*.086+k)*12;b.rotation.z=sin(t*1.8+k)*.09;b.rotation.y=k*.15;}};
}
function classicTown(scene,region){
 const tickCity=region==='classic'?createCity(scene):createPort(scene,region),tickSea=ocean(scene,region);
 marquetry(scene,region);
 const plinth=group(scene);
 for(const [w,y,h,c] of [[27.94,-.51,.89,0x103346],[27.97,-.34,.149,gold],[27.82,-.011,.46,0x173e52],[27.66,.149,.205,gold],[27.33,.19,.21,0x172b40]]){
  geo(plinth,bevel(w,h,w,.099,4),c,0,y,0);
 }
 // The city has its own water at sea level. Only the ornamental frame surrounds it.
 plinth.position.y=-.49;
 for(const v of [-1,1]){
  for(const axis of [0,1]){
   const bar=group(scene);bar.rotation.y=axis*PI/2;
   box(bar,0x143245,0,.06,v*12,27.38,.56,3.43);
   for(const d of [10.39,13.69])box(bar,gold,0,.284,v*d,d*2,.126,.136);
  }
 }
 return (t,n,extra)=>{tickCity(t,n,extra);tickSea(t,n);};
}
export function createBoard(canvas,{select,play,onView}){
 const renderer=new T.WebGLRenderer({canvas,alpha:false,antialias:true,powerPreference:'high-performance'});
 const small=matchMedia('(pointer:coarse)').matches;
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-18,18,16,-16,.1,230);
 const sun=new T.DirectionalLight(0xffefdf,2.1),hemi=new T.HemisphereLight(0xfffdfa,0xe1bd91,1.72);
 sun.position.set(-13,30,10);sun.castShadow=true;Object.assign(sun.shadow.camera,{left:-20,right:20,top:20,bottom:-20,near:1,far:80});
 sun.shadow.camera.updateProjectionMatrix();sun.shadow.mapSize.setScalar(small?1024:2048);sun.shadow.normalBias=.021;sun.shadow.bias=-.00023;
 scene.add(sun,hemi);

 let district=null;
 let pads=[],signature='',twin=false,port='',tickTown;
 const towns=new Map();
 function town(region,tiles){
  district?.dispose();
  district=tiles.every(t=>t.xy?.length===2)?createDistrict(scene,tiles):null;
  port=region;twin=!!district||region==='cn';
  if(district){
   for(const v of towns.values())v.root.visible=false;
   tickTown=district.tick;
  }else{
  if(!towns.has(region)){
   const root=group(scene);
   towns.set(region,{root,tick:twin?createRiver(root):classicTown(root,region)});
  }
  for(const [key,v] of towns)v.root.visible=key===region;
  tickTown=towns.get(region).tick;
  }
  const r=district?max(district.halfX,district.halfZ)*1.333:twin?41:20;
  sun.position.set(-13,30,10).multiplyScalar(twin?2:1);
  Object.assign(sun.shadow.camera,{left:-r,right:r,top:r,bottom:-r,far:4*r});
  sun.shadow.camera.updateProjectionMatrix();
 }
 function rebuild(tiles){
  // Mesh templates in models.js are shared. Release only board-specific
  // textures, top planes and materials when loading an older save.
  for(const p of pads){
   scene.remove(p.root);p.top.geometry.dispose();p.top.material.dispose();p.dispose();
  }
  const local=tiles.find(t=>t.region)?.region;
  town(tiles.length===64?'cn':local==='us'||local==='kr'?local:'classic',tiles);
  const positions=district?.positions??layout(tiles.length);
  pads=tiles.map((t,id)=>{
   const rect=positions[id],{x,z,w,d,shape}=rect;
   const root=group(scene,x,rect.y-.211,z),{tex,paint,dispose}=tileTexture(t,shape);
   root.userData.id=id;
   const inset=twin?.062:shape==='square'?.083:.048;
   if(twin)geo(root,bevel(w+.095,.511,d+.095,.139),0x10374a,0,-.244,0);
   geo(root,bevel(w-inset,.41,d-inset,shape==='square'?.107:.067,4),0xf6b552,0,0,0);
   const top=geo(root,new T.PlaneGeometry(w-inset-.018,d-inset-.018),new T.MeshBasicMaterial({map:tex}),0,.211,0);
   top.rotation.x=-PI/2;top.castShadow=false;top.userData.id=id;
   return {...rect,t,root,top,paint,dispose,stamp:'',building:null};
  });
 }
 // Coin cache on the marked robbery stop, separate from the temporary spray.
 const cache=group(scene);
 for(let k=0;k<3;k++)for(let j=0;j<k+2;j++){
  const x=(k-1)*.289,z=k===1?.242:0;
  cyl(cache,gold,x,.056+j*.102,z,.178,.18,.101,14);
  cyl(cache,0xffdf68,x,.1+j*.102,z,.163,.164,.014,14);
 }
 const star=group(cache,.237,.669,0),shimmer=new T.MeshBasicMaterial({color:0xfff9a3});
 for(const a of [0,PI/2])box(star,shimmer,0,0,0,.093,.461,.061).rotation.z=a;
 const escort=group(scene);
 const cross=new T.MeshBasicMaterial({color:0xfff8e9});
 const flasher=new T.MeshBasicMaterial({color:0xf02742});
 const med=group(escort);
 const badge=cyl(med,flasher,0,0,0,.416,.416,.102,32);
 badge.rotation.x=PI/2;
 box(med,cross,0,0,.072,.571,.154,.046);
 box(med,cross,0,0,.072,.154,.571,.046);
 const beaconRing=geo(escort,new T.TorusGeometry(1.007,.057,8,44),cross,0,.06,0);
 beaconRing.rotation.x=PI*.5;
 let hazard=-1;
 const rings=group(scene);
 const halo=new T.MeshBasicMaterial({color:0xffe47b});
 for(const v of [-1,1]){
  box(rings,halo,v*1.42,.03,0,.104,.07,2.93);box(rings,halo,0,.03,v*1.42,2.93,.07,.104);
 }

 const tokens=[],tray=group(scene),rollDice=dice(tray);
 function syncModels(players){
  for(let i=0;i<players.length;i++){
   const model=players[i].model??i;
   if(tokens[i]?.model===model)continue;
   if(tokens[i])scene.remove(tokens[i].base);
   tokens[i]={...piece(scene,model,i),model};
  }
 }
 // A luminous plinth marks the active merchant even when several pieces
 // share a lot. Keeping it low leaves hats and adjacent labels unobstructed.
 const pointer=group(scene);
 for(const [r,h,c] of [[.755,.078,0x913e14],[.762,.058,0xffdb57],[.705,.022,0xfff7c8]]){
  const ring=geo(pointer,new T.TorusGeometry(r,h,7,44),new T.MeshBasicMaterial({color:c}),0,r===.755?.086:.15,0);
  ring.rotation.x=-PI/2;ring.castShadow=false;
 }
 // The needle sits on the outgoing edge to mark the direction of travel.
 const beacon=group(scene);
 const needle=new T.ShapeGeometry(new T.Shape([
  new T.Vector2(0,.67),new T.Vector2(-.58,-.48),new T.Vector2(0,-.263),new T.Vector2(.58,-.48)
 ]));
 for(const [s,c] of [[1.17,0x432421],[1.035,0xfff8ca],[.857,0xff9b10],[.513,0xffe774]]){
  const m=geo(beacon,needle,new T.MeshBasicMaterial({color:c}),0,0,(1.3-s)*.091);
  m.scale.setScalar(s);m.castShadow=false;
 }
 const sparks=new T.InstancedMesh(new T.CylinderGeometry(.112,.112,.047,9),gold,32);scene.add(sparks);
 const tmp=new T.Object3D();sparks.frustumCulled=false;sparks.visible=false;
 let state,motion=null,pop=null,night=0,targetNight=0,last=0,speed=1,lastStep=0;

 const arrows=[];
 for(const [k,c] of [[1,0x123550],[.723,0xffdc72]]){
  const m=new T.InstancedMesh(needle,new T.MeshBasicMaterial({color:c}),64);
  m.frustumCulled=false;scene.add(m);arrows.push({m,k});
 }
 let laneDirection=null;
 function lane(dir){
  if(laneDirection===dir)return;
  laneDirection=dir;
  for(const {m,k} of arrows){
   m.count=pads.length;
   pads.forEach((p,i)=>{
    const q=step(i,dir);
    const offset=p.z===q.z?0:min(p.w,q.w)*.342;
    tmp.position.set((p.x+q.x)*.5+offset,max(p.y,q.y)+.082+(1-k)*.064,(p.z+q.z)*.5);
    tmp.rotation.set(-PI*.5,0,-Math.atan2(q.x-p.x,p.z-q.z));
    tmp.scale.setScalar(k*(twin?.43:pads.length===56?.248:.307));
    tmp.updateMatrix();m.setMatrixAt(i,tmp.matrix);
   });
   m.instanceMatrix.needsUpdate=true;
  }
 }
 const step=(id,n)=>pads[(id+n+pads.length)%pads.length];
 const size={w:1,h:1},contacts=new Map();
 let zoom=1,tilt=1.045,dx=0,dz=0,drag,mode='auto',seat=-1;
 function changeMode(next,lock=seat){
  const changed=mode!==next||seat!==lock;
  mode=next;seat=lock;
  if(changed)onView?.(mode,seat);
 }
 function halfHeight(){
  const ratio=size.h/size.w;
  if(district)return max(district.halfX*ratio,district.halfZ*sin(tilt)+1.48);
  return twin?max(34.9*ratio,21.7*sin(tilt)+1.64):max(14.49*ratio,14.86*sin(tilt)+.59);
 }
 function cameraView(){
  const half=halfHeight()/zoom,r=half*size.w/size.h;
  Object.assign(camera,{left:-r,right:r,top:half,bottom:-half});
  camera.position.set(dx,86*sin(tilt),86*cos(tilt)+dz);
  camera.lookAt(dx,0,dz);camera.updateProjectionMatrix();camera.updateMatrixWorld();
 }
 function track(dt,path,instant=false){
  if(!state||mode==='free'||mode==='reset')return;
  const who=mode==='follow'&&state.players[seat]?seat:playerFor(state),p=state.players[who];
  const riding=path&&motion?.i===who;
  const dir=riding?motion.direction:p.direction||1;
  const id=riding?path.current:p.pos,at=pads[id],a=step(id,dir),b=step(id,2*dir);
  const f=riding?path.f:0,target=step(id,3*dir);
  const unit=twin?3.46:pads.length===56?1.82:3;
  // Look ahead through bends. Offsetting the board towards the far bank
  // leaves space for the character, its printed caption and the next turn.
  const X=at.x+(a.x-at.x)*f,Z=at.z+(a.z-at.z)*f;
  let x=X*.942+(b.x-X+(target.x-b.x)*f)*.215;
  const distance=min(id,pads.length-id);
  const entry=(port==='us'||port==='kr')?max(0,1-distance/3):0;
  let z=Z*.918+(b.z-Z+(target.z-b.z)*f)*.225-(at.y+(a.y-at.y)*f+.15)/Math.tan(tilt)-entry*(port==='us'?1.64:.485);
  const w=size.w/size.h;
  const horizontal=Math.abs(a.x-at.x)>Math.abs(a.z-at.z);
  const across=size.w<=520?(pads.length===56?2.1:2.34):2.975;
  let visible=unit*max(horizontal?min(2.285,4.425/w):2.363,across/w)*(1+entry*(port==='us'?.286:.044));
  if(district){
   // The saved coordinates may surround a very wide or a tall bay. Keep
   // only a few steps in frame, regardless of the full map dimensions.
   const across=size.w<=520?3.559:4.697;
   const look=riding?.277:.132;
   x=X+(b.x-X+(target.x-b.x)*f)*look;
   z=Z+(b.z-Z+(target.z-b.z)*f)*look-(at.y+(a.y-at.y)*f+.284)/Math.tan(tilt);
   visible=unit*max(horizontal?1.222:1.543,across/(2*w));
   if(riding&&path.transfer){
    const {x:X,z:Z,y,arc}=path.transfer;
    x=X;z=Z-(y+.331)/Math.tan(tilt);
    visible+=arc*unit*.872;
   }
  }
  const k=instant||riding&&path.transfer?1:1-Math.exp(-dt*(riding?14*speed:8.75));
  dx+=(x-dx)*k;dz+=(z-dz)*k;
  zoom+=(max(1,halfHeight()/visible)-zoom)*(instant?1:1-Math.exp(-dt*7.2));
 }
 const resize=()=>{
  const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
  if(size.w!==w||size.h!==h){
   size.w=w;size.h=h;
   renderer.setPixelRatio(min(small?2.6:2,devicePixelRatio,2304/w,2304/h));
   renderer.setSize(w,h,false);track(0,null,true);
  }
  cameraView();
 };
 new ResizeObserver(resize).observe(canvas);resize();
 function set(s,action,rate,nightMode){
  const tiles=tilesFor(s);
  // Different seeds can generate the same route length with entirely
  // different cities, region colours, grade, bridge parcels and prices.
  const key=tiles.map(t=>[t.region,t.kind,t.name,t.grade,t.tier,t.group,t.color,t.price,t.bridge,t.xy].join(':')).join('|');
  const changed=signature!==key;
  if(changed){
   signature=key;rebuild(tiles);hazard=tiles.findIndex(t=>t.kind==='robbery');laneDirection=null;pop=null;drag=null;contacts.clear();
   if(mode==='free'||(mode==='follow'&&!s.players[seat]))changeMode('auto',-1);
  }
  state=s;speed=rate||1;targetNight=nightMode?1:0;
  if(changed)night=targetNight;
  syncModels(s.players);
  const now=performance.now();
  motion=action?.a==='roll'&&s.move?{direction:1,...s.move,start:now}:null;lastStep=0;
  if(motion){
   const base=tokens[motion.i]?.base;
   if(!changed&&base?.userData.id===motion.from){
    motion.origin={x:base.position.x,z:base.position.z,k:base.scale.x};
   }
   play('roll');
  }
  if(changed)track(0,null,true);
  cameraView();
  if(['buy','upgrade','accept','sell','spin','invest','divest'].includes(action?.a)){
   pop={start:now,id:['sell','upgrade'].includes(action.a)?action.k:s.players[action.i??s.turn].pos};
  }
  pads.forEach((pad,id)=>{
   const {owner,level}=s.lots[id],cost=owner>=0?rent(s,id):0;
   const count=s.players.filter(p=>!p.out&&p.pos===id).length;
   const single=count===1;
   const dropped=id===hazard?s.droppedGold||0:0;
   const stamp=[owner,level,cost,count,dropped].join('.');
   if(pad.stamp===stamp)return;
   pad.stamp=stamp;pad.single=single;pad.paint(owner,level,cost,single,count,dropped);
   if(pad.owner!==owner||pad.level!==level){
    if(pad.building)pad.root.remove(pad.building);
    pad.building=owner<0?null:house(pad.root,owner,level,pad.t);
    pad.owner=owner;pad.level=level;
   }
   if(pad.building){
    const wide=pad.shape==='wide',tall=pad.shape==='tall';
    if(!wide&&!tall){
     const unit=pad.w/3.34;
     pad.houseScale=unit*(count===0?1.037:count===1?.717:.52);
     pad.building.position.set(count?-unit*.874:0,.233,-unit*.714);
     return;
    }
    pad.houseScale=single?(wide?.433:.412):wide?.562:tall?.643:1;
    pad.building.position.set(wide?(single?-1.009:-.84):single?-.347:0,.233,wide?.134:tall?(single?-.713:-.701):-.55);
   }
  });
 }
 function frame(ms){
  if(!state||document.hidden)return;
  const dt=max(0,min(.12,(ms-last)/1000));last=ms;const t=ms*.001;
  night+=(targetNight-night)*(1-Math.exp(-dt*2));
  hemi.color.setHex(0xfffdfa).lerp(new T.Color(0xabc6ff),night);hemi.intensity=1.69-.474*night;
  sun.color.setHex(0xffefdb).lerp(new T.Color(0x89abff),night);sun.intensity=2.06-.93*night;

  tickTown(t,night,{round:state.round,festival:state.round%5===0});
  const elevation=min(1,Math.tan(tilt)*.539);
  for(const pad of pads)if(pad.building){
   const k=pad.houseScale;
   pad.building.scale.set(k,elevation*k*.933,k*.829);
  }
  const active=playerFor(state),tt=motion?(ms-motion.start)*speed/1000:-1;
  const dist=motion?min(motion.steps,max(0,(tt-.96)/.116)):0;
  const walking=motion&&dist<motion.steps;
  const elapsed=motion?tt-.96-motion.steps*.116:-1;
  const rescue=Number.isInteger(motion?.hospital)&&elapsed>=0&&elapsed<1.246;
  const moving=walking||rescue;
  let transfer=null;
  if(rescue){
   const a=pads[motion.to],b=pads[motion.hospital];
   const u=min(1,max(0,(elapsed-.278)/.857));
   const mix=u*u*(3-2*u),arc=sin(PI*mix);
   transfer={x:a.x+(b.x-a.x)*mix,z:a.z+(b.z-a.z)*mix,
    y:a.y+(b.y-a.y)*mix+arc*6.9+.026,arc,mix};
  }
  if(motion&&Math.floor(dist)>lastStep){lastStep=Math.floor(dist);play(walking?'step':'land');}
  const dir=moving?motion.direction:state.players[active].direction||1;
  const current=transfer?(transfer.mix>.5?motion.hospital:motion.to):moving?(motion.from+dir*Math.floor(dist)+pads.length)%pads.length:state.players[active].pos;
  const at=pads[current],next=step(current,dir),f=dist%1;
  track(dt,moving?{current,f,transfer}:null);cameraView();lane(dir);
  if(tt>=0&&tt<1.41){
   // Keep both dice readable in the local view, even when locked to a spectator.
   const k=max(.48,min(2.42,camera.top*.126,camera.right*.172));
   tray.scale.setScalar(k);
   tray.position.set(dx,9.5,dz+9.5/Math.tan(tilt)-4.35*k-camera.top*.326/sin(tilt));
  }
  rollDice(state.dice,tt);
  const {x:cx,z:cz,w,d}=at;
  rings.visible=!transfer||transfer.arc<.05;
  rings.scale.set(w/3,1,d/3);rings.position.set(cx,at.y+.031+sin(t*5)*.017,cz);
  rings.userData.id=current;pointer.userData.id=beacon.userData.id=current;
  const ax=next.x-cx,az=next.z-cz,r=.5+.018*sin(t*5.4);
  const offset=az?min(w,next.w)*.342:0;
  beacon.position.set(cx+ax*r+offset,max(at.y,next.y)+8,cz+az*r+7.95/Math.tan(tilt));
  beacon.rotation.set(-tilt,0,-Math.atan2(ax,-az));
  beacon.scale.setScalar(twin?.539:pads.length===56?.337:.428);
  beacon.visible=state.phase!=='over'&&!moving;
  for(let i=0;i<tokens.length;i++){
   const {base,head}=tokens[i],p=state.players[i];base.visible=!!p&&!p.out;
   if(!base.visible)continue;
   const together=state.players.map((u,j)=>!u.out&&u.pos===p.pos&&!(moving&&motion.i===j)?j:-1).filter(j=>j>=0);
   const count=together.length,slot=together.indexOf(i),pad=pads[p.pos],occupied=!!pad.building;
   let {x,z}=pad,y=pad.y+.011,scale=1;
   base.userData.id=p.pos;

   if(transfer&&i===motion.i){
    x=transfer.x;z=transfer.z;y=transfer.y;
    scale=.933+.085*transfer.arc;base.userData.id=current;
   }else if(moving&&i===motion.i){
    x=cx+ax*f;z=cz+az*f;
    y=at.y+.021+(next.y-at.y)*f+sin(f*PI)*1.43;scale=!district&&pads.length===56?.817:1.051;
    if(dist<1&&motion.origin){
     const {x:X,z:Z,k}=motion.origin;
     x+=(X-cx)*(1-f);z+=(Z-cz)*(1-f);scale+=(k-scale)*(1-f);
    }
    base.userData.id=f<.5?current:(current+dir+pads.length)%pads.length;
   }else if(pad.shape==='twin'||pad.shape==='square'){
    const unit=pad.w/3.34;
    const land=pad.t.kind==='land';
    if(count===1){
     scale=(land?(occupied?.711:.739):.878)*unit;
     x+=occupied?.798*unit:0;z-=(land?.564:.206)*unit;
    }else{
     const cols=min(3,count),row=Math.floor(slot/cols);
     const n=min(cols,count-row*cols),rows=Math.ceil(count/cols);
     const width=occupied?2.072:2.98;
     scale=min(.745,width/cols*.581,(land?.879:1.039)/rows)*unit;
     x+=(slot%cols-(n-1)*.5)*scale*1.764+(occupied?.572*unit:0);
     z+=(row-(rows-1)*.5)*scale*2.044-(land?.446:.181)*unit;
    }
   }else if(pad.single){
    // Reserve a full-width caption on the short side of each narrow lot.
    if(pad.shape==='wide'){
     x+=occupied?-.112:-.785;z+=.294;scale=occupied?.553:.615;
    }else{
     x+=occupied?.416:0;z+=occupied?-.612:-.261;scale=occupied?.47:.626;
    }
   }else{
    // Divide the free area of the lot into rows. Keep the miniature
    // building in its own strip even with six guests on the same deed.
    const wide=pad.shape==='wide',tall=pad.shape==='tall';
    const W=pad.w-(occupied&&wide?1.224:0);
    const D=pad.d-(occupied&&!wide?(tall?1.068:1.292):0);
    let cols=tall?(count<=3?1:2):count<=3?count:count===4?2:3;
    if(occupied&&tall&&count>=3)cols=2;
    const rows=Math.ceil(count/cols),col=slot%cols,row=Math.floor(slot/cols);
    const n=min(cols,count-row*cols);
    const limit=[0,1,.884,.686,.63,.56,.56][count];
    scale=min(limit,.584*W/cols,.49*D/rows);
    const gapX=min(W/cols,scale*1.683),gapZ=min(D/rows,scale*1.855);
    x+=(col-(n-1)*.5)*gapX+(occupied&&wide?.614:0);
    z+=(row-(rows-1)*.5)*gapZ+(pad.d-D)*.5+scale*.226;
   }
   if(!moving&&motion?.i===i){
    const settle=max(0,1-(elapsed-(Number.isInteger(motion.hospital)?1.246:0))/.135)**2;
    x+=(pad.x-x)*settle;z+=(pad.z-z)*settle;
    scale+=((!district&&pads.length===56?.817:1.051)-scale)*settle;
   }
   base.position.set(x,y,z);
   base.scale.setScalar(scale);head.rotation.y=.16*sin(t*2+i);
   if(i===active){pointer.position.set(x,y,z);pointer.scale.setScalar(scale*(1.042+.068*sin(t*5)));}
  }
  pointer.visible=state.phase!=='over';
  escort.visible=!!transfer;
  if(transfer){
   escort.position.set(transfer.x,transfer.y,transfer.z);
   beaconRing.scale.setScalar(1.078+.143*sin(t*16));
   med.rotation.x=-tilt;med.position.set(1.165,1.384,.11);
   flasher.color.setHex(sin(t*17)>0?0xe1223a:0x1384ff);
   if(!motion.spray){
    pop={id:motion.to,start:ms-elapsed*1000/speed};motion.spray=true;
   }
  }
  cache.visible=hazard>=0&&state.droppedGold>0&&(!Number.isInteger(motion?.hospital)||elapsed>.305);
  if(cache.visible){
   const p=pads[hazard];
   cache.position.set(p.x+.938,p.y+.048,p.z-.484);cache.userData.id=hazard;
   star.rotation.set(-tilt,0,t*1.611);star.scale.setScalar(.897+.234*sin(t*7));
  }
  sparks.visible=false;
  if(pop){
   const e=(ms-pop.start)*speed/930;
   const pad=pads[pop.id];if(pad?.building)pad.building.scale.multiplyScalar(e>=1?1:min(1,e*4)+.21*sin(PI*4*e)*(1-e));
   if(!pad||e>=1)pop=null;
   else{
    const {x,z}=pad;sparks.visible=true;
    for(let j=0;j<32;j++){
     const r=e*(.66+j%4*.45);tmp.position.set(x+cos(j*2.4)*r,pad.y+.17+sin(PI*e)*(1.7+j%7*.44),z+sin(j*2.4)*r);
     tmp.rotation.set(e*12+j,j,e*17);tmp.scale.setScalar(1-e*.7);tmp.updateMatrix();sparks.setMatrixAt(j,tmp.matrix);
    }sparks.instanceMatrix.needsUpdate=true;
   }
  }
  renderer.render(scene,camera);
 }

 const bound=(x,axis)=>{const limit=district?(axis==='z'?district.halfZ:district.halfX):twin?(axis==='z'?18.62:32.5):13.25;return min(limit,max(-limit,x));};
 const clampZoom=x=>min(max(4,halfHeight()/(district?2.43:3.397)),max(1,x));
 function adjust(next){
  zoom=clampZoom(next);
  if(zoom<=1.012){dx=dz=0;zoom=1;changeMode('reset');}
  else changeMode('free');
  cameraView();
 }
 function view(action,lock){
  if(action==='reset'){adjust(1);return;}
  if(action==='tilt'){tilt=tilt>1.2?.852:tilt<.94?1.045:1.339;cameraView();return;}
  if(action==='out'){adjust(zoom*.78);return;}
  if(action==='in'||action==='auto'||action==='follow'){
   const who=action==='auto'?-1:action==='follow'?lock:seat;
   changeMode(Number.isInteger(who)&&who>=0?'follow':'auto',who??-1);
   if(action==='in'){track(0,null,true);cameraView();}
  }
 }
 const ray=new T.Raycaster();
 function pick(x,y){
  const b=canvas.getBoundingClientRect();
  ray.setFromCamera({x:(x-b.left)*2/b.width-1,y:1-(y-b.top)*2/b.height},camera);
  const objects=pads.map(p=>p.root);
  for(const {base} of tokens)if(base.visible)objects.push(base);
  if(pointer.visible)objects.push(pointer);
  if(beacon.visible)objects.push(beacon);
  if(cache.visible)objects.push(cache);
  const hit=ray.intersectObjects(objects,true)[0];
  if(hit){
   for(let m=hit.object;m;m=m.parent){
    if(m.userData.id!=null)return select(m.userData.id);
   }
  }
  // A tap on a narrow brass separator goes to the closer adjacent deed.
  const id=pads.findIndex(q=>{
   const p=ray.ray.intersectPlane(new T.Plane(V(0,1,0),-q.y),V());
   return p&&Math.abs(q.x-p.x)<=q.w*.5+.069&&Math.abs(q.z-p.z)<=q.d*.5+.069;
  });
  if(id>=0)select(id);
 }
 const midpoint=()=>{
  const [a,b]=contacts.values();
  return b?{x:(a.x+b.x)*.5,y:(a.y+b.y)*.5,span:Math.hypot(a.x-b.x,a.y-b.y)}:a;
 };
 function begin(moved){
  const point=midpoint();
  drag=point?{...point,dx,dz,zoom,moved,scale:camera.top*2/size.h}:null;
 }
 canvas.style.touchAction='none';
 canvas.onpointerdown=e=>{
  if(e.button!==0||contacts.size===2)return;
  canvas.setPointerCapture(e.pointerId);
  contacts.set(e.pointerId,{x:e.clientX,y:e.clientY});begin(contacts.size===2);
 };
 canvas.onpointermove=e=>{
  if(!drag||!contacts.has(e.pointerId))return;
  contacts.set(e.pointerId,{x:e.clientX,y:e.clientY});
  const p=midpoint();
  if(!drag.moved&&Math.hypot(drag.x-p.x,drag.y-p.y)<6)return;
  drag.moved=true;
  const b=canvas.getBoundingClientRect();
  const next=drag.span?clampZoom(drag.zoom*p.span/drag.span):zoom;
  const scale=drag.scale*drag.zoom/next;
  dx=bound(drag.dx+(drag.x-b.left-b.width*.5)*drag.scale-(p.x-b.left-b.width*.5)*scale);
  dz=bound(drag.dz+((drag.y-b.top-b.height*.5)*drag.scale-(p.y-b.top-b.height*.5)*scale)/sin(tilt),'z');
  adjust(next);
 };
 canvas.onpointerup=e=>{
  const d=drag;if(!contacts.delete(e.pointerId))return;
  begin(true);
  if(d&&!d.moved&&Math.hypot(d.x-e.clientX,d.y-e.clientY)<=8)pick(e.clientX,e.clientY);
 };
 canvas.onpointercancel=canvas.onlostpointercapture=e=>{if(contacts.delete(e.pointerId))begin(true);};
 canvas.onwheel=e=>{
  e.preventDefault();
  const b=canvas.getBoundingClientRect(),before=camera.top*2/size.h;
  adjust(zoom*(e.deltaY<0?1.25:.8));
  if(zoom>1){
   const diff=before-camera.top*2/size.h;
   dx=bound(dx+(e.clientX-b.left-b.width*.5)*diff);
   dz=bound(dz+(e.clientY-b.top-b.height*.5)*diff/sin(tilt),'z');
   cameraView();
  }
 };
 return {set,frame,resize,view};
}

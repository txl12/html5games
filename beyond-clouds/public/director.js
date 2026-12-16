import * as T from './three.js';
import {createLandscape} from './landscape.js';
import {makeShip,makeFox,makeTraveler,makeWhale} from './vessels.js';
import {makeWeather} from './weather.js';
import {objects} from './objects.js';
import {makeEffects} from './effects.js';
import {makeFittings} from './fittings.js';
import {makeHoops} from './hoops.js';
import {distance,worldPos,clamp,diff} from './voyage.js';
import {islands,ground} from './atlas.js';
const V=(...args)=>new T.Vector3(...args),{cos,sin,atan2}=Math;
function localLight(root){
 const lamp=new T.PointLight(0xffce78,0,14,1.85);lamp.position.set(0,3,0);root.add(lamp);return lamp;
}
export function director(canvas,quality){
 const mobile=matchMedia('(pointer:coarse)').matches;
 const renderer=new T.WebGLRenderer({canvas,alpha:false,antialias:true,powerPreference:'high-performance',preserveDrawingBuffer:false});
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(54,innerWidth/innerHeight,.09,5200);
 renderer.shadowMap.type=T.PCFSoftShadowMap;
 const sky=makeWeather(scene,mobile),landscape=createLandscape(scene),sites=objects(scene);
 const ship=makeShip(),whale=makeWhale(),fox=makeFox(),crew=[makeTraveler(0),makeTraveler(1)];
 scene.add(ship.root,whale.root,fox.root,...crew.map(a=>a.root));
 const effects=makeEffects(scene,mobile),fittings=makeFittings(ship.root),hoops=makeHoops(scene,mobile);
 const lamp=localLight(ship.root);
 const heroLamp=localLight(crew[0].root);
 const focus=V(),look=V(),tmp=V(),offset=V();
 const ctrl={yaw:0,pitch:.22,zoom:1,locked:true,photo:false,close:false,filter:0};
 let clock=0,zoom=1,view='',lastT=0,followYaw=0,night=0;
 let scale=1,slow=0,fast=0;
 const resize=()=>{
  const cap=quality==='eco'?960:quality==='fine'?2560:mobile?1366:1824;
  renderer.setPixelRatio(Math.max(.45,Math.min(2,devicePixelRatio,cap/innerWidth)*scale));
  renderer.shadowMap.enabled=quality!=='eco';
  renderer.setSize(innerWidth,innerHeight,false);
  camera.aspect=innerWidth/innerHeight;
  camera.updateProjectionMatrix();
 };
 resize();addEventListener('resize',resize);
 function render(s,seat,time){
  const p=s.players[seat],b=s.ship,dt=Math.min(.1,Math.max(0,time-lastT));lastT=time;
  if(quality==='auto'&&!ctrl.photo){
   slow=dt>.045?slow+1:Math.max(0,slow-1);
   fast=dt<.022?fast+1:0;
   if(slow>=24&&scale>.7){scale=Math.max(.7,scale-.15);slow=0;resize();}
   if(fast>220&&scale<1){scale=Math.min(1,scale+.15);fast=0;resize();}
  }
  clock+=dt;
  const here=worldPos(s,seat),atSea=p.land===-1,helm=atSea&&b.pilot===seat;
  const chasing=helm&&!ctrl.close;
  const mode=chasing?'sky':atSea?'deck':'land'+p.land;
  const changed=view!==mode;
  if(changed){
   if(!ctrl.photo){ctrl.yaw=0;ctrl.zoom=1;ctrl.pitch=chasing?.24:.22;}
   followYaw=atSea?b.h:0;view=mode;
  }
  if(atSea)followYaw+=diff(b.h,followYaw)*(1-Math.exp(-dt*6.4));
  const instant=changed||focus.distanceTo(here)>28;
  const k=instant?1:1-Math.exp(-dt*19);
  const bob=sin(clock*1.73)*.066+sin(clock*.64)*.083;
  const root=ship.root;
  tmp.set(b.x,b.y+bob,b.z);root.position.lerp(tmp,k);
  root.rotation.order='YXZ';root.rotation.y+=diff(b.h,root.rotation.y)*k;
  root.rotation.z=b.bank+.009*sin(clock);root.rotation.x=sin(clock*1.12)*.009;
  for(let i=0;i<2;i++){
   const h=s.players[i],actor=crew[i],a=actor.root,v=worldPos(s,i);
   a.visible=s.online[i];
   if(!a.visible)continue;
   if(h.land<0){
    tmp.set(h.x,h.y,h.z);root.localToWorld(tmp);a.position.copy(tmp);
   }else{
    tmp.set(v.x,v.y,v.z);
    a.position.lerp(tmp,a.position.distanceTo(tmp)>6?1:k);
   }
   a.rotation.y+=diff(v.face,a.rotation.y)*(1-Math.exp(-dt*14));
   actor.update(clock,{speed:h.speed,air:h.air,glide:h.glide,working:h.work>0,sitting:h.pose>0});
  }
  const center=chasing?root.position:crew[seat].root.position;
  focus.lerp(center,k);
  let yaw=followYaw+ctrl.yaw;
  if(ctrl.locked&&chasing&&!ctrl.photo)ctrl.yaw*=Math.exp(-dt*3);
  ctrl.az=yaw;
  zoom+=(ctrl.zoom-zoom)*(changed?1:1-Math.exp(-dt*9));
  const pitch=ctrl.pitch,r=zoom*(chasing?44:atSea?5.2:6.35),pan=chasing?8.8*zoom:0;
  look.copy(focus);
  look.y+=chasing?7.6:1.45;
  look.x+=cos(yaw)*pan;look.z-=sin(yaw)*pan;
  offset.set(sin(yaw)*cos(pitch),sin(pitch),cos(yaw)*cos(pitch)).multiplyScalar(r);
  camera.position.copy(look).add(offset);
  if(!chasing){
   if(!atSea){
    const o=islands[p.land];
    camera.position.y=Math.max(camera.position.y,ground(o,camera.position.x-o.x,camera.position.z-o.z)+.85);
   }else camera.position.y=Math.max(camera.position.y,b.y+1.45);
  }
  camera.lookAt(look);camera.updateMatrixWorld();
  const snow=(p.land===2||p.land===12||b.docked===2||b.docked===12)&&s.weather>=1;
  const climate=sky(camera,focus,clock,s.clock,s.weather,snow);night=climate.night;
  landscape(clock,camera,night,climate.wind);
  ship.update(clock,{speed:Math.abs(b.v),night,onDeck:atSea&&!chasing,level:s.level,lanterns:s.lamps});
  fittings(s,clock,night);
  hoops(s,focus,clock);
  lamp.intensity=s.lamps?night*23:0;if(heroLamp.parent!==crew[seat].root)crew[seat].root.add(heroLamp);heroLamp.intensity=night*(atSea?1:4);
  sites(s,focus,clock);
  fox.root.visible=s.fox;
  if(s.fox){
   const a=crew[seat].root;
   tmp.set(a.position.x+1.38*cos(a.rotation.y)+.8*sin(a.rotation.y),a.position.y,a.position.z-1.38*sin(a.rotation.y)+.8*cos(a.rotation.y));
   if(atSea){tmp.set(-1.76,0,1.75);root.localToWorld(tmp);}
   if(p.land>=0){const o=islands[p.land];tmp.y=ground(o,tmp.x-o.x,tmp.z-o.z);}
   fox.root.position.lerp(tmp,fox.root.position.distanceTo(tmp)>10?1:1-Math.exp(-dt*4));
   fox.root.rotation.y=a.rotation.y;fox.update(clock);
  }
  const age=s.whale>0?s.time-s.whale:s.time;
  // First launch and every restored tower call the whale to the archipelago.
  whale.root.visible=age<55;
  if(whale.root.visible){
   const travel=age*8.5-222;
   const anchor=s.whale>0?islands[s.finished?3:s.lit.at(-1)??0]:islands[0];
   whale.root.position.set(anchor.x+travel,anchor.y+85+17*sin(clock*.25),anchor.z+22+54*sin(clock*.08));
   whale.root.rotation.set(0,-Math.PI/2,.13*cos(clock*.31));
   whale.update(clock);
  }
  const fov=ctrl.photo?42:chasing?49+Math.abs(b.v)*.09:55;
  camera.fov+=(fov-camera.fov)*.18;camera.updateProjectionMatrix();
  effects(s,seat,focus,clock,night,camera);
  renderer.render(scene,camera);
  return climate;
 }
 function project(pos,dy=0){
  tmp.set(pos.x,pos.y+dy,pos.z).project(camera);
  return {x:(1+tmp.x)*.5*innerWidth,y:(1-tmp.y)*.5*innerHeight,front:tmp.z<1&&tmp.z>0};
 }
 return {ctrl,render,project,resize,setQuality(q){quality=q;scale=1;fast=slow=0;resize();},snap(){view='';}};
}

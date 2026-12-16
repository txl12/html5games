import * as T from './three.js';
import {createSky} from './sky.js';
import {createHero} from './hero.js';
import {createGame,respawn,step} from './physics.js';
import {lobby} from './lobby.js';
const $=id=>document.getElementById(id);
const canvas=$('world');
const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=T.PCFSoftShadowMap;
const scene=new T.Scene(),cam=new T.PerspectiveCamera(36,16/9,.1,185);
const tiles=createGame().platforms;
const sky=createSky(scene,tiles),heroes=[createHero(scene,0),createHero(scene,1)];
const V=(...a)=>new T.Vector3(...a);
const dummy=new T.Object3D(),up=V(0,1,0);
const TAU=Math.PI*2;
function mesh(geometry,material){
  const o=new T.Mesh(geometry,material);scene.add(o);return o;
}
const shadows=heroes.map(()=>{
  const o=mesh(new T.CircleGeometry(.37,24),new T.MeshBasicMaterial({color:0x362125,transparent:true,depthWrite:false}));
  o.rotation.x=-Math.PI/2;o.scale.y=.65;return o;
});
function batch(geo,mat,count){
  const o=new T.InstancedMesh(geo,mat,count);o.frustumCulled=false;scene.add(o);return o;
}
const N=40;
const rope=batch(new T.CylinderGeometry(.039,.039,1,9),new T.MeshLambertMaterial(),N);
rope.castShadow=true;
for(let i=0;i<N;i++)rope.setColorAt(i,new T.Color(i%4===0?0x703829:0xffca50));
function tether(a,b,t){
  const d=Math.hypot(a.x-b.x,a.y-b.y);
  const sag=Math.min(.46,Math.max(0,(world.length-d)*.38));
  function at(f){
    return V(a.x+(b.x-a.x)*f,a.y+.59+(b.y-a.y)*f-4*f*(1-f)*sag,.39+.04*Math.sin(f*5+t*4));
  }
  let last=at(0);
  for(let i=0;i<N;i++){
    const p=at((i+1)/N),v=p.clone().sub(last);
    dummy.position.lerpVectors(last,p,.5);
    dummy.scale.set(1,v.length()+.012,1);dummy.quaternion.setFromUnitVectors(up,v.normalize());
    dummy.updateMatrix();rope.setMatrixAt(i,dummy.matrix);last=p;
  }
  rope.instanceMatrix.needsUpdate=true;
}
const outline=new T.Shape();
for(let i=0;i<10;i++){
  const a=i*Math.PI/5,r=i%2?.17:.34;
  outline[i?'lineTo':'moveTo'](Math.sin(a)*r,Math.cos(a)*r);
}
outline.closePath();
const starGeo=new T.ExtrudeGeometry(outline,{depth:.1,bevelEnabled:true,bevelThickness:.045,bevelSize:.04,bevelSegments:3});
const starMat=new T.MeshPhongMaterial({color:0xffb20a,emissive:0xaa4f00,shininess:20});
const glowCanvas=document.createElement('canvas');
glowCanvas.width=glowCanvas.height=96;
const paint=glowCanvas.getContext('2d'),gradient=paint.createRadialGradient(48,48,0,48,48,48);
gradient.addColorStop(0,'#fffac5');gradient.addColorStop(.3,'#ffe251bb');gradient.addColorStop(1,'#ffb71d00');
paint.fillStyle=gradient;paint.fillRect(0,0,96,96);
const halo=new T.SpriteMaterial({map:new T.CanvasTexture(glowCanvas),transparent:true,depthWrite:false});
const stars=createGame().stars.map(()=>{
  const star=mesh(starGeo,starMat),light=new T.Sprite(halo);
  light.position.z=-.25;light.scale.setScalar(1.85);star.add(light);return star;
});
const particles=batch(new T.OctahedronGeometry(.08),new T.MeshBasicMaterial(),160);
const sparks=[];
function burst(x,y,n,color=0xffff95){
  for(let i=0;i<n;i++)sparks.push({x,y,z:.25,vx:Math.random()*6-3,vy:1+Math.random()*5,vz:Math.random()*2-1,
    life:.45+Math.random()*.65,col:new T.Color([color,0xffffff,0xffc12e,0xff7948][i%4])});
}
function spray(dt){
  for(let i=sparks.length-1;i>=0;i--){
    const p=sparks[i];
    if((p.life-=dt)<=0){sparks.splice(i,1);continue;}
    p.x+=dt*p.vx;p.y+=dt*p.vy;p.vy-=dt*10;p.z+=dt*p.vz;
  }
  particles.count=Math.min(sparks.length,160);
  for(let i=0;i<particles.count;i++){
    const p=sparks[i];dummy.position.set(p.x,p.y,p.z);dummy.rotation.set(p.x,p.life*12,p.y);
    dummy.scale.setScalar(Math.min(1,p.life*2));dummy.updateMatrix();
    particles.setMatrixAt(i,dummy.matrix);particles.setColorAt(i,p.col);
  }
  particles.instanceMatrix.needsUpdate=true;
  if(particles.instanceColor)particles.instanceColor.needsUpdate=true;
}
let world=createGame(),goal=null,dtBank=0,oldTime=0,oldDeath=0,oldCamp=0,oldStars=0,ending=false;
let cx=-1.65,cy=1.03,distance=6.5;
const keys=[0,0],jumps=[false,false],bindings=new Map();
const app=lobby({title:'极限搭档',english:'TETHERED',style:'sky',subtitle:'第 1 站　风车群岛',localLabel:'同屏双人',
  roles:['橙色小狐','蓝色小熊'],
  guide:'两人一起向右跑跳，抵达山顶风车。两人同时站上旗杆营地即可存档。<br><br>联机用 A / D 移动，空格跳，按住 S 拉绳。也可以使用方向键。<br>同屏时，橙狐用 A D W S，蓝熊用 ← → ↑ ↓。<br>手机横屏按虚拟键，跳跃前先助跑。有队友掉下去时，站稳按住「拉」把它救回来。R 键回营。',
  localStart:reset,localReset:reset,render:network,scene:playing=>{
    $('journey').hidden=!playing;reset();
    if(playing){
      $('pad2').hidden=!app.local;
      $('pad').classList.toggle('dual',app.local);
      $('pad2').classList.toggle('dual',app.local);
    }
  }});
function clearKeys(){
  bindings.clear();keys.fill(0);jumps.fill(false);document.querySelectorAll('.pressed').forEach(el=>el.classList.remove('pressed'));
  if(app.playing&&!app.local)app.action(0);
}
function reset(){
  clearKeys();world=createGame();goal=null;dtBank=oldCamp=oldDeath=oldStars=0;ending=false;
  sparks.length=0;
}
function network(s){
  if(s.time<world.time-.5||world.won&&!s.won)reset();
  const snap=!goal||s.deaths!==world.deaths;
  world.time=s.time;world.won=s.won;world.length=s.length;world.deaths=s.deaths;world.checkpoint=s.checkpoint;
  world.stars.forEach((o,i)=>o.taken=!!s.taken[i]);
  [6,10].forEach((i,j)=>world.platforms[i].y=s.lifts[j]);
  goal=s.players.map(([x,y,vx,vy,face,pulling,ground,floor])=>({x,y,vx,vy,face,pulling:!!pulling,ground:!!ground,floor}));
  if(snap)world.players=goal.map(p=>({...p}));
  if(!app.active)clearKeys();
}
const map={KeyA:[0,1],KeyD:[0,2],KeyW:[0,4],Space:[0,4],KeyS:[0,8],ArrowLeft:[1,1],ArrowRight:[1,2],ArrowUp:[1,4],ArrowDown:[1,8]};
function updateKeys(){
  const before=[...keys];keys.fill(0);
  for(const [i,k] of bindings.values())keys[app.local?i:app.seat]|=k;
  keys.forEach((v,i)=>{
    if(v===before[i])return;
    if((v&4)&&!(before[i]&4)){jumps[i]=true;if(world.players[i].ground)app.tone(i?12:7,.22,.1);}
    if(!app.local)app.action(v);
  });
}
function retry(){
  if(!app.active)return;
  if(app.local)respawn(world);else app.action('retry');
}
$('retry').onclick=retry;
addEventListener('keydown',e=>{
  if(!app.active||e.repeat||e.ctrlKey||e.altKey||e.metaKey)return;
  if(e.code==='KeyR')return retry();
  if(!map[e.code])return;
  e.preventDefault();bindings.set(e.code,map[e.code]);updateKeys();
});
addEventListener('keyup',e=>{if(bindings.delete(e.code))updateKeys();});
addEventListener('blur',clearKeys);
const pad2=$('pad').cloneNode(true);pad2.id='pad2';$('journey').append(pad2);
for(const el of document.querySelectorAll('[data-key]')){
  el.oncontextmenu=e=>e.preventDefault();
  el.onpointerdown=e=>{
    if(!app.active)return;
    e.preventDefault();el.setPointerCapture(e.pointerId);el.classList.add('pressed');
    bindings.set(e.pointerId,[+(el.parentNode===pad2),+el.dataset.key]);updateKeys();
  };
  el.onpointerup=el.onpointercancel=el.onlostpointercapture=e=>{
    if(bindings.delete(e.pointerId)){el.classList.remove('pressed');updateKeys();}
  };
}
function timer(){
  const t=Math.floor(world.time);
  return Math.floor(t/60)+':'+String(t%60).padStart(2,'0');
}
function events(){
  let count=0;
  world.stars.forEach((s,i)=>{
    if(s.taken)count++;
    if(s.taken&&stars[i].visible){burst(s.x,s.y,30);app.tone(16,.52,.11);app.tone(23,.6,.075,.11);}
  });
  if(world.deaths>oldDeath){
    app.tone(-3,.58,.14);app.tone(-8,.6,.13,.18);app.toast('回到营地 · 再试一次',1300);
    clearKeys();
  }
  if(world.checkpoint>oldCamp){
    const o=world.platforms[world.checkpoint];
    burst(o.x,o.y+1.3,52,0x9affef);
    [7,12,16].forEach((n,i)=>app.tone(n,.74,.09,i*.11));app.toast('已激活本局复活点');
  }
  oldDeath=world.deaths;oldCamp=world.checkpoint;oldStars=count;
  if(world.won&&!ending){
    ending=true;burst(53.8,7.1,140,0x8ef4ff);clearKeys();
    setTimeout(()=>{
      if(!world.won||!app.playing)return;
      const key='tethered-best',t=world.time;
      const best=Math.min(t,Number(localStorage.getItem(key))||Infinity);localStorage.setItem(key,best);
      app.finish('一起到达山顶！','<p>★ '+count+' / 6　　用时 '+timer()+'　　回营 '+world.deaths+' 次</p><p>本机最佳用时 '+best.toFixed(1)+' 秒</p>');
    },980);
  }
}
function hud(){
  const [a,b]=world.players;
  const stats='★ '+oldStars+' / 6　 ⚑ '+oldCamp/4+' / 2　 '+timer();
  if($('stats').textContent!==stats)$('stats').textContent=stats;
  let msg='';
  if(a.y<b.y-2.3||b.y<a.y-2.3)msg='按住拉绳键，把搭档拉回平台！';
  else if(Math.max(a.x,b.x)>51)msg='两人一起站上终点岛！';
  else if([a,b].some(p=>p.floor>0&&world.platforms[p.floor].kind==='camp'&&p.floor>oldCamp))msg='两人站上同一座营地即可存档';
  else if([a,b].some(p=>p.floor===6||p.floor===10))msg='等平台升高再起跳';
  else if(world.time<11&&a.x+b.x<7)msg=matchMedia('(pointer:coarse)').matches?'先助跑再跳跃 · 按住「拉」救起搭档':
    app.local?'橙狐　A D 移动 · W 跳 · S 拉绳　　 蓝熊　← → 移动 · ↑ 跳 · ↓ 拉绳':'A D 移动　·　空格跳跃　·　按住 S 拉绳救援';
  const prompt=$('prompt');prompt.hidden=!msg;if(prompt.textContent!==msg)prompt.textContent=msg;
}
function resize(){
  cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(devicePixelRatio,2,2100/innerWidth));renderer.setSize(innerWidth,innerHeight,false);
}
resize();addEventListener('resize',resize);
function frame(ms){
  requestAnimationFrame(frame);
  const t=ms*.001,dt=Math.max(0,Math.min(.095,t-oldTime));oldTime=t;
  const menu=!app.playing;
  if(!app.active&&bindings.size)clearKeys();
  if(app.active&&app.local){
    dtBank+=dt;
    while(dtBank>=1/60){
      step(world,keys.map((k,i)=>jumps[i]?k|4:k));jumps.fill(false);dtBank-=1/60;
    }
  }else if(!app.local&&goal){
    const blend=1-Math.exp(-dt*30);
    world.players.forEach((p,i)=>{
      const g=goal[i],x=p.x+(g.x-p.x)*blend,y=p.y+(g.y-p.y)*blend;
      Object.assign(p,g,{x,y});
    });
  }
  if(!menu){events();hud();}
  const [a,b]=world.players;
  const center=(a.x+b.x)*.5,mid=(a.y+b.y)*.5;
  const spread=Math.abs(a.y-b.y);
  const ease=1-Math.exp(-dt*5.5);
  const menuDistance=cam.aspect<1.66?10.9/cam.aspect:6.4;
  cx+=((menu?-menuDistance*cam.aspect*.149:center+1.15)-cx)*ease;
  cy+=((menu?1.03:mid+1.12)-cy)*ease;
  distance+=((menu?menuDistance:Math.max(11.2,14/cam.aspect,8.6+spread*1.12))-distance)*ease;
  cam.position.set(cx+distance*.077,cy+distance*.34,distance);cam.lookAt(cx,cy,0);cam.updateMatrixWorld();
  tiles.forEach((p,i)=>p.y=world.platforms[i].y);
  sky(t,cam,world.checkpoint);
  world.players.forEach((p,i)=>{
    heroes[i](p,t,menu);
    const tile=tiles.filter(o=>Math.abs(o.x-p.x)<o.w/2&&o.y<p.y+.22).at(-1);
    const sh=shadows[i];sh.visible=!!tile;
    if(tile){sh.position.set(p.x,tile.y+.026,.01);sh.material.opacity=.32/(1+Math.abs(p.y-tile.y));}
    if(!menu){
      const tag=$('tag'+i),v=V(p.x,p.y+1.83,0).project(cam);
      tag.style.left=(v.x+1)*50+'%';tag.style.top=(1-v.y)*50+'%';
      tag.textContent=app.local?(i?'2P':'1P'):i===app.seat?'我':'搭档';
    }
  });
  stars.forEach((star,i)=>{
    const s=world.stars[i];star.visible=!s.taken;
    star.position.set(s.x,s.y+.1*Math.sin(t*3+i),0);star.rotation.y=.65*Math.sin(t*2.1+i);star.rotation.z=.14*Math.sin(t*2);
  });
  tether(a,b,t);spray(dt);renderer.render(scene,cam);
}
requestAnimationFrame(frame);

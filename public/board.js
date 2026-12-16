import * as T from './three.js';
import {tiles,rent,actor} from './rules.js';
import {colors} from './table.js';
import {group,box,orb,cyl,geo,gold,bevel,piece,dice,house} from './models.js';
import {createCity} from './city.js';
const {PI,sin,cos,min,max}=Math;
const V=(...x)=>new T.Vector3(...x);
function at(id){
 const side=Math.floor((id%32)/8),v=12-id%8*3;
 return [[v,12],[-12,v],[-v,-12],[12,-v]][side];
}
function icon(c,kind){
 c.save();c.translate(144,92);c.lineWidth=10;c.strokeStyle=c.fillStyle='#fff6d9';c.lineCap=c.lineJoin='round';
 const path={
  start:'M49 0H-46M-14 -30L-46 0 -14 30',
  fair:'M-44 0V36H44V0M-53 -3L-40 -37H40L53 -3Q42 14 27 -3Q14 14 0 -3Q-14 14 -27 -3Q-42 14 -53 -3M-11 36V13H11V36',
  event:'M-47 -33H47V33H-47ZM-47 -29L0 6 47 -29',
  bank:'M-50 -16L0 -44 50 -16ZM-42 34H42M-30 -2V22M0 -2V22M30 -2V22',
  festival:'M-34 -31L-11 -5 -39 6 -10 12 -19 38 4 15 33 35 23 5 48 -5 16 -11 20 -42 -4 -19Z',
  gift:'M-40 1H40V40H-40ZM-49 -18H49V1H-49ZM0 40V-18C-59 -17 -14 -75 0 -18C59 -17 14 -75 0 -18',
  tax:'M-32 34L32 -34M-38 -22a12 12 0 1 0 24 0a12 12 0 1 0 -24 0M14 22a12 12 0 1 0 24 0a12 12 0 1 0 -24 0'
 };
 c.stroke(new Path2D(path[kind]));c.restore();
}
function tileTexture(k){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=288;
 const c=canvas.getContext('2d'),t=tiles[k],land=t.kind==='land';
 const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
 const text=(v,y,size,col)=>{
  c.font='900 '+size+'px "Microsoft YaHei","PingFang SC",sans-serif';c.fillStyle=col;c.textAlign='center';c.textBaseline='middle';c.fillText(v,144,y,266);
 };
 function paint(owner,level,cost){
  c.fillStyle=land?'#fff3d5':t.color;c.fillRect(0,0,288,288);
  if(land){
   c.fillStyle=t.color;c.fillRect(0,0,288,60);
   c.fillStyle='#ffffff55';c.fillRect(0,7,288,5);
   for(const x of [29,259]){c.fillStyle='#fff4bc';c.beginPath();c.arc(x,31,8,0,PI*2);c.fill();}
   if(owner<0){
    text(t.name,132,t.name.length>2?69:74,'#10283a');
    text(t.price,223,67,'#89541f');
   }else{
    c.fillStyle=colors[owner];c.fillRect(0,142,288,146);
    text(t.name,188,56,'#fff');text('租 '+cost,247,48,'#fff6d8');
   }
  }else{
   c.fillStyle='#ffffff22';c.fillRect(0,0,288,132);
   icon(c,t.kind);text(t.name,207,71,'#fffce1');
  }
  c.strokeStyle='#ffebadbb';c.lineWidth=4;c.beginPath();c.roundRect(8,8,272,272,20);c.stroke();tex.needsUpdate=true;
 }
 paint(-1);return {tex,paint};
}
function ocean(scene){
 const shader=new T.ShaderMaterial({
  uniforms:{t:{value:0},night:{value:0}},
  vertexShader:'varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`uniform float t,night;varying vec2 p;
   void main(){
    float r=length(p*vec2(.87,1.));
    float x=p.x+sin(p.y*1.7+t*.3)*.27;float y=p.y+cos(x*1.2+t*.6)*.21;
    float wave=sin(y*12.+x*2.+t*2.)*.25+sin(y*5.-x*3.+t)*.28+sin(x*.8+y*2.-t*.3)*.2+sin(x*1.3+y*17.+t*1.1)*.27;
    vec3 col=mix(vec3(.018,.45,.55),vec3(.006,.117,.26),smoothstep(9.,26.,r+wave));
    col+=vec3(.01,.047,.058)*sin(2.*wave+y*.49);
    col*=1.-night*.79;
    col+=smoothstep(.68,.95,wave)*vec3(.45,.7,.73)*(.7-.5*night);
    gl_FragColor=vec4(col,1.);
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
export function createBoard(canvas,{select,play}){
 const renderer=new T.WebGLRenderer({canvas,alpha:false,antialias:true,powerPreference:'high-performance'});
 const small=matchMedia('(pointer:coarse)').matches;
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-18,18,16,-16,.1,140);
 const sun=new T.DirectionalLight(0xffefdf,2.1),hemi=new T.HemisphereLight(0xfffdfa,0xe1bd91,1.72);
 sun.position.set(-13,30,10);sun.castShadow=true;Object.assign(sun.shadow.camera,{left:-20,right:20,top:20,bottom:-20,near:1,far:80});
 sun.shadow.camera.updateProjectionMatrix();sun.shadow.mapSize.setScalar(small?1024:2048);sun.shadow.normalBias=.021;sun.shadow.bias=-.00023;
 scene.add(sun,hemi);
 const tickCity=createCity(scene),tickSea=ocean(scene);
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
 const pads=tiles.map((t,id)=>{
  const [x,z]=at(id),root=group(scene,x,.244,z),{tex,paint}=tileTexture(id);
  const pad=geo(root,bevel(2.917,.41,2.917,.107,4),0xf6b552,0,0,0);
  const top=geo(root,new T.PlaneGeometry(2.83,2.83),new T.MeshBasicMaterial({map:tex}),0,.211,0);
  top.rotation.x=-PI/2;top.castShadow=false;top.userData.id=id;
  return {root,top,pad,paint,stamp:'',building:null};
 });
 const rings=group(scene);
 const halo=new T.MeshBasicMaterial({color:0xffe47b});
 for(const v of [-1,1]){
  box(rings,halo,v*1.42,.03,0,.104,.07,2.93);box(rings,halo,0,.03,v*1.42,2.93,.07,.104);
 }
 const tokens=colors.map((_,i)=>piece(scene,i)),rollDice=dice(scene);
 const pointer=cyl(scene,0xffbf25,0,3.6,0,.32,0,.57,4);
 const sparks=new T.InstancedMesh(new T.CylinderGeometry(.112,.112,.047,9),gold,32);scene.add(sparks);
 const tmp=new T.Object3D();sparks.frustumCulled=false;sparks.visible=false;
 let state,motion=null,pop=null,night=0,targetNight=0,last=0,speed=1,lastStep=0,zoom=1,tilt=1.055,dx=0,dz=0,drag;
 const resize=()=>{
  const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
  renderer.setPixelRatio(min(2,devicePixelRatio,2020/w));renderer.setSize(w,h,false);
  const half=max(14.49*h/w,14.86*sin(tilt)+.59)/zoom;
  Object.assign(camera,{left:-half*w/h,right:half*w/h,top:half,bottom:-half});
  camera.position.set(dx,61*sin(tilt),61*cos(tilt)+dz);camera.lookAt(dx,0,dz);camera.updateProjectionMatrix();
 };
 new ResizeObserver(resize).observe(canvas);resize();
 function set(s,action,rate,nightMode){
  state=s;speed=rate;targetNight=nightMode?1:0;
  const now=performance.now();
  motion=action?.a==='roll'?{...s.move,start:now}:null;lastStep=0;
  if(motion){play('roll');if(zoom>1.1)view('reset');}
  if(['buy','upgrade','accept','sell'].includes(action?.a)){
   pop={start:now,id:action.k??s.players[action.i].pos};
  }
  pads.forEach((pad,id)=>{
   const {owner,level}=s.lots[id],cost=owner>=0?rent(s,id):0;
   const stamp=[owner,level,cost].join('.');
   if(pad.stamp===stamp)return;
   pad.stamp=stamp;pad.paint(owner,level,cost);
   if(pad.building)pad.root.remove(pad.building);
   pad.building=owner<0?null:house(pad.root,owner,level);
   if(pad.building)pad.building.position.set(0,.233,-.55);
  });
 }
 function frame(ms){
  if(!state||document.hidden)return;
  const dt=min(.12,(ms-last)/1000);last=ms;const t=ms*.001;
  night+=(targetNight-night)*(1-Math.exp(-dt*2));
  hemi.color.setHex(0xfffdfa).lerp(new T.Color(0xabc6ff),night);hemi.intensity=1.69-.64*night;
  sun.color.setHex(0xffefdb).lerp(new T.Color(0x89abff),night);sun.intensity=2.06-.93*night;
  tickCity(t,night);tickSea(t,night);
  const elevation=min(1,Math.tan(tilt)*.42);
  for(const pad of pads)if(pad.building)pad.building.scale.set(1,elevation,.81);
  const active=state.phase==='over'?state.ranking[0]:actor(state);
  const tt=motion?(ms-motion.start)*speed/1000:-1;
  rollDice(state.dice,tt);
  const dist=motion?min(motion.steps,max(0,(tt-.96)/.116)):0;
  const moving=motion&&dist<motion.steps;
  if(motion&&Math.floor(dist)>lastStep){lastStep=Math.floor(dist);play(moving?'step':'land');}
  const current=moving?(motion.from+Math.floor(dist))%32:state.players[active].pos;
  const [cx,cz]=at(current);rings.position.set(cx,.472+sin(t*5)*.017,cz);
  for(let i=0;i<6;i++){
   const {base,head}=tokens[i],p=state.players[i];base.visible=!!p&&!p.out;
   if(!base.visible)continue;
   const together=state.players.map((u,j)=>!u.out&&u.pos===p.pos?j:-1).filter(j=>j>=0);
   const count=together.length,slot=together.indexOf(i);
   let [x,z]=at(p.pos),y=.466,scale=count===1?1:count===2?.884:count===3?.675:.56;
   if(moving&&i===motion.i){
    const f=dist%1,[nx,nz]=at(current+1);
    x=cx+(nx-cx)*f;z=cz+(nz-cz)*f;y+=sin(f*PI)*1.35;scale=1;
   }else if(count>1){
    const cols=count===4?2:min(3,count);
    x+=((slot%cols)-(cols-1)/2)*(2.8/cols);
    z+=Math.floor(slot/cols)*1.09-(count>3?.38:0);
   }
   if(state.lots[p.pos].owner>=0&&(!moving||i!==motion.i)){
    // Keep owned buildings visible behind visitors and the edge clear.
    if(count===1){x+=.63;scale=.83;}
    z+=count<4?.71:.31;
   }
   base.position.set(x,y,z);
   base.scale.setScalar(scale);head.rotation.y=.16*sin(t*2+i);
   if(i===active){pointer.position.set(x,y+scale*2.88+.09*sin(t*5),z);pointer.rotation.y=t*2.1;}
  }
  pointer.visible=state.phase!=='over';
  sparks.visible=false;
  if(pop){
   const e=(ms-pop.start)*speed/930;
   const pad=pads[pop.id];if(pad.building)pad.building.scale.multiplyScalar(e>=1?1:min(1,e*4)+.21*sin(PI*4*e)*(1-e));
   if(e>=1)pop=null;
   else{
    const [x,z]=at(pop.id);sparks.visible=true;
    for(let j=0;j<32;j++){
     const r=e*(.66+j%4*.45);tmp.position.set(x+cos(j*2.4)*r,.63+sin(PI*e)*(1.7+j%7*.44),z+sin(j*2.4)*r);
     tmp.rotation.set(e*12+j,j,e*17);tmp.scale.setScalar(1-e*.7);tmp.updateMatrix();sparks.setMatrixAt(j,tmp.matrix);
    }sparks.instanceMatrix.needsUpdate=true;
   }
  }
  renderer.render(scene,camera);
 }
 function view(action){
  if(action==='reset'){zoom=1;dx=dz=0;}
  if(action==='tilt')tilt=tilt>1.2?.83:tilt<.94?1.055:1.41;
  if(action==='in'||action==='out')zoom=min(2.1,max(1,zoom*(action==='in'?1.25:.8)));
  if(zoom<=1.001){dx=dz=0;zoom=1;}resize();
 }
 const ray=new T.Raycaster();
 canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag={x:e.clientX,y:e.clientY,dx,dz};};
 canvas.onpointermove=e=>{
  if(!drag||zoom<=1)return;
  const scale=2*camera.top/canvas.clientHeight,cap=15*(1-1/zoom);
  dx=min(cap,max(-cap,drag.dx+(drag.x-e.clientX)*scale));
  dz=min(cap,max(-cap,drag.dz+(drag.y-e.clientY)*scale/sin(tilt)));resize();
 };
 canvas.onpointerup=e=>{
  const d=drag;drag=null;if(!d||Math.hypot(d.x-e.clientX,d.y-e.clientY)>8)return;
  const b=canvas.getBoundingClientRect();
  ray.setFromCamera({x:(e.clientX-b.left)*2/b.width-1,y:1-(e.clientY-b.top)*2/b.height},camera);
  const hit=ray.intersectObjects(pads.map(x=>x.top),false)[0];
  if(hit)select(hit.object.userData.id);
 };
 canvas.onpointercancel=()=>drag=null;
 canvas.onwheel=e=>{e.preventDefault();view(e.deltaY<0?'in':'out');};
 return {set,frame,resize,view};
}

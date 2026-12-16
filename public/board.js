import * as T from './three.js';
import {tilesFor,rent,actor} from './rules.js';
import {colors} from './table.js';
import {group,box,orb,cyl,geo,gold,bevel,piece,dice,house} from './models.js';
import {createCity} from './city.js';
const {PI,sin,cos,min,max}=Math;
const V=(...x)=>new T.Vector3(...x);
import {tileTexture,marquetry} from './gilt.js';

// Four 3×3 corner plazas surround the same 21×21 harbour on both routes.
// Adjacent spaces divide the remaining side length evenly and face the player.
function layout(count){
 const length=count/4,spacing=21/(length-1);
 return Array.from({length:count},(_,id)=>{
  const i=id%length,side=Math.floor(id/length);
  const k=i?10.5-spacing*(i-.5):12;
  const [x,z]=[[k,12],[-12,k],[-k,-12],[12,-k]][side];
  const shape=!i||count===32?'square':side%2?'wide':'tall';
  return {x,z,shape,w:shape==='tall'?spacing:3,d:shape==='wide'?spacing:3};
 });
}
function playerFor(s){return s.phase==='over'?s.ranking[0]:actor(s);}
function ocean(scene){
 const shader=new T.ShaderMaterial({
  uniforms:{t:{value:0},night:{value:0}},
  vertexShader:'varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`uniform float t,night;varying vec2 p;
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
 marquetry(scene);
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
 let pads=[];
 function rebuild(tiles){
  // Mesh templates in models.js are shared. Release only board-specific
  // textures, top planes and materials when loading an older save.
  for(const p of pads){
   scene.remove(p.root);p.top.geometry.dispose();p.top.material.dispose();p.dispose();
  }
  const positions=layout(tiles.length);
  pads=tiles.map((t,id)=>{
   const rect=positions[id],{x,z,w,d,shape}=rect;
   const root=group(scene,x,.244,z),{tex,paint,dispose}=tileTexture(t,shape);
   root.userData.id=id;
   const inset=shape==='square'?.083:.048;
   geo(root,bevel(w-inset,.41,d-inset,shape==='square'?.107:.067,4),0xf6b552,0,0,0);
   const top=geo(root,new T.PlaneGeometry(w-inset-.018,d-inset-.018),new T.MeshBasicMaterial({map:tex}),0,.211,0);
   top.rotation.x=-PI/2;top.castShadow=false;top.userData.id=id;
   return {...rect,root,top,paint,dispose,stamp:'',building:null};
  });
 }
 const rings=group(scene);
 const halo=new T.MeshBasicMaterial({color:0xffe47b});
 for(const v of [-1,1]){
  box(rings,halo,v*1.42,.03,0,.104,.07,2.93);box(rings,halo,0,.03,v*1.42,2.93,.07,.104);
 }
 const tokens=colors.map((_,i)=>piece(scene,i)),rollDice=dice(scene);
 // A luminous plinth marks the active merchant even when several pieces
 // share a lot. Keeping it low leaves hats and adjacent labels unobstructed.
 const pointer=group(scene);
 for(const [r,h,c] of [[.755,.078,0x913e14],[.762,.058,0xffdb57],[.705,.022,0xfff7c8]]){
  const ring=geo(pointer,new T.TorusGeometry(r,h,7,44),new T.MeshBasicMaterial({color:c}),0,r===.755?.086:.15,0);
  ring.rotation.x=-PI/2;ring.castShadow=false;
 }
 // A brass compass needle points from the bay to the active tile,
 // away from the printed price and from the merchant's face.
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
 let zoom=1,tilt=1.055,dx=0,dz=0,drag,follow=false,overview=0;
 const contacts=new Map();
 const size={w:1,h:1};
 function cameraView(){
   const {w,h}=size;
   const mid=zoom-(zoom-1)*overview;
   const half=max(14.49*h/w,14.86*sin(tilt)+.59)/mid;
   Object.assign(camera,{left:-half*w/h,right:half*w/h,top:half,bottom:-half});
   if(follow&&state&&zoom>1){
    const p=pads[motion?.focusFrom?motion.from:state.players[playerFor(state)].pos];
    // Keep context on both sides of the current turn at edge positions.
    const X=max(0,14.46-half*w/h*.62),Z=max(0,14.46-half*.62/sin(tilt));
    dx=min(X,max(-X,p.x));dz=min(Z,max(-Z,p.z-.42));
   }
   const x=dx*(1-overview),z=dz*(1-overview);
   camera.position.set(x,61*sin(tilt),61*cos(tilt)+z);
   camera.lookAt(x,0,z);camera.updateProjectionMatrix();camera.updateMatrixWorld();
 }
 const resize=()=>{
  const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
  if(size.w!==w||size.h!==h){
   size.w=w;size.h=h;
   renderer.setPixelRatio(min(small?2.6:2,devicePixelRatio,2020/w,2020/h));
   renderer.setSize(w,h,false);
  }
  cameraView();
 };
 new ResizeObserver(resize).observe(canvas);resize();
 function set(s,action,rate,nightMode){
  const changed=pads.length!==s.lots.length;
  if(changed){
   rebuild(tilesFor(s));pop=null;drag=null;contacts.clear();
   dx=dz=overview=0;zoom=1;follow=false;
  }
  if(state&&zoom>1&&playerFor(state)!==playerFor(s))follow=true;
  state=s;speed=rate||1;targetNight=nightMode?1:0;
  const now=performance.now();
  motion=action?.a==='roll'&&s.move?{...s.move,start:now,focusFrom:true}:null;lastStep=0;
  if(motion){play('roll');follow=zoom>1;}
  else overview=0;
  cameraView();
  if(['buy','upgrade','accept','sell','spin','invest','divest'].includes(action?.a)){
   pop={start:now,id:['sell','upgrade'].includes(action.a)?action.k:s.players[action.i].pos};
  }
  pads.forEach((pad,id)=>{
   const {owner,level}=s.lots[id],cost=owner>=0?rent(s,id):0;
   const single=pad.shape!=='square'&&s.players.filter(p=>!p.out&&p.pos===id).length===1;
   const stamp=[owner,level,cost,single].join('.');
   if(pad.stamp===stamp)return;
   pad.stamp=stamp;pad.single=single;pad.paint(owner,level,cost,single);
   if(pad.owner!==owner||pad.level!==level){
    if(pad.building)pad.root.remove(pad.building);
    pad.building=owner<0?null:house(pad.root,owner,level);
    pad.owner=owner;pad.level=level;
   }
   if(pad.building){
    const wide=pad.shape==='wide',tall=pad.shape==='tall';
    pad.houseScale=single?(wide?.433:.412):wide?.562:tall?.643:1;
    pad.building.position.set(wide?(single?-1.009:-.84):single?-.347:0,.233,wide?.134:tall?(single?-.713:-.701):-.55);
   }
  });
 }
 function frame(ms){
  if(!state||document.hidden)return;
  const dt=min(.12,(ms-last)/1000);last=ms;const t=ms*.001;
  night+=(targetNight-night)*(1-Math.exp(-dt*2));
  hemi.color.setHex(0xfffdfa).lerp(new T.Color(0xabc6ff),night);hemi.intensity=1.69-.64*night;
  sun.color.setHex(0xffefdb).lerp(new T.Color(0x89abff),night);sun.intensity=2.06-.93*night;
  tickCity(t,night,{round:state.round,festival:state.round%5===0});tickSea(t,night);
  const elevation=min(1,Math.tan(tilt)*.42);
  for(const pad of pads)if(pad.building){
   const k=pad.houseScale;
   pad.building.scale.set(k,elevation*k*.945,k*.81);
  }
  const active=playerFor(state);
  const tt=motion?(ms-motion.start)*speed/1000:-1;
  // During a throw, show the dice and the travelled route. Resume the
  // inspection zoom on the destination without desynchronising its button.
  const end=.96+(motion?.steps||0)*.116;
  const wideView=motion&&zoom>1?min(1,max(0,tt/.184),max(0,(end+.287-tt)/.287)):0;
  if(motion)motion.focusFrom=tt<.96;
  if(wideView!==overview){overview=wideView;cameraView();}
  rollDice(state.dice,tt);
  const dist=motion?min(motion.steps,max(0,(tt-.96)/.116)):0;
  const moving=motion&&dist<motion.steps;
  if(motion&&Math.floor(dist)>lastStep){lastStep=Math.floor(dist);play(moving?'step':'land');}
  const current=moving?(motion.from+Math.floor(dist))%pads.length:state.players[active].pos;
  const {x:cx,z:cz,w,d}=pads[current];
  rings.scale.set(w/3,1,d/3);rings.position.set(cx,.472+sin(t*5)*.017,cz);
  rings.userData.id=current;pointer.userData.id=beacon.userData.id=current;
  const ax=Math.abs(cx)===12?Math.sign(cx):0,az=Math.abs(cz)===12?Math.sign(cz):0;
  const reach=2.083+.122*sin(t*5.6);
  beacon.position.set(cx-ax*reach,6.455,cz-az*reach+6/Math.tan(tilt));
  beacon.rotation.set(-tilt,0,-Math.atan2(ax,-az));
  beacon.visible=state.phase!=='over'&&!moving;
  for(let i=0;i<6;i++){
   const {base,head}=tokens[i],p=state.players[i];base.visible=!!p&&!p.out;
   if(!base.visible)continue;
   const together=state.players.map((u,j)=>!u.out&&u.pos===p.pos&&!(moving&&motion.i===j)?j:-1).filter(j=>j>=0);
   const count=together.length,slot=together.indexOf(i),pad=pads[p.pos],occupied=!!pad.building;
   let {x,z}=pad,y=.466,scale=1;
   base.userData.id=p.pos;
   if(moving&&i===motion.i){
    const f=dist%1,next=pads[(current+1)%pads.length];
    x=cx+(next.x-cx)*f;z=cz+(next.z-cz)*f;
    y+=sin(f*PI)*1.35;scale=pads.length===32?1:.839;
    base.userData.id=f<.5?current:(current+1)%pads.length;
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
    if(count===1&&occupied&&!wide)x+=.423;
    if(pad.shape==='square'&&!occupied&&count>=4)z-=.193;
   }
   base.position.set(x,y,z);
   base.scale.setScalar(scale);head.rotation.y=.16*sin(t*2+i);
   if(i===active){pointer.position.set(x,y,z);pointer.scale.setScalar(scale*(1.042+.068*sin(t*5)));}
  }
  pointer.visible=state.phase!=='over';
  sparks.visible=false;
  if(pop){
   const e=(ms-pop.start)*speed/930;
   const pad=pads[pop.id];if(pad?.building)pad.building.scale.multiplyScalar(e>=1?1:min(1,e*4)+.21*sin(PI*4*e)*(1-e));
   if(!pad||e>=1)pop=null;
   else{
    const {x,z}=pad;sparks.visible=true;
    for(let j=0;j<32;j++){
     const r=e*(.66+j%4*.45);tmp.position.set(x+cos(j*2.4)*r,.63+sin(PI*e)*(1.7+j%7*.44),z+sin(j*2.4)*r);
     tmp.rotation.set(e*12+j,j,e*17);tmp.scale.setScalar(1-e*.7);tmp.updateMatrix();sparks.setMatrixAt(j,tmp.matrix);
    }sparks.instanceMatrix.needsUpdate=true;
   }
  }
  renderer.render(scene,camera);
 }
 const bound=(x)=>min(13.25,max(-13.25,x));
 function adjust(next){
  zoom=min(3.7,max(1,next));
  if(zoom<=1.012){dx=dz=0;zoom=1;follow=false;}
  cameraView();return zoom;
 }
 function view(action){
  if(action==='reset')adjust(1);
  if(action==='tilt'){tilt=tilt>1.2?.83:tilt<.94?1.055:1.41;cameraView();}
  if(action==='in'||action==='out'){
   follow=true;
   adjust(action==='in'?(zoom>1?zoom*1.25:pads.length===56?2.27:1.745):zoom*.8);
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
  const hit=ray.intersectObjects(objects,true)[0];
  if(hit){
   for(let m=hit.object;m;m=m.parent){
    if(m.userData.id!=null)return select(m.userData.id);
   }
  }
  // A tap on a narrow brass separator goes to the closer adjacent deed.
  const p=ray.ray.intersectPlane(new T.Plane(V(0,1,0),-.455),V());
  if(!p)return;
  const id=pads.findIndex(q=>Math.abs(q.x-p.x)<=q.w*.5&&Math.abs(q.z-p.z)<=q.d*.5);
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
  drag.moved=true;follow=false;
  const b=canvas.getBoundingClientRect();
  const next=drag.span?min(3.7,max(1,drag.zoom*p.span/drag.span)):zoom;
  const scale=drag.scale*drag.zoom/next;
  dx=bound(drag.dx+(drag.x-b.left-b.width*.5)*drag.scale-(p.x-b.left-b.width*.5)*scale);
  dz=bound(drag.dz+((drag.y-b.top-b.height*.5)*drag.scale-(p.y-b.top-b.height*.5)*scale)/sin(tilt));
  adjust(next);
 };
 canvas.onpointerup=e=>{
  const d=drag;if(!contacts.delete(e.pointerId))return;
  begin(true);
  if(d&&!d.moved&&Math.hypot(d.x-e.clientX,d.y-e.clientY)<=8)pick(e.clientX,e.clientY);
 };
 canvas.onpointercancel=canvas.onlostpointercapture=e=>{if(contacts.delete(e.pointerId))begin(true);};
 canvas.onwheel=e=>{
  e.preventDefault();follow=false;
  const b=canvas.getBoundingClientRect(),before=camera.top*2/size.h;
  adjust(zoom*(e.deltaY<0?1.25:.8));
  if(zoom>1){
   const diff=before-camera.top*2/size.h;
   dx=bound(dx+(e.clientX-b.left-b.width*.5)*diff);
   dz=bound(dz+(e.clientY-b.top-b.height*.5)*diff/sin(tilt));
   cameraView();
  }
 };
 return {set,frame,resize,view};
}

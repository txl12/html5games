import * as T from './three.js';
import {piece,house} from './models.js';

// A single transparent display case is reused between character selection
// and the three levels of the property preview. No WebGL context per card.
let renderer,world,cam,active,frameId,previous=0;
function build(){
 renderer=new T.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'});
 renderer.setPixelRatio(Math.min(devicePixelRatio,2));
 renderer.setClearColor(0,0);
 world=new T.Scene();cam=new T.OrthographicCamera(-2,2,2,-2,.1,40);
 const sky=new T.HemisphereLight(0xfffded,0xe1d7ee,1.86);
 const key=new T.DirectionalLight(0xfff3d5,2.03);key.position.set(-3,7,4);
 const rim=new T.DirectionalLight(0xffce86,2.1);rim.position.set(1,3,-4);
 world.add(key,rim,sky);
 renderer.domElement.setAttribute('aria-hidden','true');
}
export function mountCase(container,{model=0,seat=0,tile,level=1}){
 if(!container?.isConnected)return;
 if(!renderer)build();
 cancelAnimationFrame(frameId);
 if(active)world.remove(active);
 active=new T.Group();world.add(active);
 let footprint,buildingHeight,aim;
 if(tile){
  const building=house(active,seat,level,tile);
  const box=new T.Box3().setFromObject(building),size=box.getSize(new T.Vector3());
  // Bound the footprint over the entire rotation, including chimneys and eaves.
  footprint=Math.hypot(size.x,size.z);buildingHeight=size.y;
  aim=box.min.y+buildingHeight/2;
 }else piece(active,model,seat);
 container.replaceChildren(renderer.domElement);
 const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
 let width=0,height=0;
 function draw(t){
  if(!container.isConnected||!container.contains(renderer.domElement))return;
  frameId=requestAnimationFrame(draw);
  const w=container.clientWidth,h=container.clientHeight;if(!w||!h||document.hidden)return;
  if(w!==width||h!==height){
   width=w;height=h;renderer.setSize(w,h,false);
   const aspect=w/h;
   const y=tile ? .547*Math.max(footprint/aspect,buildingHeight*.895+footprint*.448) : 1.67*Math.max(1,1/aspect);
   const x=y*aspect;
   Object.assign(cam,{left:-x,right:x,top:y,bottom:-y});
   cam.position.set(0,tile?aim+4.5:8,tile?9:6);
   cam.lookAt(0,tile?aim:1.12,tile?0:-.13);cam.updateProjectionMatrix();
  }else if(t-previous<45||reduce)return;
  previous=t;
  active.rotation.y=tile?-.43+Math.sin(t*.00062)*.39:Math.sin(t*.00098)*.42;
  renderer.render(world,cam);
 }
 draw(performance.now());
}

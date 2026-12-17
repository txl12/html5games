import * as T from './three.js';

// The frame projects each corner onto the camera's horizontal and vertical
// axes. A little extra headroom keeps even a high hotel on a bridge in frame.
export function mapExtent(halfX,halfZ,yaw,pitch,ratio){
 const s=Math.abs(Math.sin(yaw)),c=Math.abs(Math.cos(yaw));
 return Math.max((halfX*c+halfZ*s)*ratio,
  (halfX*s+halfZ*c)*Math.sin(pitch)+5.75*Math.cos(pitch)+.39);
}

// The normal print is opaque. The second copy passes the depth test only
// underneath a closer object. Tint the lettering, not the whole card, so a
// high building retains its roof, windows, lighting and silhouette.
export function readableCaption(top){
 const mat=new T.MeshBasicMaterial({
  map:top.material.map,transparent:true,opacity:.64,
  depthWrite:false,depthFunc:T.GreaterDepth,
  polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-3
 });
 mat.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
   if(vMapUv.y>.548||vMapUv.y<.04||abs(vMapUv.x-.5)>.463)discard;
   #include <map_fragment>
   // Light letterforms have a different reflectance from the dark enamel.
   float inkLuma=dot(diffuseColor.rgb,vec3(.21,.72,.07));
   diffuseColor.a=mix(diffuseColor.a,.987,smoothstep(.33,.74,inkLuma));
   diffuseColor.a*=smoothstep(.04,.069,vMapUv.y)*(1.-smoothstep(.508,.548,vMapUv.y));
  `);
 };
 const label=new T.Mesh(top.geometry,mat);
 label.raycast=()=>{};
 label.renderOrder=4;
 top.add(label);
 return label;
}

// Shift only the depth used by the main camera. Keeping real world-space
// positions avoids detaching shadows and preserves geometric picking.
const inFront=new WeakMap();
export function foreground(root,order=7){
 root.traverse(object=>{
  if(!object.isMesh)return;
  object.renderOrder=order;
  const source=object.material;
  if(!inFront.has(source)){
   const material=source.clone();
   material.transparent=true;
   material.depthWrite=true;
   material.onBeforeCompile=function(shader,renderer){
    source.onBeforeCompile.call(this,shader,renderer);
    shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',
     '#include <project_vertex>\n gl_Position.z-=.105*gl_Position.w;');
   };
   material.customProgramCacheKey=()=>source.customProgramCacheKey()+'-foreground';
   inFront.set(source,material);
  }
  object.material=inFront.get(source);
 });
}

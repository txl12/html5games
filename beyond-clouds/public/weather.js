import * as T from './three.js';
import {clamp} from './voyage.js';

const {sin,cos,PI}=Math;
let seed=31821;
const rand=()=>((seed=Math.imul(seed,48271)>>>0)/4294967296);
const V=(...v)=>new T.Vector3(...v),C=c=>new T.Color(c);
function noise(){
 const p=new Uint8Array(256*256*4);
 for(let i=0;i<p.length;i++)p[i]=rand()*256;
 const v=new T.DataTexture(p,256,256,T.RGBAFormat);
 v.wrapS=v.wrapT=T.RepeatWrapping;v.minFilter=v.magFilter=T.LinearFilter;v.needsUpdate=true;
 return v;
}
// A bank of overlapping ellipsoids, baked to a soft height / lighting atlas.
// This keeps the near cloud layers affordable on tiled mobile GPUs.
function cloudMap(){
 const w=256,h=144,buf=new Float32Array(w*h),p=new Uint8Array(w*h*4);
 const splat=(x,y,rx,ry,deep)=>{
  for(let j=Math.max(0,Math.floor(y-ry));j<Math.min(h,y+ry+1);j++){
   for(let i=Math.max(0,Math.floor(x-rx));i<Math.min(w,x+rx+1);i++){
    const d=1-((i-x)/rx)**2-((j-y)/ry)**2;
    if(d<=0)continue;
    const k=i+j*w;
    const a=buf[k],b=Math.sqrt(d)*deep;
    buf[k]=Math.max(a,b)+Math.max(0,5-Math.abs(a-b))**2*.05;
   }
  }
 };
 for(let i=0;i<75;i++){
  const x=41+rand()*173,f=1-((x-129)/104)**2;
  const r=8+rand()*29;
  splat(x,41+f*rand()*49,r,r*(.4+rand()*.47),r*.9);
 }
 for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
  const i=y*w+x,k=i*4,f=buf[i];
  p[k]=clamp(130+(buf[i-w]-buf[i+w])*20+(buf[i-1]-buf[i+1])*11+(y-60)*.9,0,255);
  p[k+1]=clamp(f*8,0,255);
  p[k+2]=clamp(255-Math.abs(f-7)*12,0,255);
  p[k+3]=clamp(f*13.5,0,255)*clamp((y-5)/28,0,1);
 }
 const tex=new T.DataTexture(p,w,h,T.RGBAFormat);
 tex.generateMipmaps=true;tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipMapLinearFilter;tex.needsUpdate=true;return tex;
}
export function makeWeather(scene,low){
 seed=31821;
 const uni={n:{value:noise()},sun:{value:V(1,1,0)},day:{value:1},dusk:{value:0},time:{value:0},storm:{value:0},
  horizon:{value:C('#f1e0c2')},high:{value:C('#087bc8')},rim:{value:C('#fff2bc')},shade:{value:C('#8da6de')}};
 const sphere=new T.Mesh(new T.SphereGeometry(4150,48,24),new T.ShaderMaterial({
  uniforms:uni,side:T.BackSide,depthWrite:false,
  vertexShader:`varying vec3 dir;
   void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec3 dir;
  uniform sampler2D n;
  uniform vec3 sun,high,horizon,rim,shade;
  uniform float time,day,dusk,storm;
  float fb(vec2 p){
    return dot(vec4(texture2D(n,p*.061).x,texture2D(n,p*.15).y,texture2D(n,p*.33).z,texture2D(n,p*.77).w),vec4(.52,.27,.14,.07));
  }
  void main(){
   vec3 v=normalize(dir);
   float q=dot(v,sun);
   float vis=1.-storm*.9;
   vec3 col=mix(horizon,high,pow(smoothstep(.004,.93,v.y),.35));
   float glow=max(0.,q);
   if(v.y>0.){
    vec2 uv=v.xz/(v.y+.085);
    vec2 streak=uv*vec2(.044,.13)+vec2(.001*time,0.);
    float f=fb(streak+texture2D(n,uv*.003).xy*.023);
    col=mix(col,rim,smoothstep(.53,.85,f)*.49*smoothstep(.05,.21,v.y));
    if(day<.98){
     vec2 st=vec2(atan(v.z,v.x),asin(v.y));
     vec2 g=st*133.;
     vec4 ns=texture2D(n,(floor(g)+.5)/256.);
     float stars=smoothstep(.944,1.,ns.b)*(1.-smoothstep(0.,.12,length(fract(g)-ns.xy)));
     float band=1.-smoothstep(.0,.52,abs(v.y-.44+.25*v.x));
     col+=(1.-day)*vis*(stars*(.9+.33*cos(ns.r*80.+time*2.))+vec3(.12,.06,.21)*band*f*f);
     float aur=fract(v.x*.38+v.z*.32+.5);
     float stripe=.24+.16*sin(aur*6.+time*.11)+.07*cos(aur*16.-time*.2);
     col+=vec3(.02,.36,.31)*(1.-day)*vis*exp(-abs(v.y-stripe)*10.)*texture2D(n,vec2(aur*.15,time*.0004)).r;
     col=mix(col,vec3(.9,.95,1.),smoothstep(.9986,.99895,-q)*(1.-day)*vis);
    }
   }else{
    vec2 uv=v.xz/(abs(v.y)+.035);
    float f=fb(uv*.14+time*.0002);
    col=mix(horizon,mix(shade,rim,smoothstep(.24,.79,f)),smoothstep(.0,.35,-v.y)*.93);
   }
   col=mix(horizon,col,smoothstep(0.,.066,abs(v.y)));
   col+=vec3(1.,.51,.14)*vis*(day*.25+dusk)*(.58*pow(glow,9.)+.76*pow(glow,70.)+1.25*pow(glow,520.));
   col=mix(col,vec3(1.6,1.4,.9),smoothstep(.9991,.9994,q)*vis*day);
   gl_FragColor=vec4(col,1.);
   #include <colorspace_fragment>
  }`
 }));
 sphere.renderOrder=-1000;scene.add(sphere);
 const cloudMat=new T.ShaderMaterial({
  uniforms:{...uni,billow:{value:cloudMap()}},transparent:true,depthWrite:false,
  vertexShader:`varying vec2 vUv;varying float a;varying float shift;varying float sunward;
   uniform vec3 sun;
   void main(){vec4 data=instanceMatrix[3];vec4 p=viewMatrix*vec4(data.xyz,1.);
    vUv=uv;shift=instanceMatrix[0].y;
    vec2 size=vec2(instanceMatrix[0].x,instanceMatrix[1].y);
    float d=length(p.xyz);a=smoothstep(18.,130.,d)*(1.-smoothstep(950.,2580.,d));
    sunward=pow(max(0.,dot(normalize(data.xyz-cameraPosition),sun)),6.);
    p.xy+=position.xy*size;
    gl_Position=a<.005?vec4(2.,2.,2.,1.):projectionMatrix*p;
   }`,
  fragmentShader:`varying vec2 vUv;varying float a,shift,sunward;
    uniform vec3 rim,shade;uniform float time,storm,day;
    uniform sampler2D billow,n;
    void main(){
     vec2 uv=vUv;uv.x+=sin(shift+time*.036)*.026;
     vec2 p=uv*.08+shift;
     vec2 f=texture2D(n,p*.44+vec2(time*.00021,0.)).xy-.5;
     vec2 j=texture2D(n,p*1.73).xy-.5;
     vec4 c=texture2D(billow,uv+f*.065+j*.018);
     if(c.a<.024)discard;
     float light=smoothstep(.03,.98,c.r*.61+uv.y*.59+f.x*.14+j.x*.09);
     vec3 col=mix(shade,rim,light);
     col+=vec3(1.,.64,.3)*sunward*c.b*day*(1.-storm)*(.36+uv.y*.65);
     gl_FragColor=vec4(col,c.a*a*.96);
     #include <colorspace_fragment>
    }`
 });
 const clouds=new T.InstancedMesh(new T.PlaneGeometry(1,1),cloudMat,low?280:525);
 const m=new T.Matrix4();
 for(let i=0;i<clouds.count;i++){
  const high=i%6===0,w=250+rand()*720;
  m.makeScale(w,w*(.28+rand()*.24),1);
  m.elements[1]=rand()*60;
  m.setPosition((rand()-.5)*5750,high?328+rand()*510:-123+rand()*102,(rand()-.5)*5750);
  clouds.setMatrixAt(i,m);
 }
 clouds.frustumCulled=false;clouds.renderOrder=-900;scene.add(clouds);
 const hemi=new T.HemisphereLight(0xfff8eb,0xad916d,1.65),light=new T.DirectionalLight(0xffefd6,2.2);
 light.castShadow=true;
 Object.assign(light.shadow.camera,{left:-44,right:44,bottom:-44,top:44,near:1,far:450});
 light.shadow.camera.updateProjectionMatrix();light.shadow.mapSize.setScalar(low?1024:2048);light.shadow.bias=-.00024;light.shadow.normalBias=.038;
 const edge=new T.DirectionalLight(0xc6e6ff,.8);edge.position.set(-25,20,50);
 scene.add(hemi,light,light.target,edge);
 scene.fog=new T.FogExp2(0xffedd5,.00102);
 const particles=new T.BufferGeometry(),points=new Float32Array((low?480:1100)*3);
 for(let i=0;i<points.length;i++)points[i]=rand();
 particles.setAttribute('position',new T.BufferAttribute(points,3));
 const rain=new T.Points(particles,new T.ShaderMaterial({
  transparent:true,depthWrite:false,
  uniforms:{t:{value:0},type:{value:0},near:{value:0},night:{value:0}},
  vertexShader:`uniform float t,type,near; varying float op;
   void main(){
    float r=step(1.5,type);
    float snow=step(3.5,type);
    vec3 p=position+vec3(t*.010+sin(t+position.z*40.)*.013,-t*mix(.018,.66,r-snow*.91),t*.002);
    vec3 v=(fract(p)-.5)*vec3(64.,40.,64.);
    vec4 q=viewMatrix*vec4(v+cameraPosition,1.);
    op=(1.-smoothstep(17.,32.,length(v)))*mix(.38,.85,r);
    gl_Position=projectionMatrix*q;
    gl_PointSize=clamp(mix(27.,125.,r-snow*.84)/max(1.,-q.z),1.,24.);
   }`,
  fragmentShader:`uniform float type,night;varying float op;
   void main(){
    vec2 q=gl_PointCoord-.5;
    vec3 col=mix(vec3(1.,.89,.57),vec3(1.,1.,.56),night);
    if(type>1.5){col=vec3(.88,.94,1.);if(type<3.5)q.x=(q.x+.17*q.y)*8.;}
    gl_FragColor=vec4(col,op*(1.-smoothstep(.1,.48,length(q))));
   }`
 }));
 rain.frustumCulled=false;rain.renderOrder=55;scene.add(rain);
 const birds=new T.InstancedMesh(new T.ConeGeometry(1,1,3),new T.MeshBasicMaterial({color:0x364761}),36);
 birds.frustumCulled=false;scene.add(birds);
 const tmp=new T.Object3D();
 let flash=0,overcast=0,flashed=-1;
 return function update(cam,focus,t,hour,weather,snow){
  const angle=(hour-6)*PI/12,alt=sin(angle);
  const day=clamp(alt*3+.6,0,1),dusk=Math.pow(1-Math.min(1,Math.abs(alt)),2.7);
  const cloud=[0,.3,.74,1][weather]||0;
  overcast+=(cloud-overcast)*.035;
  const dark=overcast;
  const bolt=weather===3&&Math.floor(t*4)%42===5;
  flash=bolt?.55:flash*.82;
  uni.time.value=t;uni.day.value=day;uni.dusk.value=dusk;uni.storm.value=dark;
  const sun=uni.sun.value.set(-cos(angle)*.58,alt,-.94).normalize();
  uni.high.value.set('#071537').lerp(C('#167ac6'),day).lerp(C('#7461a5'),dusk*.53).lerp(C('#233548'),dark*.8);
  uni.horizon.value.set('#384a87').lerp(C('#cdefff'),day).lerp(C('#ffbb83'),dusk).lerp(C('#647990'),dark*.85).addScalar(flash);
  uni.rim.value.set('#7084c2').lerp(C('#fffdfa'),day).lerp(C('#ffcf9e'),dusk).lerp(C('#8b9cb0'),dark*.85);
  uni.shade.value.set('#1a2655').lerp(C('#98bde6'),day).lerp(C('#ac7c9d'),dusk).lerp(C('#374065'),dark*.94);
  sphere.position.copy(cam.position);
  scene.fog.color.copy(uni.horizon.value);
  scene.fog.density=.00078+dark*.00069;
  light.position.copy(sun).multiplyScalar(160*(day>.32?1:-1));light.position.y=Math.max(40,light.position.y);light.position.add(focus);
  light.target.position.copy(focus);
  light.color.set('#91b7ff').lerp(C('#ffeccf'),day).lerp(C('#ffb352'),dusk*.68);
  light.intensity=(.67+day*1.62)*(1-dark*.72)+flash*4;
  hemi.color.set('#8497e0').lerp(C('#fff9f0'),day);hemi.groundColor.set('#79699e').lerp(C('#b1a28c'),day);
  hemi.intensity=(.96+day*.69)*(1-.3*dark)+flash;
  edge.intensity=.24+.52*day;
  const u=rain.material.uniforms;u.t.value=t;u.type.value=snow?4:weather;u.night.value=1-day;
  for(let i=0;i<18;i++){
   const t1=t*.082+i*.12,a=Math.floor(i/6)*2.1;
   for(let side=0;side<2;side++){
    const sign=side*2-1;
    tmp.position.set(80*cos(t1+a)+i*3+sign*.9,190+20*sin(t1)+i*2,-70+80*sin(t1+a)+i*3);
    tmp.rotation.set(0,0,PI/2+sign*.48*sin(t*4+i));
    tmp.scale.set(.36,2.7,.4);tmp.updateMatrix();birds.setMatrixAt(2*i+side,tmp.matrix);
   }
  }
  birds.instanceMatrix.needsUpdate=true;
  const thunder=bolt&&flashed!==Math.floor(t);
  if(thunder)flashed=Math.floor(t);
  return {night:1-day,thunder,wind:.8+2*dark};
 };
}

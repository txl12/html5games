import * as T from './three.js';

// One mesh per moving part. The sea uses distance to real quay outlines,
// avoiding a baked illustration that would break when the camera tilts.
const {sin,cos,sqrt,min,max,hypot,PI}=Math,tau=PI*2;
const ivory=0xfff4d8,white=0xfffff6,brass=0xf8ac2c,brick=0xe55128,red=0xe03331,
  ink=0x213951,wood=0xb16035,glass=0x24708b,quay=0xffda98,sea=0x009eaa,
  green=0x249545,slate=0x5f6976,leaf=0x98cf39,peach=0xff9b64;
const pebble=new T.IcosahedronGeometry(1,0).attributes.position.array;
const hues=new Map();
function tint(f){
 if(!hues.has(f))hues.set(f,new T.Color(f));
 return hues.get(f);
}
class Model {
 constructor(){
  this.points=[];this.colors=[];this.indices=[];this.lights=[];
  this.tx=[0,0,0,1,0,1];
 }
 place(x,y,z,yaw,s,fn){
  const save=this.tx,[X,Y,Z,c,a,h]=save;
  this.tx=[X+x*c+z*a,Y+y*h,Z-x*a+z*c,s*(c*cos(yaw)-a*sin(yaw)),s*(a*cos(yaw)+c*sin(yaw)),h*s];
  fn();this.tx=save;
 }
 pt(x,y,z,f,lit,k=1){
  const [X,Y,Z,c,a,h]=this.tx,v=tint(f);
  this.points.push(X+x*c+z*a,Y+h*y,Z-x*a+z*c);
  this.colors.push(v.r*k,v.g*k,v.b*k);
  this.lights.push(lit||0);
 }
 face(f,a,b,c,d,lit){
  let i=this.lights.length;
  this.pt(...a,f,lit);this.pt(...b,f,lit);this.pt(...c,f,lit);
  this.indices.push(i,i+1,i+2);
  if(d){this.pt(...d,f,lit);this.indices.push(i,i+2,i+3);}
 }
 box(x,y,z,w,h,d,f,lit){
  const a=x-w*.5,b=x+w*.5,l=z-d*.5,r=z+d*.5,t=y+h*.5,u=y-h*.5;
  this.face(f,[a,u,r],[b,u,r],[b,t,r],[a,t,r],lit);
  this.face(f,[b,u,l],[a,u,l],[a,t,l],[b,t,l],lit);
  this.face(f,[b,u,r],[b,u,l],[b,t,l],[b,t,r],lit);
  this.face(f,[a,u,l],[a,u,r],[a,t,r],[a,t,l],lit);
  this.face(f,[a,t,r],[b,t,r],[b,t,l],[a,t,l],lit);
  this.face(f,[a,u,l],[b,u,l],[b,u,r],[a,u,r],lit);
 }
 rod(a,b,r,f,lit){
  let x=b[0]-a[0],z=b[2]-a[2],y=b[1]-a[1],d=hypot(x,z);
  if(d<.0001)return this.box(a[0],(a[1]+b[1])*.5,a[2],r,Math.abs(y),r,f,lit);
  let h=.5*r/d,k=h/hypot(d,y);
  const corners=p=>[[-1,1],[1,1],[1,-1],[-1,-1]].map(([i,j])=>[p[0]-z*h*i-x*y*k*j,p[1]+d*d*k*j,p[2]+x*h*i-z*y*k*j]);
  const A=corners(a),B=corners(b);
  for(let i=0;i<4;i++){let j=(i+1)%4;this.face(f,A[i],A[j],B[j],B[i],lit);}
 }
 lathe(x,y,z,profile,n=12){
  for(let j=1;j<profile.length;j++){
   let [u,r]=profile[j-1],[v,t,f,lit]=profile[j];
   for(let i=0;i<n;i++){
    const p=tau*i/n,q=tau*(i+1)/n;
    this.face(f,[x+r*sin(p),y+u,z+r*cos(p)],[x+r*sin(q),y+u,z+r*cos(q)],
      [x+t*sin(q),y+v,z+t*cos(q)],t?[x+t*sin(p),y+v,z+t*cos(p)]:null,lit);
   }
  }
 }
 rock(x,y,z,a,b,c,f,lit){
  for(let i=0;i<pebble.length;){
   let j=this.lights.length;
   for(let k=0;k<3;k++){
    let u=pebble[i++],v=pebble[i++],w=pebble[i++];
    this.pt(x+a*u,y+b*v,z+c*w,f,lit,.83+.22*v);
   }
   this.indices.push(j,j+1,j+2);
  }
 }
 bake(mat){
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(this.points,3));
  g.setAttribute('color',new T.Float32BufferAttribute(this.colors,3));
  g.setAttribute('lamp',new T.Float32BufferAttribute(this.lights,1));
  g.setIndex(this.indices);g.computeVertexNormals();
  const mesh=new T.Mesh(g,mat);mesh.castShadow=mesh.receiveShadow=true;
  return mesh;
 }
}

function bank(b,outline,h,color){
 const pts=outline.map(([x,z])=>new T.Vector2(x,z));
 for(const [a,c,d] of T.ShapeUtils.triangulateShape(pts,[])){
  const pos=i=>[pts[i].x,h,pts[i].y];
  b.face(color,pos(a),pos(d),pos(c));
 }
 for(let i=0;i<outline.length;i++){
  const [x,z]=outline[i],[X,Z]=outline[(i+1)%outline.length];
  b.face(0xbc8460,[x,h,z],[X,h,Z],[X,-.03,Z],[x,-.03,z]);
  b.rod([x,h,z],[X,h,Z],.12,ivory);
 }
}
function waterfront(scene,coasts,time,dusk){
 const g=new T.PlaneGeometry(20.8,20.8,72,72);
 g.rotateX(-PI*.5);
 const pos=g.attributes.position,near=[];
 for(let i=0;i<pos.count;i++){
  let x=pos.getX(i),z=pos.getZ(i),d=8;
  for(let coast of coasts)for(let j=0;j<coast.length;j++){
   const [a,b]=coast[j],[c,e]=coast[(j+1)%coast.length];
   const u=c-a,v=e-b,r=max(0,min(1,((x-a)*u+(z-b)*v)/(u*u+v*v)));
   d=min(d,hypot(x-a-u*r,z-b-v*r));
  }
  near.push(d);
 }
 g.setAttribute('coast',new T.Float32BufferAttribute(near,1));
 const mat=new T.ShaderMaterial({
  uniforms:{time,dusk},
  vertexShader:`varying vec2 p; varying float d;attribute float coast;
   void main(){p=position.xz; d=coast;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`uniform float time,dusk;varying vec2 p;varying float d;
   float hash(vec2 v){return fract(sin(dot(v,vec2(125.63,79.25)))*7534.44);}
   void main(){
    float t=time*.77;
    float swell=sin(p.x*1.7+t)*sin(p.y*1.3+t)+.42*sin(p.x*2.3+p.y*3.-t);
    float shore=d+.09*swell;
    vec3 water=mix(vec3(.075,.85,.71),vec3(.001,.30,.67),smoothstep(.05,4.8,shore));
    water+=swell*vec3(.004,.036,.022);
    water=mix(water,water*vec3(.06,.095,.26),dusk);
    float foam=1.-smoothstep(.05,.132,abs(shore-.24-.09*sin(t*2.8)));
    float ring=1.-smoothstep(.02,.071,abs(shore-.51-.19*sin(t*2.8)));
    float swash=.78+.24*sin(p.x*6.+p.y*3.+swell*2.+t);
    water+=vec3(.67,.93,.88)*(.72*foam+ring*.28)*(.89-.67*dusk)*swash;
    vec2 a=p*vec2(1.25,4.2)+swell*.36;
    float seed=hash(floor(a));
    float flare=sin(t*2.9+seed*39.);
    vec2 f=fract(a)-.5+(vec2(seed,hash(floor(a).yx))-.5)*.48;
    float glint=1.-smoothstep(.065,.145+seed*.139,length(f*vec2(1.,2.3)));
    water+=glint*smoothstep(.66,1.,flare)*vec3(.92,.96,.94)*(1.-.68*dusk);
    water+=dusk*exp(-d*1.26)*(.06+glint*seed*seed*smoothstep(.18,.88,flare))*vec3(.98,.38,.05);
    vec2 v=p-vec2(8.02,6.27);
    float sweep=dot(normalize(v),vec2(cos(.73*time),sin(.73*time)));
    float beam=smoothstep(.954,.997,sweep+.002*swell);
    water+=dusk*beam*smoothstep(1.3,3.5,length(v))*(1.-smoothstep(3.,8.,length(v)))*vec3(.32,.27,.09);
    gl_FragColor=vec4(water,1.);
    #include <colorspace_fragment>
   }`
 });
 const water=new T.Mesh(g,mat);water.position.y=.013;scene.add(water);
 const receiver=new T.PlaneGeometry(20.8,20.8).rotateX(-PI*.5);
 const shadows=new T.Mesh(receiver,new T.ShadowMaterial({opacity:.26,color:0x003168,depthWrite:false}));
 shadows.position.y=.018;shadows.receiveShadow=true;scene.add(shadows);
}
function palm(b,x,y,z,h,a){
 b.place(x,y,z,a,h,()=>{
  b.rod([0,0,0],[.09,.46,0],.084,0x8e5432);
  b.rod([.09,.43,0],[0,1,0],.067,wood);
  for(let i=0;i<9;i++){
   let t=tau*i/9,u=sin(t),v=cos(t),q=i%2?.13:.25;
   const tip=[.58*u,1.46*q+.66,.58*v],elbow=[.29*u,1+q,.29*v];
   const left=[.27*u-.11*v,.91+q,.27*v+.11*u],right=[.27*u+.11*v,.91+q,.27*v-.11*u];
   for(let [j,F] of [left,right].entries()){
    let c=j?(i%2?0x2a9f49:0x7cca29):(i%2?0x4fc039:0xb0d638);
    b.face(c,[0,.99,0],elbow,F);b.face(c,F,elbow,tip);
   }
  }
  b.rock(0,1.03,0,.13,.12,.14,0xafbe1b);
 });
}
function umbrella(b,x,y,z,f){
 b.box(x,y+.28,z,.04,.56,.04,ivory);
 for(let j=0;j<10;j++){
  let point=i=>[x+.44*cos(tau*i/10),y+.46,z+.44*sin(tau*i/10)];
  b.face(j%2?white:f,point(j+1),point(j),[x,y+.67,z]);
 }
}
function lamp(b,x,y,z){
 b.box(x,y+.33,z,.046,.66,.046,ink);
 b.box(x,y+.71,z,.146,.21,.146,0xffdf8a,2);
 b.box(x,y+.84,z,.163,.033,.163,0x9e5420);
}
function hotel(b,x,y,z,w,h,d,a,f,roof,boutique=false){
 b.place(x,y,z,a,1,()=>{
  b.box(0,h*.5,0,w,h,d,f);
  b.box(0,.09,0,w+.06,.18,d+.06,ivory);
  b.box(0,h,0,w+.16,.105,d+.16,white);
  const u=w*.5+.086,v=d*.5+.086,h0=h+.06,k=h0+.43,t=u*.55;
  if(roof){
   b.face(roof,[-u,h0,v],[u,h0,v],[t,k,0],[-t,k,0]);
   b.face(roof,[u,h0,-v],[-u,h0,-v],[-t,k,0],[t,k,0]);
   b.face(roof,[u,h0,v],[u,h0,-v],[t,k,0]);
   b.face(roof,[-u,h0,-v],[-u,h0,v],[-t,k,0]);
   b.box(0,k,0,t*2+.09,.089,.11,0xff9850);
   b.box(t*.85,h+.42,-.18,.19,.44,.19,ivory);
   b.box(t*.85,h+.65,-.18,.23,.075,.23,brick);
  }else{
   b.box(0,h+.07,0,w-.23,.07,d-.23,0xc09a71);
   b.box(-w*.18,h+.23,0,w*.4,.26,d*.6,ivory);
   b.box(-w*.18,h+.38,0,w*.45,.08,d*.66,sea);
  }
  const rows=max(1,Math.floor(h/.54));
  for(let side=0;side<4;side++){
   const width=side%2?d:w,depth=(side%2?w:d)*.5,n=max(1,Math.floor(width/.41));
   b.place(0,0,0,side*PI*.5,1,()=>{
    for(let j=0;j<rows;j++){
     let Y=h*(j+.45)/rows;
     for(let i=0;i<n;i++){
      let X=width*((i+.5)/n-.5),door=!j&&i===Math.floor(n*.5);
      b.box(X,Y,depth,.21,door?.49:.27,.064,glass,(j+i+side)%4?.93:.1);
      if(!side)b.box(X,Y+.15,depth+.035,.28,.053,.11,ivory);
     }
     if(j%2&&width>1.4)b.box(0,Y-.19,depth,.98*width,.067,.29,white);
    }
   });
  }
  if(boutique)for(let i=0;i<9;i++){
    let X=w*.88*(i-4)/9,face=i%2?red:white;
    b.box(X,.58,d*.5+.155,w*.88/9,.065,.38,face);
    b.box(X,.51,d*.5+.33,w*.88/9,.14,.05,face);
  }
 });
}

// Circular colonnade above a square clock tower.
function exchange(b){
 b.place(.45,.58,-4.38,0,1,()=>{
  for(let i=0;i<3;i++)b.box(0,.055+i*.106,0,2.6-i*.23,.11,2.34-i*.17,ivory);
  b.box(0,1.4,0,1.83,2.46,1.73,0xffc475);
  for(let i=0;i<4;i++)b.place(0,0,0,i*PI*.5,1,()=>{
   for(let j=-2;j<=2;j++){
    let x=j*.45;
    b.box(x,1.52,.92,.135,2.33,.14,white);
    b.box(x,.51,.92,.193,.19,.21,ivory);
    b.box(x,2.45,.92,.21,.16,.21,ivory);
    if(j<2)b.box(x+.225,1.23,.9,.298,1.76,.066,glass,.95);
   }
   b.box(0,1.45,.93,2.03,.12,.19,ivory);
   b.box(0,1.96,.99,.94,.91,.09,0xfac05d);
   for(let j=0;j<24;j++){
    const p=j*tau/24,q=p+tau/24;
    b.face(white,[0,1.96,1.089],[.399*cos(p),1.96+.399*sin(p),1.089],[.399*cos(q),1.96+.399*sin(q),1.089],null,.49);
    b.rod([.407*cos(p),1.96+.407*sin(p),1.1],[.407*cos(q),1.96+.407*sin(q),1.1],.046,ink);
    if(j%2===0)b.box(.32*cos(p),1.96+.32*sin(p),1.12,.037,.037,.02,ink);
   }
   b.rod([0,1.96,1.14],[-.21,2.08,1.14],.049,ink);
   b.rod([0,1.96,1.14],[.225,2.123,1.14],.032,ink);
  });
  b.box(0,2.59,0,2.28,.21,2.28,ivory);
  b.box(0,2.74,0,2.19,.12,2.19,brass);
  b.lathe(0,2.8,0,[[0,.9],[.51,.9,ivory],[.56,1.03,brass],[.67,1.03,0x075975],
   [.76,.93,sea],[1,.87,sea],[1.3,.67,sea],[1.57,.27,sea],[1.61,.16,brass],
   [1.98,.12,ivory],[2.1,0,brass]],20);
  for(let j=0;j<16;j++)b.place(0,0,0,tau*j/16,1,()=>{
    b.box(0,3.049,.91,.176,.37,.059,glass,1.2);
    let p=[0,3.47,1.03];
    for(let [y,z] of [[3.56,.93],[3.8,.87],[4.1,.67],[4.37,.27]]){
     let q=[0,y,z];
     b.rod(p,q,.04,j%2?0x53cbbb:brass);p=q;
    }
  });
  b.rock(0,4.91,0,.15,.18,.15,brass,1);
  b.box(0,5.096,0,.05,.43,.05,brass);
  b.face(red,[0,5.32,0],[.63,5.18,0],[0,5,0]);
 });
}
function bridge(b,x,z,w){
 b.place(x,0,z,0,w/3.4,()=>{
  let edge=(i,h)=>[1.7*cos(i*PI/18),h+.86*sin(i*PI/18),0];
  for(let j=0;j<18;j++){
   const a=edge(j,0),c=edge(j+1,0);
   const top=p=>1.14-.158*p[0]**2;
   for(let dir of [-1,1]){
    let k=dir*.62;
    const A=[a[0],a[1],k],C=[c[0],c[1],k],P=[a[0],top(a),k],Q=[c[0],top(c),k];
    b.face(0xffcca2,A,C,Q,P);
    b.rod(A,C,.125,ivory);
    b.rod(P,Q,.1,ivory);
    const U=[P[0],P[1]+.24,k],V=[Q[0],Q[1]+.24,k];
    b.rod(P,U,.041,ink);
    b.rod(U,V,.046,ink);
   }
   b.face(0xd4a572,[a[0],top(a),-.62],[a[0],top(a),.62],[c[0],top(c),.62],[c[0],top(c),-.62]);
  }
  for(let dir of [-1,1])for(let side of [-1,1])lamp(b,dir*1.42,.84,side*.62);
 });
}
function lighthouse(b){
 b.place(8.02,.36,6.27,.11,1,()=>{
  b.lathe(0,0,0,[[0,.94],[.23,.94,slate],[.33,.83,ivory],[.8,.74,red],
    [1.42,.65,white],[2.04,.56,red],[2.68,.49,white],[2.84,.73,ink],[2.95,.73,ivory],
    [2.95,.42,ink],[3.51,.42,0xffce58,2.65],[3.51,.59,red],[3.62,.59,red],[4,.12,red],[4.05,0,brass]],16);
  b.rock(0,4.09,0,.106,.106,.106,brass);
  b.box(0,.66,.765,.335,.65,.077,ink);
  for(let i=0;i<12;i++)b.place(0,0,0,i*tau/12,1,()=>{
   if(i%2===0)b.box(0,3.18,.42,.054,.68,.054,ink);
   if(i%3===0){
    b.box(0,1.21,.656,.17,.26,.07,glass,.68);
    b.box(0,2.29,.53,.15,.26,.07,glass,.68);
   }
   b.box(0,3.06,.69,.04,.31,.04,ink);
   b.rod([0,3.2,.69],[.345,3.2,.598],.044,ink);
  });
 });
}
function fair(b,group,mat){
 const m=new Model(),cars=[];
 const hub=new T.Group();
 hub.position.set(-7.35,3.125,-.56);hub.rotation.y=.29;
 group.add(hub);
 const rotor=new T.Group();
 hub.add(rotor);
 b.place(-7.35,.49,-.56,.29,1,()=>{
  b.box(0,.082,0,3.71,.165,1.58,0x117f99);
  b.box(0,.2,0,3.6,.12,1.51,white);
  for(let s of [-1,1])for(let k of [-1,1]){
   b.rod([s*1.05,.15,k*.59],[0,2.635,k*.36],.19,0xc63729);
   b.box(s*1.05,.33,k*.59,.35,.46,.36,brick);
  }
 });
 const v=(r,i,k)=>[r*cos(tau*i/36),r*sin(tau*i/36),k];
 for(let i=0;i<36;i++)for(let s of [-1,1]){
   let z=s*.175;
   m.rod(v(2.06,i,z),v(2.06,i+1,z),.095,white,.28);
   m.rod(v(1.8,i,z),v(1.8,i+1,z),.055,brass,.42);
   m.rod(v(i%2?2.06:1.8,i,z),v(i%2?1.8:2.06,i+1,z),.047,white,.32);
   if(i%3===0){
    m.rod([0,0,z],v(2.06,i,z),.063,white,.19);
    m.rod(v(.69,i,z),v(.69,i+3,z),.053,brass,.76);
   }
 }
 m.rod([0,0,-.48],[0,0,.48],.39,ink);
 for(let s of [-1,1]){
   m.rock(0,0,.49*s,.365,.365,.18,brass,1.2);
   m.rock(0,0,.61*s,.195,.195,.07,red);
 }
 rotor.add(m.bake(mat));
 for(let i=0;i<12;i++){
  const car=new Model(),c=[red,0x00b9c8,brass,0xc6388b][i%4];
  car.box(0,-.093,0,.43,.26,.501,c);
  car.box(0,.115,0,.392,.169,.454,glass,.85);
  car.box(0,.22,0,.475,.077,.545,c);
  car.box(0,.036,0,.454,.045,.526,white,.21);
  const o=car.bake(mat);cars.push(o);hub.add(o);
 }
 return t=>{
  rotor.rotation.z=t*.144;
  cars.forEach((car,i)=>{
   car.position.set(...v(2.06,i*3+t*.144*36/tau,0));
   car.rotation.z=.035*sin(i+t*1.4);
  });
 };
}
function vessel(mat,trim,yacht){
 const b=new Model(),layers=[[0,.248,.85],[.12,.31,.97],[.18,.325,1],[.28,.35,1],[.32,.35,1]];
 let chain;
 for(let [i,[y,w,d]] of layers.entries()){
  const U=[[0,-1],[-.8,-.46],[-1,-.045],[-.91,.72],[-.48,.9],[.48,.9],[.91,.72],[1,-.045],[.8,-.46]].map(([X,Z])=>[X*w,y,Z*d]);
  if(i){
   for(let j=0;j<U.length;j++){
    const k=(j+1)%U.length;
    b.face([0,ink,trim,white,brass][i],chain[j],chain[k],U[k],U[j]);
    if(i===4)b.face(ivory,U[j],U[k],[0,y,0]);
   }
  }
  chain=U;
 }
 if(yacht){
  b.box(0,.41,.06,.547,.21,1.02,white);
  b.box(0,.567,.132,.508,.17,.678,glass,.32);
  b.box(0,.677,.135,.563,.062,.73,ivory);
  b.box(0,.758,.14,.34,.123,.43,white);
  b.box(0,.95,.19,.067,.44,.067,ink);
  b.box(0,1.06,.31,.074,.12,.245,red);
  b.box(0,.35,.764,.42,.082,.16,trim);
 }else{
  b.box(0,1.186,0,.046,1.757,.046,wood);
  b.face(white,[0,2,0],[0,.51,0],[.27,.51,.75]);
  b.face(trim,[0,1.81,0],[-.07,.49,-.86],[.01,.49,-.14]);
  b.face(trim,[.004,1.92,0],[.053,1.671,.115],[.004,1.671,0]);
  b.rod([0,.51,0],[.27,.51,.75],.061,wood);
 }
 return b.bake(mat);
}
function cruiser(group,mat,size,accent,yacht,path,speed,offset){
 const boat=vessel(mat,accent,yacht);group.add(boat);boat.scale.setScalar(size);
 const curve=new T.CatmullRomCurve3(path.map(([x,z])=>new T.Vector3(x,0,z)),true);
 const foam=new Model();
 for(let j=0;j<22;j++){
  const r=.023+sin(j*6.8)**2*.076,x=(j%2?1:-1)*(.34+j*.019+.065*cos(j*7.62));
  foam.rock(x,.025,.15+j*.091,r,.019,r*2.35,0xe4ffff);
 }
 const wake=foam.bake(mat);boat.add(wake);wake.castShadow=false;
 return t=>{
   const s=(speed*t+offset)%1;
   boat.position.copy(curve.getPointAt(s));
   boat.position.y=.022+.011*cos(t*2);
   const dir=curve.getTangentAt(s);
   boat.rotation.order='YXZ';boat.rotation.y=Math.atan2(-dir.x,-dir.z);
   boat.rotation.z=sin(t*2)*.05;
   wake.scale.z=.69+sin(t*8)*.041;
 };
}

function boulevard(b,rand){
 const pick=options=>options[Math.floor(rand()*options.length)];
 const stucco=[0xf9cc85,0xffe6b4,0xffa479,0xffdf86,0xff9484,0xffd69d,0x7fc9ca];
 const roof=[0xec6136,0xe84932,0xfa7b3e,0xce4529];
 // Cypress and umbrella pines behind the waterfront.
 function grove(x,z,y,h){
  if(rand()<.4){
   b.lathe(x,y,z,[[0,.17],[h*.35,h*.22,0x157541],[h,.012,0x56ae27]],7);
  }else{
   b.box(x,y+h*.31,z,.09,h*.59,.09,wood);
   b.rock(x,y+h*.7,z,h*.498,h*.53,h*.451,pick([0x72bb21,0x199340,0x89c525]));
   b.rock(x+h*.24,y+h*.85,z,h*.301,h*.319,h*.319,0xaddf56);
  }
 }
 for(let i=0;i<27;i++){
  let x=i*.746-9.61;
  if(x< -5.26||x> -2.42)grove(x,-9.587+.086*sin(i),.52,.61+.49*rand());
 }
 for(let i=0;i<12;i++){
  let z=-8.99+i*.84;
  grove(-9.61,z,.5,.72+rand()*.8);
  grove(9.61,z,.58,.72+rand()*.7);
 }
 // Terraced neighbourhood on the far bank.
 const lots=[
  [-8.38,-8.36,1.6,1.15,1.49,.21],[-6.54,-8.37,1.72,1.25,1.39,-.02],
  [-8.26,-6.64,2.23,2.07,1.3,.115],[-6.15,-6.13,1.41,1.66,1.75,.19],
  [-8.59,-4.6,1.46,1.76,1.53,.19],[-6.777,-4.31,1.79,1.43,1.34,-.02],
  [-1.85,-8.53,1.7,1.27,1.47,.015],[.12,-8.22,1.77,1.38,1.61,0],
  [2.47,-8.32,2.49,1.39,1.44,-.05],[4.79,-8.42,1.78,1.33,1.43,0],
  [6.68,-8.29,1.51,1,1.38,-.1],[8.41,-8.06,1.38,1.47,1.32,-.05],
  [-1.68,-6.56,1.81,2.04,1.33,-.06],[.285,-6.714,1.79,1.81,1.11,0],
  [2.19,-6.39,1.56,1.85,1.39,-.04],[3.89,-6.63,1.48,2.55,1.42,.14],
  [5.58,-6.32,1.53,1.93,1.5,-.175],[7.845,-6.09,2.28,2.36,1.73,-.1],
  [7.45,-3.51,1.7,2.82,1.49,-.14],[8.93,-3.65,1.04,1.9,1.48,-.08],
  [8.71,-1.78,1.52,1.48,1.37,-.31],
  [-1.73,-4.46,1.39,1.48,1.61,.011],[2.652,-4.27,1.456,1.74,1.65,-.12],[4.777,-4.014,2.179,2.14,1.57,-.225]
 ];
 for(const [x,z,w,h,d,a] of lots){
   const y=x<-4?.5:.58;
   hotel(b,x,y,z,w,h,d,a,pick(stucco),rand()<.22?null:pick(roof),z>-5);
 }
 for(const [x,z,h] of [[-5.54,-4.74,1.63],[-5.29,-2.48,1.13],[-9.12,-2.57,1.3],[-9.35,-1.92,.77],[6.28,-2.91,1.65],[5.81,-2.41,1.18],[9.32,-4.977,1.44],[4.19,-2.71,1.12]]){
  grove(x,z,x<-4?.5:.58,h);
 }
 // Street, lane markings, cars and seafront gardens.
 b.box(3.44,.597,-5.372,12.1,.026,.495,slate);
 b.box(-7.35,.517,-2.907,4.95,.026,.59,slate);
 for(let j=0;j<21;j++)b.box(-2.31+j*.56,.619,-5.372,.23,.014,.028,white);
 for(let j=0;j<9;j++)b.box(-9.65+j*.56,.543,-2.907,.23,.014,.028,white);
 function car(x,y,z,c){
  b.box(x,y+.14,z,.69,.157,.305,c);
  b.box(x+.021,y+.248,z,.434,.139,.274,ink);
  b.box(x+.021,y+.336,z,.377,.048,.291,c);
  for(let s of [-1,1])for(let t of [-1,1])b.rock(x+.209*s,y+.091,z+.153*t,.107,.113,.052,ink);
 }
 car(-8.73,.524,-2.907,brass);car(-6.39,.524,-2.907,red);
 car(6.257,.61,-5.372,0x50d4d8);
 for(const [x,z] of [[-9.38,-3.57],[-9.33,-.3],[-5.48,-1.89],[-5.22,.64],[-2.83,-3.544],[3.37,-2.48],[5.15,-2.04],[7.9,-.7],[9.511,.221]]){
  palm(b,x,x< -4?.5:.58,z,.97+rand()*.5,rand()*tau);
 }
 for(let i=0;i<23;i++){
  let a=i*tau/23;
  if(i>3&&i<8)continue;
  b.rock(.43+cos(a)*1.81,.69,-4.05+sin(a)*1.46,.36,.271,.299,i%3===0?0xe84966:0x57ae39);
 }
 for(const [x,z] of [[-2.62,-2.4],[-1.32,-1.96],[.02,-1.86],[1.57,-1.93],[2.97,-1.9],[4.32,-1.71],[5.69,-1.35],[6.78,-.62],[7.78,.09],[8.8,.496]]){
  lamp(b,x,.58,z);
 }
}
function beach(b,rand){
 for(const [x,z] of [[-9.37,1.37],[-8.83,2.35],[-7.33,2.03],[-5.43,1.99],[-5.891,3.13],[8.285,1.39],[9.45,1.67],[9.044,2.89]]){
  palm(b,x,.326,z,.878+rand()*.51,rand()*tau);
 }
 const sunshades=[red,sea,brass,red,sea,red,brass];
 for(let i=0;i<7;i++){
  const x=-9.216+i*.867,z=3.68+.72*sin(i*.885);
  umbrella(b,x,.32,z,sunshades[i]);
  b.place(x,.331,z+.37,(rand()-.5)*.39,1,()=>{
    b.box(-.215,.032,.18,.241,.038,.5,white);
    b.box(-.215,.062,.138,.199,.025,.31,sunshades[i]);
  });
 }
 for(let i=0;i<3;i++)umbrella(b,7.09+.67*i,.32,1.04+.76*i,[0xcf406f,brass,sea][i]);
 for(let i=0;i<84;i++){
   let a=tau*rand(),r=1.25+rand()*.32;
   b.rock(8.02+r*cos(a),.225,6.32+r*sin(a),.21+rand()*.27,.184+rand()*.23,.343,i%3?0xb18a67:0xfbc071);
   if(i%5===1)b.rock(8.02+r*.835*cos(a),.399,6.32+r*.835*sin(a),.28,.293,.234,i%2?green:leaf);
 }
 b.place(8.46,0,4.21,-.28,1,()=>{
   for(let i=-7;i<=7;i++)b.box(0,.38,.157*i,.695,.098,.145,i%2?wood:0xe89a53);
   for(let j of [-1,1])for(let i of [-1,0,1])b.box(j*.305,.38,i*.928,.091,.76,.091,wood);
 });
}
function docks(b,group,mat){
 const yachts=[];
 function jetty(x,z,l){
  for(let j=0;j<l;j++)b.box(x,.32,z+j*.189,.713,.089,.174,j%2?0xba7443:0xc07e44);
  for(let s of [-1,1]){
   for(let j=0;j<l;j+=5)b.box(x+s*.289,.262,z+j*.189,.113,.527,.114,0x855034);
   lamp(b,x+s*.291,.36,z+(l-1)*.189);
  }
 }
 jetty(-8.23,5.103,20);
 jetty(4.91,-1.64,14);
 for(let i=0;i<5;i++){
  let scale=i===3?.76:.686;
  const boat=vessel(mat,[red,brass,sea,red,brass][i],i%2===0);
  boat.scale.setScalar(scale);group.add(boat);yachts.push(boat);
  boat.position.set(...[[-9.29,.046,6.18],[-9.165,.046,8.06],[-7.26,.046,6.928],[3.84,.046,-.589],[5.86,.046,.478]][i]);
  boat.rotation.y=i%2?PI+.275:-.191;
 }
 return t=>yachts.forEach((o,i)=>{o.position.y=.041+.021*sin(t*2+i);o.rotation.z=.05*sin(t*1.55-i);});
}

// Small soft halos share one additive pass. Warm lights are attached to the
// promenade while the two rings follow the animated observation wheel.
function illuminations(group,time,dusk){
 const pos=[],uv=[],params=[],hue=[],idx=[];
 function glow(x,y,z,size,c,wheel=0){
  let j=pos.length/3;
  for(let [u,v] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
   pos.push(x,y,z);uv.push(u,v);params.push(size,wheel);hue.push(...tint(c).toArray());
  }
  idx.push(j,j+1,j+2,j,j+2,j+3);
 }
 for(let [x,z] of [[-2.62,-2.4],[-1.32,-1.96],[.02,-1.86],[1.57,-1.93],[2.97,-1.9],[4.32,-1.71],[5.69,-1.35],[6.78,-.62],[7.78,.09],[8.8,.496]]){
  glow(x,1.37,z,.6,0xffb931);
 }
 for(let j=0;j<36;j++){
   let a=tau*j/36;
   glow(cos(a)*2.06,sin(a)*2.06,.215,j%3?.21:.32,j%3?0xffbd31:0xff6732,1);
 }
 for(let j=0;j<12;j++){
   let a=tau*j/12;
   glow(cos(a)*.69,sin(a)*.69,.22,.22,0xffad31,1);
 }
 glow(8.02,3.653,6.61,2.21,0xffb431);
 glow(8.02,3.729,6.62,.72,0xffdf99);
 glow(.45,5.46,-4.38,.79,brass);
 glow(.45,2.66,-3.276,.84,0xffc955);
 for(let s of [-1,1]){
   glow(-8.23+s*.291,1.13,8.694,.53,0xffc637);
   glow(4.91+s*.291,1.13,.817,.53,0xffc637);
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 g.setAttribute('params',new T.Float32BufferAttribute(params,2));
 g.setAttribute('hue',new T.Float32BufferAttribute(hue,3));g.setIndex(idx);
 const m=new T.ShaderMaterial({
  transparent:true,depthWrite:false,blending:T.AdditiveBlending,
  uniforms:{time,dusk},
  vertexShader:`uniform float time;attribute vec2 params;attribute vec3 hue;varying vec2 v;varying vec3 col;
    void main(){
     vec3 p=position;
     if(params.y>.5){
      float t=.144*time;
      p.xy=mat2(cos(t),sin(t),-sin(t),cos(t))*p.xy;
      p.xz=mat2(cos(.29),-sin(.29),sin(.29),cos(.29))*p.xz;
      p+=vec3(-7.35,3.125,-.56);
     }
     vec4 eye=modelViewMatrix*vec4(p,1.);
     eye.xy+=uv*params.x;
     eye.z+=min(params.x*.68,.59);
     gl_Position=projectionMatrix*eye;
     v=uv;col=hue;
    }`,
  fragmentShader:`uniform float dusk;varying vec2 v;varying vec3 col;
    void main(){
     float r=length(v);
     float strength=pow(max(0.,1.-r),2.52);
     gl_FragColor=vec4(col,strength*dusk*.96);
     #include <colorspace_fragment>
    }`
 });
 const fx=new T.Mesh(g,m);fx.frustumCulled=false;fx.renderOrder=1;
 group.add(fx);
 return ()=>{fx.visible=dusk.value>.006;};
}
function promenade(b){
 const shoppers=[[-2,-2.46,.24],[1.68,-2.31,.14],[2.09,-2.33,-.21],[4.37,-2.17,-.28],[5.99,-1.67,-.81],[6.97,-1.31,.72],[7.26,-1.12,-1.21],[-.42,-2.17,-.21]];
 shoppers.forEach(([x,z,a],i)=>b.place(x,.58,z,a,1,()=>{
   for(let s of [-1,1])b.rod([.046*s,.01,s*.036],[.03*s,.15,0],.057,ink);
   b.box(0,.194,0,.159,.169,.12,[peach,red,sea,white,0x156480,0xe44f97,brass,sea][i]);
   b.rock(0,.339,0,.101,.114,.093,0xd89065);
   b.rock(0,.391,-.011,.109,.09,.111,i%2?0x5c3423:brass);
   if(i%3===0)b.box(0,.421,0,.281,.046,.26,ivory);
 }));
 for(let x of [-1,2.67,3.57]){
   b.box(x,.691,-2.451,.54,.24,.305,ivory);
   b.rock(x,.814,-2.451,.371,.163,.214,green);
   for(let j=0;j<4;j++)b.rock(x-.193+j*.121,.9,-2.434+.064*sin(j*2),.088,.068,.081,j%2?red:brass);
 }
}
export function createCity(scene){
 const group=new T.Group();
 scene.add(group);
 const time={value:0},dusk={value:0};
 const mat=new T.MeshPhongMaterial({vertexColors:true,side:T.DoubleSide,shininess:22,specular:0x232320});
 mat.onBeforeCompile=shader=>{
   shader.uniforms.cityNight=dusk;
   shader.vertexShader='attribute float lamp;varying float vLamp;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vLamp=lamp;');
   shader.fragmentShader='uniform float cityNight;varying float vLamp;\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>',
     '#include <emissivemap_fragment>\n totalEmissiveRadiance+=vec3(1.,.54,.085)*vLamp*cityNight;');
 };
 mat.customProgramCacheKey=()=> 'fortune-bay-lamps';
 let seed=6779;
 const rand=()=> (seed=seed*16807%2147483647)/2147483647;
 const b=new Model();
 const main=[[-2.89,-10.306],[10.306,-10.306],[10.306,.537],[8.8,.826],[7.55,.361],[6.12,-.79],[4.21,-1.433],[2.36,-1.681],[.32,-1.55],[-1.56,-1.66],[-2.81,-2.138],[-3.36,-3.43],[-3.13,-5.73],[-3.3,-8.41]];
 const fairground=[[-10.306,-10.306],[-5.19,-10.306],[-4.691,-8.3],[-4.854,-5.1],[-4.75,-2.63],[-4.544,-.489],[-4.785,1.27],[-6.66,1.485],[-8.71,1.373],[-10.306,1.86]];
 const west=[[-10.306,1.324],[-8.37,.868],[-5.01,.88],[-4.03,1.868],[-3.523,2.83],[-3.38,3.83],[-4.49,3.988],[-5.92,4.74],[-6.97,5.39],[-8.618,5.329],[-9.686,4.936],[-10.306,4.262]];
 const east=[[6.126,-1],[9.661,-1],[10.306,.229],[10.306,3.321],[9.542,3.83],[8.175,3.64],[7.47,2.877],[6.916,1.679],[6.412,.787]];
 const reef=Array.from({length:17},(_,i)=>[8.02+1.55*cos(tau*i/17),6.32+1.55*sin(tau*i/17)]);
 for(let [pts,h,c] of [[main,.58,quay],[fairground,.5,quay],[west,.32,0xffdc90],[east,.32,0xffdd91],[reef,.36,quay]])bank(b,pts,h,c);
 waterfront(group,[main,fairground,west,east,reef],time,dusk);
 boulevard(b,rand);beach(b,rand);exchange(b);lighthouse(b);promenade(b);
 bridge(b,-4.035,-2.98,3.17);bridge(b,-4.023,-7.491,2.878);
 const update=[
  fair(b,group,mat),docks(b,group,mat),illuminations(group,time,dusk),
  cruiser(group,mat,1.185,red,true,[[-5.63,7.809],[-3.253,5.893],[.5,4.44],[4.25,3.544],[5.148,5.927],[2.244,7.901],[-1.92,8.17]],.055,.71),
  cruiser(group,mat,.883,brass,false,[[-3.154,1.016],[-2.639,-.484],[1.144,-.657],[2.903,.661],[1.376,1.983],[-1.842,2.654]],.043,.15)
 ];
 group.add(b.bake(mat));
 function animate(seconds,night=0){
   time.value=seconds;dusk.value=night;
   for(const fn of update)fn(seconds);
 }
 animate(0,0);
 return animate;
}

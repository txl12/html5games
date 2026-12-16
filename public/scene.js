import * as T from './three.js';
import {sites,radius,station,isFish} from './island.js';
const pi=Math.PI, tau=2*pi,{sin,cos,max,min}=Math;
const v=(...p)=>new T.Vector3(...p), c=x=>new T.Color(x);
const sand='#ffe498', mint='#82cd64';
function height(r){return min(.34,(1-r)*2.4);}
function ground(x,z){return height(Math.hypot(x,z)/radius(Math.atan2(z,x)));}
const base=new T.MeshLambertMaterial({vertexColors:true,flatShading:true,side:T.DoubleSide});
function group(parent,x=0,y=0,z=0){
  const g=new T.Group();parent.add(g);g.position.set(x,y,z);return g;
}
// Bake small props into a single vertex-coloured draw per animated parent.
function build(parent){
  const pts=[],cols=[];
  const add=(p,col)=>{pts.push(...p);cols.push(col.r,col.g,col.b);};
  function tri(a,b,d,col,bcol=col,dcol=col){add(a,c(col));add(b,c(bcol));add(d,c(dcol));}
  function shape(g,col,x,y,z,sx,sy,sz,angle=0,axis=null){
    const data=g.index?g.toNonIndexed():g;
    data.scale(sx,sy,sz);
    if(axis)data.applyQuaternion(new T.Quaternion().setFromUnitVectors(v(0,1,0),axis));
    else data.rotateY(angle);
    data.translate(x,y,z);
    const pos=data.attributes.position.array,tint=c(col);
    for(let i=0;i<pos.length;i+=3)add([pos[i],pos[i+1],pos[i+2]],tint);
  }
  const oval=(col,x,y,z,sx,sy=sx,sz=sx,detail=0)=>shape(new T.IcosahedronGeometry(1,detail),col,x,y,z,sx,sy,sz);
  const box=(col,...a)=>shape(new T.BoxGeometry(),col,...a);
  function pole(col,p,q,r,u=r,n=8){
    const mid=v(...p).lerp(v(...q),.5),dir=v(...q).sub(v(...p));
    shape(new T.CylinderGeometry(u,r,1,n),col,...mid,1,dir.length(),1,0,dir.normalize());
  }
  function end(){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(pts,3));
    g.setAttribute('color',new T.Float32BufferAttribute(cols,3));
    g.computeVertexNormals();
    const m=new T.Mesh(g,base);m.castShadow=m.receiveShadow=true;parent.add(m);
    return m;
  }
  return {tri,oval,pole,box,end};
}
let seed=189;
function rand(){seed=(seed*16807)%2147483647;return seed/2147483647;}
const choose=a=>a[Math.floor(rand()*a.length)];
function leaf(b,x,y,z,a,len,h,w,col,droop=0){
  let left,right,center;
  for(let i=0;i<=9;i++){
    const t=i/9,wide=(i%3===1?.75:1)*sin(t*pi)**.7*w;
    const point=n=>[x+cos(a)*len*t+sin(a)*n,y+h*t+droop*t*(1-t)-Math.abs(n)*.48,z+sin(a)*len*t-cos(a)*n];
    const l=point(wide),r=point(-wide),p=point(0);
    if(i){
      b.tri(center,l,p,col);b.tri(center,left,l,col);
      b.tri(center,p,r,col);b.tri(center,r,right,col);
    }
    left=l;right=r;center=p;
  }
}
function palm(b,x,z,h,lean){
  const y=ground(x,z)-.12;
  const pt=i=>[x+lean*(i/9)**2,y+h*i/9,z+.26*sin(i/4)];
  for(let j=0;j<9;j++)b.pole(j%2?'#995331':'#b36b39',pt(j),pt(j+1),.25-j*.013,.27-j*.012);
  const [u,q,r]=pt(9);
  for(let j=0;j<13;j++){
    const outer=j<8;
    leaf(b,u,q,r,j*2.4,(outer?2.25:1.65)*h/4,outer?-1.25:.15,.5*h/4,
      choose(outer?['#007656','#169c4b','#57b832']:['#47b335','#96cf39','#c0de49']),outer?3.7:3.9);
  }
  for(let i=0;i<4;i++)b.oval('#854529',u+cos(i*1.6)*.26,q-.3,r+sin(i*1.6)*.26,.2,.25,.2,1);
}
function terrain(scene){
  const b=build(scene);
  const levels=[0,.12,.24,.36,.48,.59,.64,.655,.74,.85,.9,.96,1,1.15];
  let last;
  for(const d of levels){
    const row=[];
    for(let j=0;j<136;j++){
      const a=j*tau/136,r=radius(a)*d,x=r*cos(a),z=r*sin(a);
      const col=d<.65?c(mint).lerp(c('#d7eb6d'),.48+.38*cos(x+z*.7)):
        c(sand).lerp(c('#ef9854'),max(0,(d-.86)*4));
      row.push([[x,height(d),z],col.multiplyScalar(.98+rand()*.04*d)]);
    }
    if(last)for(let j=0;j<row.length;j++){
      const k=(j+1)%row.length;
      const [[a,u],[p,r],[d,w],[q,y]]=[last[j],last[k],row[j],row[k]];
      b.tri(a,p,d,u,r,w);b.tri(p,q,d,r,y,w);
    }
    last=row;
  }
  for(const tree of [[-6.5,-2,4,-1],[-5,-5.5,3.2,.65],[3.2,-6.8,4.2,1.5],[5,-5.4,3.5,.6],
    [7.3,-2,4.1,1.35],[-7,3.5,3,-.72],[-5.9,5.3,2.6,-1.1],[6.5,4.2,2.95,.9]])palm(b,...tree);
  for(let i=0;i<260;i++){
    const a=rand()*tau,r=rand()*.86,x=radius(a)*r*cos(a),z=radius(a)*r*sin(a);
    if(r>.65)b.oval('#e6b269',x,.334,z,.09,.022,.045);
    else{
      for(let j=-1;j<2;j++)b.tri([x-.055,.33,z],[x+.05,.33,z],[x+j*.11,.37+rand()*.18,z+.08],
        choose(['#46944e','#80b044','#d4eb50']));
      if(rand()<.12)b.oval(choose(['#fffdeb','#ffd227','#ff6c40']),x,.48,z,.09,.06,.1);
    }
  }
  for(let i=0;i<48;i++){
    const a=i*2.4,r=radius(a)*(.55+rand()*.32),x=r*cos(a),z=r*sin(a);
    if(Math.abs(x)<3&&z>0)continue;
    for(let j=0;j<8;j++)leaf(b,x,ground(x,z)-.1,z,j*2.4,.3+rand()*.5,.25+rand()*.62,.19,choose(['#1e8152','#659f2c','#8ece35']),.6);
    if(i%2)for(let j=0;j<4;j++)b.oval('#ff583c',x+.25*cos(j*2),ground(x,z)+.46,z+.25*sin(j*2),.1,.17,.12);
  }
  for(let i=0;i<33;i++){
    const a=i*2.4,r=radius(a)+1+rand()*7,x=r*cos(a),z=r*sin(a);
    if(Math.abs(x)<4&&z>0)continue;
    for(let j=0;j<4;j++){
      const h=.2+rand()*.88;
      b.oval(choose(['#6e7c88','#576f83','#bed5c6']),x+rand(),-.28,z+rand(),h,h*(i%4?.65:1.4),h*.89);
    }
  }
  for(let n=0;n<2;n++){
    const x=n?10.6:-10.4,z=n?1:-1.4;
    for(let i=0;i<4;i++)b.pole('#75422c',[x+cos(i*1.57)*.5,-1,z+sin(i*1.57)*.5],[x+cos(i*1.57)*.5,.58,z+sin(i*1.57)*.5],.1);
    for(let i=-5;i<=5;i++)b.box(i%2?'#bc7846':'#d99252',x+i*.37,.18,z,.35,.17,1.38);
    b.pole('#813822',[x,.3,z-.65],[x,2,z-.65],.05);
    b.tri([x,2,z-.65],[x+.77,1.75,z-.68],[x,1.49,z-.65],'#fa5844');
  }
  b.end();
}
function ocean(scene){
  const geo=new T.PlaneGeometry(130,130);geo.rotateX(-pi/2);
  const uniforms={time:{value:0},day:{value:1}};
  const m=new T.ShaderMaterial({uniforms,vertexShader:`
    varying vec3 pos;
    void main(){pos=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`
    varying vec3 pos; uniform float time,day;
    float pattern(vec2 p){
      return sin(p.x+sin(p.y+time))*.55+sin(p.y*1.9+sin(p.x*.6-time))*.36+sin(p.x*1.8+p.y)*.28;
    }
    void main(){
      vec2 p=pos.xz;float a=atan(p.y,p.x);
      float d=length(p)-9.65-.53*cos(a*3.)-.48*sin(a*5.)-.34*cos(a*7.);
      float t=time*.86;
      float n=pattern(vec2(p.x*2.,p.y*4.)+t*.39);
      float flow=sin(3.8*d-t*2.2+n*.42);
      float w=pattern(p*.48)*1.42;
      vec3 col=mix(vec3(.095,.85,.82),vec3(.012,.325,.62),smoothstep(1.,11.,d+w*.58));
      col=mix(col,vec3(.66,.99,.76),.85*exp(-max(0.,d)*.63));
      col+=vec3(.085,.06,.042)*(n*.27+w*.24);
      col+=vec3(.1,.24,.2)*(1.-smoothstep(.02,.11,abs(n)))*exp(-d*.32);
      col=mix(col,vec3(.93,1.,1.),.86*(1.-smoothstep(.06,.4,d+n*.13+sin(t*2.)*.21)));
      col=mix(col,vec3(.92,1.,1.),smoothstep(.88,.985,flow)*.9*exp(-d*.56));
      float shine=smoothstep(1.075,1.18,pattern(vec2(p.x*5.,p.y*15.)+t*.7));
      col+=vec3(shine*.9);
      gl_FragColor=vec4(col*mix(vec3(.19,.34,.61),vec3(1.),day),1.);
    }`});
  scene.add(new T.Mesh(geo,m));
  return uniforms;
}
function resource(scene,i){
  const [x,z,kind]=sites[i],g=group(scene,x,ground(x,z),z),b=build(g);
  if(kind===0){
    for(let j=0;j<3;j++){
      const y=j===2?.52:.21,t=j===2?0:j*.435-.21;
      b.pole('#87411e',[-.71,y,t-.15],[.71,y,t+.15],.22);
      b.pole('#ffc575',[.71,y,t+.15],[.74,y,t+.16],.165);
      b.pole('#e99448',[-.73,y,t-.16],[-.71,y,t-.15],.165);
    }
    for(const x of [-.32,.32])b.pole('#dcad5f',[x,.26,x*.21],[x+.08,.26,x*.21],.49);
  }else if(kind===1){
    for(let j=0;j<5;j++)b.oval(j%2?'#ced7cd':'#8293a2',.42*cos(j*2),.15,.38*sin(j*2),.43,.36+j*.07,.44);
  }else{
    for(let j=0;j<13;j++)leaf(b,0,0,0,j*2.4,.88-j*.035,.43+j*.08,.32,j%2?'#c8dd37':'#57bf2a',1);
  }
  b.end();return g;
}
function structures(scene){
  const [tent,fire,boat]=sites.slice(0,3).map(([x,z])=>group(scene,x,ground(x,z),z));
  let b=build(tent);
  for(const side of [-1,1]){
    const a=[0,2.28,-1.4],p=[0,2.28,1.4],d=[side*1.87,.1,-1.4],q=[side*1.87,.1,1.4];
    b.tri(a,p,q,'#ff9639');b.tri(a,d,q,'#ff9639');
    b.tri(p,[side*.78,0,1.4],q,'#ffce5b');
    b.tri(a,d,[0,0,-1.4],'#b54d21');
    b.pole('#70402c',q,[-side*.2,2.55,1.4],.068);
    b.pole('#fffaaf',[side*1.32,.78,1.25],[side*2.18,0,1.85],.028);
  }
  b.pole('#593024',[0,2.25,-1.57],[0,2.25,1.66],.09);
  b.box('#cc4b35',0,.02,1.29,1.63,.04,.93);
  b.end();
  b=build(fire);
  for(let j=0;j<9;j++)b.oval('#766359',cos(j*.7)*.74,.11,sin(j*.7)*.74,.27,.21,.26);
  for(let j=0;j<6;j++)b.pole('#602611',[cos(j),.12,sin(j)],[0,.43,0],.13);
  b.end();
  b=build(boat);
  for(let j=-4;j<=4;j++)b.pole(j%2?'#9d5026':'#d48a40',[j*.385,0,-1.4],[j*.385,.1,1.52],.21);
  b.pole('#63331e',[0,0,-.65],[0,4,-.65],.095);
  b.tri([0,3.8,-.65],[0,.8,-.65],[1.78,.8,-.5],'#ffffed');
  b.tri([-.1,3.48,-.65],[-.1,1.1,-.65],[-1.4,1.1,-.5],'#ff7733');
  b.tri([0,4,-.65],[.78,3.85,-.65],[0,3.6,-.65],'#ff3641');
  b.end();
  return [tent,fire,boat];
}
function person(scene,i){
  const g=group(scene),body=group(g),b=build(body),hat=i?'#34c6fa':'#ff562f',skin=i?'#e2995a':'#ffba78';
  b.oval(hat,0,.63,0,.36,.42,.29,1);
  b.oval('#142841',0,.33,0,.33,.24,.26,1);
  b.oval('#52232a',0,1.13,-.05,.53,.5,.49,2);
  b.oval(skin,0,1.07,.093,.48,.4,.48,2);
  b.oval('#fcd554',0,.806,0,.4,.115,.36,1);
  b.box('#80411c',0,.64,-.26,.51,.49,.23);
  for(const side of [-1,1]){
    b.oval('#241625',side*.197,1.126,.536,.043,.07,.038,1);
    b.oval('#ed7259',side*.28,1.033,.478,.074,.043,.035,1);
    b.oval(skin,side*.47,1.07,.079,.095,.123,.1,1);
    b.oval(skin,side*.364,.52,.072,.105,.17,.11,1);
    b.oval(hat,side*.33,.69,.02,.137,.16,.16,1);
    b.oval('#52232a',side*.28,1.34,.32,.186,.124,.123,1);
  }
  if(i){
    b.oval(hat,0,1.44,-.01,.55,.34,.53,2);
    b.oval('#1873bc',0,1.393,.367,.54,.05,.389,1);
    b.oval('#ffefb1',0,1.52,.493,.095,.097,.05,1);
  }else{
    b.pole('#ffd25f',[0,1.399,0],[0,1.45,0],.69,.65,16);
    b.pole('#ffc146',[0,1.45,0],[0,1.77,0],.465,.377,16);
    b.pole(hat,[0,1.45,0],[0,1.57,0],.48,.441,16);
  }
  b.end();
  const feet=[-1,1].map(side=>{
    const f=group(body,side*.16,.25),b=build(f);
    b.oval('#63332a',0,-.14,.045,.139,.135,.196,1);b.end();return f;
  });
  const rod=group(body),p=build(rod);
  p.pole('#63332a',[.32,.53,.1],[.42,2,1.95],.04,.02);
  p.pole('#fff8e8',[.42,2,1.95],[.4,-.26,2.85],.012);
  p.oval('#ff372a',.4,-.18,2.85,.12);p.end();
  return (q,t,won)=>{
    const dx=((q.keys>>1)&1)-(q.keys&1),dz=((q.keys>>3)&1)-((q.keys>>2)&1),run=!!(dx||dz);
    if(run||q.job>=0){
      const goal=q.job>=0?Math.atan2(sites[q.job][0]-q.x,sites[q.job][1]-q.z):Math.atan2(dx,dz);
      g.rotation.y+=Math.atan2(sin(goal-g.rotation.y),cos(goal-g.rotation.y))*.38;
    }
    if(won)g.rotation.y=0;
    feet.forEach((f,j)=>f.rotation.x=run?(j?1:-1)*sin(t*16)*.93:0);
    g.position.set(q.x,won?.46:ground(q.x,q.z)+.028,q.z);
    body.position.y=run?.14*Math.abs(sin(t*16)):.021*sin(t*3+i);
    rod.visible=isFish(q.job);
    body.rotation.x=rod.visible?-.12:q.job>=0?.23+.2*sin(t*12):run?.13:0;
  };
}

export function view(canvas){
  const renderer=new T.WebGLRenderer({canvas,antialias:true});
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
  const scene=new T.Scene(),cam=new T.OrthographicCamera(-15,15,10,-10,.1,140);
  const sun=new T.DirectionalLight(0xffefd5,2.2),hemi=new T.HemisphereLight(0xfff9ee,0xa6b1ae,1.9);
  sun.position.set(-9,14,7);sun.castShadow=true;
  Object.assign(sun.shadow.camera,{left:-15,right:15,bottom:-15,top:15,near:.1,far:48});
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.mapSize.set(1536,1536);sun.shadow.normalBias=.025;sun.shadow.bias=-.0005;
  scene.add(sun,hemi);
  const water=ocean(scene);
  terrain(scene);
  const [tent,fire,boat]=structures(scene),items=sites.map((_,i)=>i<5?null:resource(scene,i));
  const people=[person(scene,0),person(scene,1)];
  const light=new T.PointLight(0xff8637,8,7);
  light.position.set(0,1.1,0);fire.add(light);
  const embers=Array.from({length:24},(_,i)=>{
    const m=new T.Mesh(new T.IcosahedronGeometry(1,0),new T.MeshBasicMaterial({color:i%2?0xffd41f:0xff6612}));
    fire.add(m);return m;
  });
  const markers=sites.map(()=>{
    const m=new T.Mesh(new T.OctahedronGeometry(1),new T.MeshBasicMaterial({color:0xfff56a}));
    scene.add(m);return m;
  });
  let scale=20,x=-6,z=0,tilt=.65,offset=0;
  function resize(){
    renderer.setPixelRatio(min(2,devicePixelRatio,1800/innerWidth));
    renderer.setSize(innerWidth,innerHeight,false);
  }
  addEventListener('resize',resize);resize();
  const project=(x,y,z)=>v(x,y,z).project(cam);
  function draw(s,t,dt,menu){
    const [a,b]=s.people,aspect=innerWidth/innerHeight;
    const day=menu?1:min(1,max(0,(cos(s.time*tau/135-.35)+.53)*1.05));
    const dusk=1-Math.abs(day*2-1);
    sun.intensity=.37+day*1.7;hemi.intensity=1.15+day*.92;
    sun.color.copy(c('#96cfff')).lerp(c('#fff0d6'),day).lerp(c('#ff8b35'),dusk*.75);
    hemi.color.copy(c('#516aee')).lerp(c('#fffaff'),day);
    hemi.groundColor.copy(c('#583974')).lerp(c('#ede0be'),day);
    water.day.value=day;water.time.value=t;
    tent.visible=menu||s.stage>0;fire.visible=menu||s.stage>1;boat.visible=menu||s.stage>3;
    light.intensity=(8+sin(11*t)*2)*(1.8-day);
    embers.forEach((el,j)=>{
      const u=(t*(.66+.12*sin(j))+j*.467)%1,r=j<14?.38*(1-u):.047;
      el.position.set(.39*cos(j+u),.22+u*(j<14?1.2:2.3),.31*sin(j-u));
      el.scale.set(r,r*1.4,r);
    });
    items.forEach((g,i)=>{
      if(g)g.visible=s.cool[i]<=s.time;
      const m=markers[i];
      m.visible=!menu&&!s.won&&(i===station[s.stage]||i>=3&&s.cool[i]<=s.time);
      const target=i===station[s.stage];
      m.position.set(sites[i][0],(target?2.15:1.72)+sin(t*3+i)*.14,sites[i][1]);
      m.scale.setScalar(target?.32:.137);m.rotation.y=t*2;
      m.material.color.set(i===3||i===4?0x00ffff:target?0xff591b:0xffffc3);
    });
    offset=s.won?min(offset+dt*2.6,9):0;
    boat.position.set(1.3+sin(t)*.08,.21+.045*sin(2*t),8.6+offset);
    boat.rotation.z=.026*sin(t*2);
    people.forEach((draw,i)=>draw(s.won?{...s.people[i],x:i?2:.65,z:9+offset}:s.people[i],t,s.won));
    const blend=1-Math.exp(-5.3*dt);
    const goal=menu?max(19.65,31/aspect):max(14,Math.abs(a.z-b.z)*1.18+7,(Math.abs(a.x-b.x)+10)/aspect);
    scale+=(goal-scale)*blend;
    tilt+=((menu?.66:.89)-tilt)*blend;
    x+=((menu?-scale*aspect*.178+sin(t*.23)*.5:(a.x+b.x)/2)-x)*blend;
    z+=((menu?.45:(a.z+b.z)/2+offset)-z)*blend;
    const pan=menu?sin(t*.16)*.09:0;
    cam.position.set(x+pan*50,50*sin(tilt),z+50*cos(tilt));cam.lookAt(x,0,z);
    cam.top=scale*.5;cam.bottom=-cam.top;cam.right=cam.top*aspect;cam.left=-cam.right;
    cam.updateProjectionMatrix();renderer.render(scene,cam);
  }
  return {draw,project};
}

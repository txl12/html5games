import * as THREE from './three.js';

// Geometry is batched per island. Only moving pieces need their own draw call.
export function createSky(scene, platforms) {
  let seed = 570368;
  const random = () => (seed = (Math.imul(1664525,seed)+1013904223)>>>0)/4294967296;
  const range = (a,b) => a+(b-a)*random();
  const pick = a => a[Math.floor(random()*a.length)];
  const {sin, cos, PI} = Math, TAU = 2*PI;
  const V = (x,y,z) => new THREE.Vector3(x,y,z);
  const C = c => new THREE.Color(c);
  const sun = new THREE.DirectionalLight(0xffefc9,2.1);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, {left:-11,right:11,bottom:-10,top:10,near:1,far:53});
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.mapSize.set(1536,1536);
  sun.shadow.bias = -.00035;
  sun.shadow.normalBias = .025;
  const rim = new THREE.DirectionalLight(0xfff3dc,1.22);
  rim.position.set(1,3,-5);
  scene.add(new THREE.HemisphereLight(0xe0f7ff,0xc1baf5,1.85),sun,sun.target,rim);
  scene.background = C(0xffefd4);
  scene.fog = new THREE.FogExp2(0xb9e5ff,.019);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(110,32,20),new THREE.ShaderMaterial({
    side:THREE.BackSide,depthWrite:false,
    vertexShader:'varying vec3 eye;void main(){eye=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position.z=gl_Position.w;}',
    fragmentShader:`varying vec3 eye;void main(){
      vec3 d = normalize(eye);
      float h = smoothstep(-.49,.06,d.y);
      vec3 sky = mix(vec3(1.,.83,.58),vec3(.40,.827,1.),smoothstep(0.,.65,h));
      sky = mix(sky,vec3(.048,.453,.96),smoothstep(.49,1.,h));
      sky += vec3(1.,.8,.38)*pow(max(dot(d,normalize(vec3(.58,.06,-1.))),.0),9.)*.52;
      gl_FragColor=vec4(sky,1.);
      #include <colorspace_fragment>
    }`
  }));
  sky.renderOrder=-1;scene.add(sky);

  const surface = new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide});
  const painted = new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide});
  const clock = {value:0};
  surface.onBeforeCompile=shader=>{
    shader.uniforms.gust=clock;
    shader.vertexShader='uniform float gust;attribute float wind;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>',
      'vec3 transformed=position; transformed.x+=wind*(sin(gust*2.6+position.x*2.+position.z)*.6+sin(gust*4.+position.z*4.)*.32+.2);'
    );
  };
  let position=[], normal=[], color=[], wind=[];
  const finish = (x=0,y=0,z=0,mat=surface,shadow=false)=>{
    const geo = new THREE.BufferGeometry();
    for(const [name,data] of Object.entries({position,normal,color,wind})){
      geo.setAttribute(name,new THREE.Float32BufferAttribute(data,name==='wind'?1:3));
    }
    const obj=new THREE.Mesh(geo,mat);
    obj.position.set(x,y,z);
    obj.castShadow=obj.receiveShadow=shadow;
    scene.add(obj);
    position=[];normal=[];color=[];wind=[];
    return obj;
  };
  const boxGeo=new THREE.BoxGeometry().toNonIndexed();
  const stoneGeo=new THREE.DodecahedronGeometry(1);
  const dotGeo=new THREE.IcosahedronGeometry(1);
  const smoothGeo=new THREE.SphereGeometry(1,12,9).toNonIndexed();
  const puffGeo=new THREE.SphereGeometry(1,10,7).toNonIndexed();
  const tubeGeo=new THREE.CylinderGeometry(1,1,1,7).toNonIndexed();
  const pineGeo=new THREE.CylinderGeometry(.13,1,1,8).toNonIndexed();
  const taperGeo=new THREE.CylinderGeometry(1,.62,1,9).toNonIndexed();
  const up=V(0,1,0), p=V(), n=V();
  function shape(g,x,y,z,sx,sy,sz,c,rot,sway=0){
    const pos=g.attributes.position,norm=g.attributes.normal;
    const q=typeof rot==='number' ? new THREE.Quaternion().setFromAxisAngle(V(0,0,1),rot):rot;
    const calc=typeof c==='function', tint=calc?null:C(c);
    for(let i=0;i<pos.count;i++){
      p.fromBufferAttribute(pos,i);n.fromBufferAttribute(norm,i);
      const dy=p.y;
      p.set(p.x*sx,p.y*sy,p.z*sz);
      n.set(n.x/sx,n.y/sy,n.z/sz).normalize();
      if(q){p.applyQuaternion(q);n.applyQuaternion(q);}
      position.push(p.x+x,p.y+y,p.z+z);normal.push(n.x,n.y,n.z);
      const k=calc?c(dy,n,p):tint;
      color.push(k.r,k.g,k.b);wind.push(sway*(dy+.75));
    }
  }
  const box=(...a)=>shape(boxGeo,...a);
  const rock=(...a)=>shape(stoneGeo,...a);
  const dot=(...a)=>shape(dotGeo,...a);
  const pine=(...a)=>shape(pineGeo,...a);
  function pole(x,y,z,x2,y2,z2,r,c){
    const axis=V(x2-x,y2-y,z2-z);
    shape(tubeGeo,(x+x2)/2,(y+y2)/2,(z+z2)/2,r,axis.length(),r,c,new THREE.Quaternion().setFromUnitVectors(up,axis.normalize()));
  }
  function tri(a,b,c,tint,w=0){
    const N=V(...b).sub(V(...a)).cross(V(...c).sub(V(...a))).normalize();
    const k=C(tint);
    position.push(...a,...b,...c);
    for(let j=0;j<3;j++){normal.push(N.x,N.y,N.z);color.push(k.r,k.g,k.b);wind.push(j===2?w:0);}
  }

  // High altitude cloud banks. A local light ramp keeps the silhouettes soft.
  const light=V(-.54,.81,.23);
  const cloudTint=(y,n)=>C(0x75b1ed).lerp(C(0xfffcf0), Math.max(0,Math.min(1,.42+y*.25+n.dot(light)*.36)));
  for(let row=0;row<3;row++){
    const z=[-58,-27,-9][row];
    for(let i=-5;i<14;i++){
      const x=i*7, y=[-15,-11,-7.95][row]+range(-2,2.6);
      const r=[7,4.8,3.6][row]*range(.62,1.4);
      for(let j=0;j<4;j++){
        const k=j===0?1:range(.4,.8);
        shape(puffGeo,x+(j===0?0:range(-.91,.91)*r),y-(1-k)*r*.54,z+range(-2,2),k*r*1.35,k*r,k*r,cloudTint);
      }
    }
    finish(0,0,0,painted);
  }
  for(let i=-5;i<15;i++){
    const h=range(9,20),x=i*6,z=range(-45,-36);
    const hill=(y,n)=>C(0x82b1d6).lerp(C(0x509ab0),.65-n.x*.29-y*.4);
    pine(x,-23+h/2,z,range(4,10),h,7,hill,range(-.12,.12));
  }
  finish(0,0,0,painted);

  const mills=[],airships=[];
  function fir(x,y,z,h,far=false){
    const shades=far?[0x246b74,0x328e78,0x65ba6e]:[0x136452,0x238455,0x4aa854];
    pole(x,y,z,x,y+h*.56,z,.054*h,0x774436);
    for(let j=0;j<3;j++){
      const w=h*(.28-.044*j);
      pine(x,y+h*(.42+.185*j),z,w,h*.455,w,shades[j],.05*j,.02*j);
    }
  }
  for(let i=-1;i<7;i++){
    const x=i*13+6,y=range(-4,.9)+i*.63,z=range(-22,-14);
    const w=range(1.75,3.36);
    rock(0,-1.45,0,w,2,w*.68,0x788a9f);
    for(let j=0;j<9;j++){
      const a=j/9*TAU;
      shape(taperGeo,cos(a)*w*.74,-1.55,sin(a)*w*.4,.95,range(2.1,2.8),1,pick([0x6e8aa1,0x94a5a6,0x78939e]));
    }
    rock(0,-.22,0,w*1.23,.56,w*.8,0x79bb50);
    for(let j=0;j<6;j++)fir((random()<.5?1:-1)*range(.42,.92)*w,-.05,range(-1,.3),range(.7,2.5),true);
    if(i%2===0){
      shape(pineGeo,0,1.35,0,1.27,5,1.27,0xffe9b9);
      pine(0,2.88,0,.94,1.18,.94,0xe65540);
      for(let j=0;j<3;j++)box(0,.55+j*.63,.81-j*.13,.22,.32,.2,0x274968);
      finish(x,y,z);
      for(let j=0;j<4;j++){
        const a=j*PI/2;
        box(-sin(a),cos(a),0,.13,2,.08,0x613b31,a);
        box(-sin(a)*1.33,cos(a)*1.33,.04,.42,1.42,.08,0xfff4db,a);
        box(-sin(a)*1.85,cos(a)*1.85,.1,.42,.16,.08,0xc45039,a);
      }
      rock(0,0,.22,.29,.29,.21,0xd5804a);
      mills.push(finish(x,y+2.4,z+.96));
    }else finish(x,y,z);
  }
  function balloon(x,y,z,r,c){
    const pos=smoothGeo.attributes.position;
    const swatches=[];
    for(let j=0;j<pos.count;j+=3){
      const angle=Math.atan2(pos.getZ(j)+pos.getZ(j+1)+pos.getZ(j+2),pos.getX(j)+pos.getX(j+1)+pos.getX(j+2));
      const tone=C(sin(angle*6)>0?c:0xffedbb);
      swatches.push(tone,tone,tone);
    }
    let point=0;
    shape(smoothGeo,0,0,0,r,r*1.17,r,()=>swatches[point++]);
    shape(taperGeo,0,-1.06*r,0,.58*r,.38*r,.58*r,c);
    for(const sign of [-1,1])pole(.33*r*sign,-r,0,.22*r*sign,-1.71*r,0,.02*r,0x563b2f);
    box(0,-1.75*r,0,.54*r,.43*r,.54*r,0x9e5429);
    box(0,-1.56*r,0,.62*r,.08*r,.6*r,0xffbf52);
    airships.push({mesh:finish(x,y,z),x,y});
  }
  for(let i=0;i<5;i++)balloon(i*13+1.4,2.95+i*1.14,-9-i%2*4,range(.68,1.06),i%2?0x2488cf:0xff5845);

  // Rounded outlines share the same plan, so bevels, turf and sod stay watertight.
  function meadow(w,d,depth){
    const profile=[[0,.14,.02,0x90c93b],[-.09,.035,.02,0xb6da38],[-.25,0,.08,0x78b82d],[-.39,.035,.13,0x438342],
      [-.43,.09,.14,0x894832],[-.6,.105,.13,0xb67149],[-.75,.125,.1,0x724535]];
    let last;
    for(const [height,trim,noise,tint] of profile){
      const next=[];
      for(let side=0;side<4;side++){
        const angle=side*PI*.5,rad=.36-trim;
        for(let j=0;j<5;j++){
          const a=angle+j*PI/8;
          next.push([Math.sign(cos(angle+PI/4))*(w/2-.36)+rad*cos(a),
            height+noise*range(-1,0),Math.sign(sin(angle+PI/4))*(d/2-.36)+rad*sin(a)]);
        }
      }
      for(let i=0;i<next.length;i++){
        const j=(i+1)%next.length;
        if(!last)tri(next[j],next[i],[0,0,0],tint);
        else {
          tri(last[i],last[j],next[i],tint);tri(last[j],next[j],next[i],tint);
        }
      }
      last=next;
    }
    const count=Math.ceil(w/.85);
    for(let j=0;j<count;j++){
      const x=(j+.5)*w/count-w*.5;
      for(let k=-1;k<=1;k++){
        const h=(1.3+depth*range(.6,1.25))*(1-Math.abs(x)/w*.7);
        const tint=pick([0x745e69,0x735663,0x96766c,0x8f6960,0x80564b]);
        const col=(y)=>C(tint).lerp(C(0x433854),.48-y*.8);
        shape(taperGeo,x*.82,-.59-h*.5,k*.75,.65,h,.69,col,-.136*x);
        if(k===1){
          rock(x*.84,-.68-h*.76,.85,range(.33,.55),.48,.44,0x57475b,range(-.6,.6));
          if(random()<.49)rock(x,-1.04,1.32,.37,.17,.17,0x558039);
        }
      }
      for(let j=0;j<3;j++){
        const len=range(.1,.8);
        const X=x+j*.08-.12,Z=d/2-.035;
        rock(X,-.27-len*.32,Z,.11,len*.62,.09,pick([0x83b637,0x5b9b33,0x3d872c]),0,.025);
      }
    }
  }
  function flowers(x,z,k){
    const h=range(.18,.34)*k;
    tri([x-.029,0,z],[x+.029,0,z],[x,h,z],0x318839,.021);
    if(random()<.38){
      for(let i=0;i<5;i++){
        const a=i*TAU/5;
        dot(x+.056*cos(a)*k,h+.056*sin(a)*k,z,.049*k,.049*k,.038*k,0xfffbee,0,.018);
      }
      dot(x,h,z+.03,.042,.042,.04,0xffa207,0,.018);
    }else dot(x,h,z,.069*k,.073*k,.067*k,pick([0xffb600,0xff6142,0xffd326]),0,.03);
  }
  function fence(x,y,z,w){
    for(let j=0;j<2;j++)box(x,y+.21+j*.22,z,w,.12,.071,0xe49b53,.018*j);
    for(let j=-1;j<=1;j++){
      box(x+j*w*.44,y+.31,z+.06,.12,.62,.13,0xad6636,j*.05);
      box(x+j*w*.44-j*.014,y+.56,z+.06,.136,.086,.148,0xf8cd77,j*.05);
      dot(x+j*w*.44,y+.43,z+.13,.035,.035,.025,0x563934);
    }
  }
  function sign(x,z){
    box(x,.51,z,.14,1.02,.14,0x945231,.06);
    box(x,.81,z+.085,.86,.43,.1,0xa15331,-.09);
    box(x,.81,z+.13,.81,.38,.08,0xffad30,-.09);
    box(x-.045,.81,z+.18,.43,.088,.025,0xfff7db,-.09);
    for(const j of [-1,1])box(x+.115,.797+j*.073,z+.18,.27,.09,.025,0xfff7db,-j*.72-.09);
  }
  const islands=[],banners=[];
  for(const [i,isle] of platforms.entries()){
    const {x,y,w,kind}=isle,h=w*.5;
    if(kind==='lift'){
      box(0,-.21,0,w-.05,.36,2.65,0x65485a);
      for(let j=-4;j<=4;j++)box(0,-.078,j*.3,w,.15,.286,j%2?0xf6ae46:0xffc360);
      for(const j of [-1,1]){
        box(h*.72*j,-.25,0,.18,.43,2.83,0x246582);
        for(let k=0;k<2;k++){
          box(.104*j,-.23-k*.23,1.344,.26,.094,.04,0xffee6a,-j*.68);
          shape(taperGeo,h*.55*j,-.48,k*1.52-.76,.28,.34,.28,0x36608e);
          rock(h*.55*j,-.66,k*1.52-.76,.21,.15,.21,0x78faff);
        }
      }
    }else{
      meadow(w,3.2,Math.min(2,w*.42));
      for(let j=0;j<w*18;j++){
        const X=range(-h+.16,h-.16),Z=(j%2?1:-1)*range(.95,1.52);
        for(let k=0;k<3;k++){
          const u=X+k*.048;
          tri([u-.043,0,Z],[u+.043,0,Z],[u+range(-.07,.1),range(.064,.24),Z+.056],pick([0x599d2f,0xbcdf3b,0x73ad31]),.06);
        }
        if(j%4===1)flowers(X,Z,Z>0?.78:1.18);
      }
      for(let j=0;j<12;j++){
        const X=range(-h*.94,h*.94),r=range(.1,.44);
        rock(X,r*.39,-1.21,r,r,r,pick([0x549e42,0x89b72b,0x296f40]),0,.016);
      }
      for(let j=0;j<w*5;j++){
        rock(range(-h+.25,h-.25),-.014,range(-.46,.51),range(.09,.31),.026,range(.05,.24),pick([0xc8da54,0xafce3b,0xd5d564]));
      }
      if(kind==='start'){
        fir(-h+.62,0,-.96,3.38);fir(-h+1.4,0,-1.26,2.12);fir(-h+.32,0,.22,1.64);
        fence(-.46,0,-.98,2.46); sign(h-.73,-.83);
      }else if(kind==='finish'){
        for(const side of [-1,1]){
          fir(1.94*side,0,-1.36,2.76);
          box(1.39*side,1.47,-.85,.21,3.02,.22,0xa44e26);
          for(let j=0;j<6;j++)box(1.39*side,.36+j*.46,-.85,.225,.22,.235,0xffe6a8);
          rock(1.39*side,3.1,-.85,.22,.28,.22,0xffba21);
        }
        box(0,2.54,-.84,2.86,.62,.19,0xee493c);
        for(let j=-6;j<=6;j++)for(let k=0;k<2;k++){
          box(j*.211,2.43+k*.211,-.727,.211,.211,.05,(j+k)%2?0xfffbe8:0x253355);
        }
      }else if(kind==='camp'){
        fir(-h+.49,0,-1.23,2.3);
        fence(-.46,0,-.97,1.14);
        box(.16,.32,-1.08,.12,.64,.12,0x754525);
        box(.16,.67,-1.08,.43,.39,.48,0xffb328);
        pine(.16,.95,-1.08,.45,.32,.45,0xc3442a);
        box(.16,.67,-.83,.25,.27,.05,0xfffa9a);
      }else if(i%3===1)fence(0,0,-1.15,w-.4);
      else if(i%3===2)fir(-h+.44,0,-1.23,1.63);
      else sign(.25,-1);
    }
    if(kind==='camp'||kind==='finish'||kind==='start'){
      const X=kind==='start'?-1.36:kind==='finish'?1.4:.82;
      pole(X,0,-1.25,X,3.08,-1.25,.046,0x834421);
      rock(X,3.13,-1.25,.104,.125,.104,0xffcf2c);
      islands.push(finish(x,y,0,surface,true));
      for(let j=0;j<9;j++){
        const u=j*.111,v=(j+1)*.111,top=a=>[a,-.11*a,0],bottom=a=>[a,-.58+.38*a,0];
        tri(top(u),bottom(u),top(v),0xffffff);
        tri(bottom(u),bottom(v),top(v),0xffffff);
      }
      const mat=new THREE.MeshLambertMaterial({side:THREE.DoubleSide});
      banners.push({obj:finish(x+X,y+3,-1.25,mat),i});
    }else islands.push(finish(x,y,0,surface,true));
  }
  const dust=new THREE.InstancedMesh(dotGeo,new THREE.MeshBasicMaterial({color:0xfffdac}),180);
  const M=new THREE.Matrix4();
  dust.frustumCulled=false;scene.add(dust);
  return (time,camera,checkpointIndex)=>{
    clock.value=time;
    sky.position.copy(camera.position);
    const focus=Math.round(camera.position.x*10)/10;
    sun.position.set(focus-9,19,5);
    sun.target.position.set(focus,2,0);
    for(const o of mills)o.rotation.z=time*.42;
    for(const {mesh,x,y} of airships){
      mesh.position.y=y+sin(time*.51+x)*.24;
      mesh.position.x=x+sin(time*.32+x)*.83;
      mesh.rotation.z=.086*cos(time*.39+x);
    }
    for(let i=0;i<islands.length;i++)islands[i].position.y=platforms[i].y;
    for(const {obj,i} of banners){
      obj.material.color.setHex(i<=checkpointIndex?0xf53822:0x2c87ef);
      const attr=obj.geometry.attributes.position;
      for(let j=0;j<attr.count;j++)attr.setZ(j,Math.sin(attr.getX(j)*8-time*6)*attr.getX(j)*.11);
      attr.needsUpdate=true;
    }
    for(let j=0;j<dust.count;j++){
      const x=((j*16.3951+time*.38)%72)-9;
      const r=.012*(1.06+sin(j+time*2));
      dust.setMatrixAt(j,M.makeScale(r,r,r).setPosition(x,x*.1+sin(j*49+time*.54)*3,cos(j*34)*3));
    }
    dust.instanceMatrix.needsUpdate=true;
  };
}

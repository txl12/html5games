import * as T from './three.js';
import {tau,turns,count,target} from './garden.js';

const {sin,cos,PI,max,min,pow,sqrt}=Math;
const V=(...xyz)=>new T.Vector3(...xyz);
const rgb=c=>new T.Color(c);
const at=(u,v,r)=>V(sin(u)*cos(v)*r,sin(v)*r,cos(u)*cos(v)*r);
const axis=V(0,1,0);
const Orient=(u,v)=>new T.Quaternion().setFromUnitVectors(axis,at(u,v,1));
const round=new T.SphereGeometry(1,16,10),soft=new T.SphereGeometry(1,9,6);
const block=new T.BoxGeometry(),pine=new T.CylinderGeometry(.04,1,1,10);
const cylinder=new T.CylinderGeometry(1,1,1,12);
const lamp=new T.TorusGeometry(1,.066,6,48);
const paint=new T.MeshPhongMaterial({vertexColors:true,shininess:13,specular:0x191634});
const lightPaint=new T.MeshBasicMaterial({vertexColors:true});
const cream=0xfff5d7,brown=0x8b4a38,ink=0x222541,leaf=0x279171,gold=0xffb635;
const warm=0xff8c1b,cool=0x3beaff;
let seed=3821;
const ran=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
const R=(a,b)=>a+ran()*(b-a),choice=a=>a[Math.floor(ran()*a.length)];

// Merge the geometry of each landmass into a single draw call.
class Model{
  constructor(){this.p=[];this.n=[];this.t=[];this.i=[];this.origin=V();this.rot=new T.Quaternion();}
  place(u,v,r,spin=0){
    this.origin=at(u,v,r);
    this.rot=Orient(u,v).multiply(new T.Quaternion().setFromAxisAngle(axis,spin));
  }
  add(g,color,x,y,z,w,h,d,rz=0,ry=0,rx=0){
    const q=new T.Quaternion().setFromEuler(new T.Euler(rx,ry,rz)).premultiply(this.rot);
    const m=V(x,y,z).applyQuaternion(this.rot).add(this.origin);
    const c=rgb(color),a=g.attributes.position,n=g.attributes.normal,off=this.p.length/3;
    const v=V();
    for(let j=0;j<a.count;j++){
      v.set(a.getX(j)*w,a.getY(j)*h,a.getZ(j)*d).applyQuaternion(q).add(m);
      this.p.push(v.x,v.y,v.z);
      v.set(n.getX(j)/w,n.getY(j)/h,n.getZ(j)/d).normalize().applyQuaternion(q);
      this.n.push(v.x,v.y,v.z);
      this.t.push(c.r,c.g,c.b);
    }
    for(const i of g.index.array)this.i.push(i+off);
  }
  orb(...a){this.add(soft,...a);}
  box(...a){this.add(block,...a);}
  pole(...a){this.add(cylinder,...a);}
  mesh(parent,mat=paint){
    const g=new T.BufferGeometry();
    for(const [n,a] of [['position',this.p],['normal',this.n],['color',this.t]])g.setAttribute(n,new T.Float32BufferAttribute(a,3));
    g.setIndex(this.i);const o=new T.Mesh(g,mat);parent.add(o);return o;
  }
  tree(h,c,kind=0){
    this.pole(brown,0,h*.25,0,h*.082,h*.62,h*.082);
    if(kind===0){
      for(let j=0;j<3;j++){
        const r=h*(.31-j*.05);
        this.add(pine,rgb(c).multiplyScalar(.79+j*.18),0,(.43+j*.2)*h,0,r,h*.51,r);
      }
    }else{
      this.orb(c,0,.62*h,0,.4*h,.49*h,.4*h);
      for(let i=0;i<5;i++){
        const a=i*1.256;
        this.orb(kind===1?gold:0xffebee,cos(a)*.315*h,.66*h+sin(a*2)*.17*h,sin(a)*.32*h,.063*h,.073*h,.062*h);
      }
    }
  }
  house(){
    this.box(cream,0,.23,0,.57,.55,.54);
    this.box(brown,0,.06,0,.63,.09,.59);
    this.box(0x674853,0,.159,.282,.14,.3,.033);
    this.box(0xffb12b,0,.208,.304,.07,.072,.019);
    for(const s of [-1,1]){
      this.box(0xd94939,s*.176,.555,0,.54,.116,.745,-s*.79);
      this.box(0xff7753,s*.176,.555,.37,.54,.132,.041,-s*.79);
      this.box(brown,s*.287,.267,0,.03,.19,.24);
      this.box(gold,s*.305,.267,0,.02,.152,.2);
    }
    this.box(cream,0,.42,.01,.38,.38,.53,PI/4);
    this.box(0x87454a,.19,.713,-.113,.11,.383,.126);
    this.box(brown,.19,.903,-.113,.15,.05,.15);
  }
  tower(){
    this.pole(0x974450,0,.07,0,.263,.18,.263);
    for(let j=0;j<4;j++)this.pole(j%2?cream:0xe3484a,0,.254+j*.18,0,.208-j*.015,.185,.208-j*.015);
    this.pole(ink,0,.92,0,.25,.08,.25);
    this.pole(0xffde4b,0,1.07,0,.175,.21,.175);
    this.add(pine,0xf14336,0,1.286,0,.278,.264,.278);
    this.orb(gold,0,1.438,0,.063,.063,.063);
  }
}

function background(scene){
  const cv=document.createElement('canvas');cv.width=1900;cv.height=1080;
  const g=cv.getContext('2d');
  g.fillStyle='#09142f';g.fillRect(0,0,1900,1080);
  function fog(x,y,r,c){
    const grad=g.createRadialGradient(x,y,0,x,y,r);
    grad.addColorStop(0,c);grad.addColorStop(1,'transparent');
    g.fillStyle=grad;g.fillRect(x-r,y-r,r*2,r*2);
  }
  fog(1020,200,1400,'#214986');fog(1500,900,810,'#185982');fog(320,940,760,'#382774');
  g.globalCompositeOperation='screen';
  for(let i=0;i<110;i++){
    const x=R(0,1900);
    fog(x,960-x*.49+R(-120,120),R(60,340),i%3?'#695bba12':'#82eaff14');
  }
  for(let i=0;i<2300;i++){
    let x=R(0,1900),y=i<1700?R(0,1080):940-x*.5+R(-89,89),r=pow(ran(),6)*1.9+.5;
    const c=choice(['#ffffe0','#a1eaff','#ffa2b8']);
    if(r>2){fog(x,y,14,c+'6e');g.globalAlpha=.3;g.fillStyle=c;g.fillRect(x-7,y,14,1);g.fillRect(x,y-8,1,16);}
    g.globalAlpha=R(.28,1);
    g.fillStyle=c;g.beginPath();g.arc(x,y,r,0,tau);g.fill();g.globalAlpha=1;
  }
  const texture=new T.CanvasTexture(cv);texture.colorSpace=T.SRGBColorSpace;scene.background=texture;
}

function haloTexture(){
  const cv=document.createElement('canvas');cv.width=cv.height=128;
  const g=cv.getContext('2d'),grad=g.createRadialGradient(64,64,0,64,64,64);
  for(const [a,b] of [[0,'#fff'],[.13,'#ffffffb0'],[.36,'#ffffff4c'],[1,'#ffffff00']])grad.addColorStop(a,b);
  g.fillStyle=grad;g.fillRect(0,0,128,128);
  return new T.CanvasTexture(cv);
}
const glow=haloTexture();
function mist(parent,tone,size){
  const s=new T.Sprite(new T.SpriteMaterial({map:glow,color:tone,transparent:true,depthWrite:false,blending:T.AdditiveBlending}));
  s.scale.setScalar(size);parent.add(s);return s;
}

function coast(parent,u,v,w,h){
  const g=new T.BufferGeometry(),p=[],c=[],idx=[];
  const rings=[[1.09,4.006,0x67dcec],[1.034,4.01,0xcffbf4],[1,4.03,0xffdb86],[.92,4.1,0xffe99b],
    [.86,4.131,0x4bb889],[.81,4.166,0x97dc68],[.62,4.197,0xb5db4c],[.31,4.23,0xa4d458],[.005,4.248,0xa7d156]];
  const b=R(0,10),l=54;
  for(let j=0;j<rings.length;j++){
    const [radius,elev,tint]=rings[j];
    for(let k=0;k<l;k++){
      const a=k/l*tau,r=radius*(1+.083*cos(5*a+b)+.066*sin(3*a)+.019*cos(8*a));
      const pt=at(u+w*cos(a)*r,v+h*sin(a)*r,elev);
      p.push(...pt.toArray());c.push(...rgb(tint).toArray());
      const a0=j*l+k,a1=j*l+(k+1)%l;
      if(j>0)idx.push(a0-l,a1-l,a0,a1-l,a1,a0);
    }
  }
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('color',new T.Float32BufferAttribute(c,3));
  g.setIndex(idx);g.computeVertexNormals();
  parent.add(new T.Mesh(g,paint));
}

function mascot(i,parent){
  const o=new T.Group();parent.add(o);
  const c=i?0x1894ff:0xff621e;
  const m=new Model(),eye=new Model();
  m.add(round,c,0,.02,0,.239,.229,.215);
  m.add(round,cream,0,-.01,.094,.203,.185,.17);
  m.add(round,c,0,-.146,0,.168,.159,.131);
  m.add(round,i?0x6ffffe:0xffda5a,0,-.178,.034,.148,.052,.136);
  for(const s of [-1,1]){
    m.orb(ink,s*.076,-.286,.046,.071,.049,.075);
    m.orb(cream,s*.186,-.17,.033,.053,.068,.048,s*.32);
    m.orb(0xff8e78,s*.125,-.043,.22,.032,.016,.013);
    eye.orb(ink,s*.082,.003,.251,.02,.038,.016);
    eye.orb(0xffffff,s*.082-.005,.015,.268,.007,.011,.006);
    if(i)m.orb(c,s*.104,.236,0,.069,.119,.069,-.3*s);
    else m.add(pine,c,s*.129,.209,0,.087,.181,.094,-.34*s);
  }
  m.orb(0x713441,0,-.055,.261,.02,.012,.009);
  m.mesh(o);const eyes=eye.mesh(o);
  return (x,y,t,run)=>{
    const p=at(x,y,4.66);
    p.y+=.054*sin(t*4+i*.8);
    o.position.copy(p);
    o.rotation.z=.1*sin(t*3+i)-.16*run;
    o.scale.setScalar(1.37+.067*sin(t*4+i*.8));
    eyes.scale.y=min(1,Math.abs((t+i)%3.4-1.6)*18+.08);
  };
}

export function world(canvas){
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-8,8,6,-6,.1,90);
  const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
  renderer.setPixelRatio(min(devicePixelRatio,1.8));camera.position.z=19;
  const sun=new T.DirectionalLight(0xffefc2,2.5), ambient=new T.HemisphereLight(0xfff6f7,0xafacff,1.9);
  const fill=new T.DirectionalLight(0x9bfbff,1.6);fill.position.set(4,3,-4);
  scene.add(sun,ambient,fill);
  background(scene);
  const globe=new T.Group();scene.add(globe);
  const land=new T.Group();globe.add(land);
  const ocean=new T.Mesh(new T.SphereGeometry(4,80,54),new T.MeshPhongMaterial({color:0x099eca,emissive:0x023d75,shininess:32,specular:0x66fafa}));
  globe.add(ocean);
  const aura=new T.Mesh(new T.SphereGeometry(4.64,58,42),new T.ShaderMaterial({
    transparent:true,side:T.BackSide,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:'varying float h;void main(){h=abs((normalMatrix*normal).z);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:'varying float h;void main(){gl_FragColor=vec4(.19,.69,1.,min(.45,h*h*2.));}'
  }));
  globe.add(aura);mist(globe,0x4edefe,15).position.z=-6;
  const cosmic=new Model();
  cosmic.add(round,0xff9f79,0,0,0,.54,.54,.54);
  cosmic.add(lamp,0xffdb93,0,0,0,.96,.245,.85,.29);
  const guest=cosmic.mesh(scene);
  const sea=new Model(),clouds=new Model(),distant=new Model(),isles=new Model();
  for(let j=0;j<520;j++){
    sea.place(ran()*tau,R(-1.31,1.32),4.002);
    sea.orb(choice([0x5adfeb,0x0e8bbe,0x43bfd1]),0,0,0,R(.036,.117),.015,R(.009,.032));
  }
  sea.mesh(land);
  for(let j=0;j<18;j++){
    clouds.place(j*2.399,(j%2?1:-1)*R(.49,1.26),R(4.38,4.81));
    for(let k=-2;k<=2;k++){
      clouds.orb(0xf0faff,k*.199,0,R(-.036,.036),.258,(.225-.054*Math.abs(k))*R(.8,1.25),.162);
    }
  }
  const drift=clouds.mesh(globe);
  for(let j=0;j<5;j++){
    const a=j*turns;
    coast(land,a,.809,.683,.555);
    coast(land,a+.47,-.826,.64,.51);
    coast(land,a,0,.313,.232);
    for(let k=0;k<85;k++){
      const up=k%2?1:-1;
      const u=a+(up===1?0:.47)+R(-.45,.45),v=up*(.84+R(-.31,.3));
      const size=R(.37,.98);
      isles.place(u,v,4.143);
      if(k<22)isles.tree(size,choice([0x268969,0x69b442,0x25b187]),k%4===0?1:0);
      else if(k<32){
        isles.orb(choice([0x398d6b,0x9fcb24]),0,.087,0,.202,.2,.217);
      }else{
        isles.orb(choice([0xffbc1c,0xff5f7d,cream]),0,.097,0,.069,.069,.069);
      }
    }
    for(let k=0;k<3;k++){
      isles.place(a-.51+.156*k,1.13+.049*k,4.018);
      const h=k===1?1.34:1.04;
      isles.add(pine,0x8383a5,0,h*.44,0,.471,h,.49);
      isles.add(pine,0xfffaff,0,h*.748,0,.207,h*.434,.214);
    }
    isles.place(a+.21,.928,4.235,.21);
    if(j%2===0)isles.house();else isles.tower();
    isles.place(a+.56,-.86,4.225,-.58);
    isles.house();
    distant.place(a+.51,.021,4.068,R(-.6,.6));
    distant.orb(brown,0,0,0,.191,.062,.09);
    distant.pole(brown,0,.124,0,.014,.25,.014);
    distant.add(pine,cream,-.042,.147,0,.118,.212,.024,-.23);
  }
  isles.mesh(land);const boats=distant.mesh(land);
  const projects=[],pets=[];
  for(let j=0;j<5;j++){
    const garden=new T.Group();land.add(garden);
    garden.position.copy(at(turns*j,0,4.23));garden.quaternion.copy(Orient(turns*j,0));
    const grown=new Model();
    for(const s of [-1,1]){
      grown.origin.set(s*.572,-.05,.063);
      grown.tree(.66,s===1?0xf575a2:0x288568,s===1?2:0);
    }
    grown.origin.set(0,0,0);
    if(j===0)grown.tree(.93,0x76b430,1);
    if(j===1)grown.house();
    if(j===2||j===4)grown.tree(j===2?.79:1.53,0xff80ae,2);
    if(j===3)grown.tower();
    if(j===4){
      for(let k=0;k<9;k++)grown.orb(0xffdb38,.495*sin(k*2.4),R(.79,1.32),.465*cos(k*2.4),.08,.11,.08);
    }
    garden.rotateX(-.69);
    grown.mesh(garden);
    projects.push(garden);
    const bunny=new Model();
    bunny.add(round,cream,0,0,0,.17,.185,.148);
    for(const s of [-1,1]){
      bunny.orb(cream,s*.079,.164,0,.049,.127,.058,-s*.22);
      bunny.orb(ink,s*.072,.008,.142,.014,.021,.017);
      bunny.orb(0xf38973,s*.095,-.03,.133,.026,.012,.018);
    }
    bunny.orb(brown,0,-.024,.147,.015,.014,.009);
    pets.push(bunny.mesh(land));
  }
  const actors=[mascot(0,globe),mascot(1,globe)];
  const gems=[warm,cool].map((c,i)=>{
    const model=new Model();
    model.add(round,c,0,0,0,.174,.174,.174);
    model.add(lamp,i?0x8efafa:0xffdc5e,0,0,0,.245,.245,.29);
    for(let j=0;j<8;j++)model.orb(cream,.307*cos(j*PI/4),.307*sin(j*PI/4),0,.026,.026,.026);
    const gem=model.mesh(globe,lightPaint);
    mist(gem,c,1.6);
    return gem;
  });
  const shrine=new Model();
  shrine.add(lamp,0xfff39e,0,0,0,.976,.716,.52);
  const altar=shrine.mesh(globe,lightPaint);altar.position.z=4.39;
  const light=mist(altar,0xffee75,1.78);
  const confetti=new T.InstancedMesh(new T.OctahedronGeometry(.061),new T.MeshBasicMaterial(),105);
  confetti.frustumCulled=false;globe.add(confetti);
  for(let k=0;k<105;k++)confetti.setColorAt(k,rgb(choice([0xfff8b0,0xff83ab,0xffdd75,0x80fbef])));
  const spark=new T.Object3D();
  let prev=0,yaw=0,phase=0;
  let width,height;
  function resize(){
    width=innerWidth;height=innerHeight;
    renderer.setSize(width,height,false);
  }
  resize();window.addEventListener('resize',resize);
  const rendered=[[-.23,-.22],[.23,-.22]];
  function draw(s,t,menu,spin,night){
    const moving=s.build>0;
    const next=moving&&s.stage<4?min(1,max(0,(s.build-62)/57)):0;
    const dt=min(.1,t-prev);prev=t;
    phase+=dt*(menu?.116:.009);
    const z=menu?max(6.28,9.53*height/width):max(5.99,7*height/width);
    camera.top=z;camera.bottom=-z;camera.right=z*width/height;camera.left=-camera.right;
    camera.updateProjectionMatrix();
    guest.position.set(-camera.right*.913,4.63+.126*sin(t*.62),-1.64);
    globe.position.set(menu?camera.right*.423:0,menu?-.1:-.32,0);
    const ctrl=menu?phase+spin:-turns*(s.stage+next*next*(3-2*next));
    yaw=ctrl;
    land.rotation.y=yaw;
    globe.rotation.z=menu?.143*sin(t*.24)-.19:0;
    globe.rotation.x=menu?.054:0;
    drift.rotation.y=t*.08+yaw;
    boats.rotation.y=.12*sin(t*.157);
    sun.position.set(-4+sin(t*.17),5+cos(t*.17),3.97);
    const dim=night?.83:menu?.04:.25-.23*cos(t*.12);
    sun.intensity=2.64-dim*2.37;
    ambient.intensity=1.95-.93*dim;
    ambient.color.copy(rgb(0xfffaf1)).lerp(rgb(0x767bff),dim);
    for(let j=0;j<5;j++){
      const scale=menu||j<s.stage?1:j===s.stage?min(1,s.build/29):0;
      projects[j].visible=scale>0;projects[j].scale.setScalar(max(scale,.001));
      const p=pets[j];p.visible=scale>0;
      p.position.copy(at(j*turns+.168*sin(t*1.7+j),-.107,4.427+.075*Math.abs(sin(t*3+j))));
      p.rotation.y=j*turns;
    }
    light.material.opacity=.22+.007*s.charge;light.scale.setScalar(2.2+.17*sin(t*3));
    altar.visible=!menu&&!moving;
    for(let i=0;i<2;i++){
      const sign=i?1:-1,player=rendered[i],pos=menu?[sign*.299,-.106]:s.players[i];
      const dx=pos[0]-player[0];
      for(let j=0;j<2;j++)player[j]+=(pos[j]-player[j])*min(1,dt*18);
      actors[i](player[0],player[1],t,min(1,max(-1,18*dx)));
      const g=gems[i];
      const [x,y]=target(s,i);
      const [a,b]=!s.lit[i]?[x,y]:[player[0],player[1]+.127];
      g.position.copy(at(a,b,4.61));g.position.y+=.026*sin(t*3);
      g.rotation.z=t*.74;
      g.visible=!menu&&!moving&&(!s.lit[i]||s.pair<count(s));
      g.scale.setScalar((s.lit[i]?.56:s.pair>=count(s)?.68:1.17)+sin(t*4)*.09);
    }
    confetti.visible=moving&&!menu;
    if(confetti.visible){
      const a=min(1,s.build/92);
      for(let j=0;j<105;j++){
        const q=(2.5+sin(j*4))*sqrt(a);
        spark.position.set(q*cos(j*2.41),q*sin(j*2.41)+a*(1-a),4.78);
        spark.rotation.set(j,t*3+j,j);
        spark.scale.setScalar(1.25*(1-a));spark.updateMatrix();
        confetti.setMatrixAt(j,spark.matrix);
      }
      confetti.instanceMatrix.needsUpdate=true;
    }
    renderer.render(scene,camera);
  }
  function pick(x,y){
    const a=(x/width*2-1)*camera.right,b=(1-y/height*2)*camera.top+.32;
    const v=Math.asin(max(-.54,min(.54,b/4.61)));
    const u=Math.asin(max(-.75,min(.75,a/(4.61*cos(v)))));
    return [u,v];
  }
  return {draw,pick};
}

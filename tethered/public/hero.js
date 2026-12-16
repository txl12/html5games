import * as THREE from './three.js';

// A single vertex-coloured mesh per joint keeps the rig light on mobile.
const shell = new THREE.MeshPhongMaterial({vertexColors:true, shininess:19, specular:0x252538});
const oval = new THREE.SphereGeometry(1,18,12);
const bead = new THREE.SphereGeometry(1,10,7);
const tip = new THREE.CylinderGeometry(.1,1,1,14);
const roll = new THREE.CylinderGeometry(1,1,1,14);
const cord = new THREE.TorusGeometry(1,.19,6,18);
const smile = new THREE.TorusGeometry(1,.18,6,14,Math.PI);

export function createHero(scene,seat){
  const red=!seat, side=red?-1:1;
  const coat=red?0xff3b12:0x1077ff, rim=red?0xb11f0b:0x163cb1;
  const scarf=red?0xffc414:0x42ffc9;
  const ink=0x172139,white=0xfffcf1, fur=red?0xffe5ba:0xfff9e7;
  const amber=0xffb52a,wood=0x8b4321;
  const {PI,sin,cos,abs}=Math;
  let pos=[],norm=[],rgb=[],idx=[];
  function part(g,c,x,y,z,w,h,d,rz=0,rx=0,ry=0){
    const a=g.attributes.position,b=g.attributes.normal;
    const off=pos.length/3;
    const rot=new THREE.Quaternion().setFromEuler(new THREE.Euler(rx,ry,rz));
    const v=new THREE.Vector3(),col=new THREE.Color(c);
    for(let j=0;j<a.count;j++){
      v.set(a.getX(j)*w,a.getY(j)*h,a.getZ(j)*d).applyQuaternion(rot);
      pos.push(v.x+x,v.y+y,v.z+z);
      v.set(b.getX(j)/w,b.getY(j)/h,b.getZ(j)/d).normalize().applyQuaternion(rot);
      norm.push(v.x,v.y,v.z);
      rgb.push(col.r,col.g,col.b);
    }
    for(const i of g.index.array)idx.push(i+off);
  }
  function joint(parent,x,y,z){
    const g=new THREE.BufferGeometry();
    for(const [k,v] of [['position',pos],['normal',norm],['color',rgb]])g.setAttribute(k,new THREE.Float32BufferAttribute(v,3));
    g.setIndex(idx);
    const o=new THREE.Mesh(g,shell);
    o.castShadow=o.receiveShadow=true;
    o.position.set(x,y,z);
    parent.add(o);
    pos=[];norm=[];rgb=[];idx=[];
    return o;
  }
  const ball=(...args)=>part(oval,...args);
  const dot=(...args)=>part(bead,...args);
  const root=new THREE.Group();
  scene.add(root);

  // Quilted jacket, climbing harness, canvas pack and sleeping mat.
  ball(ink,0,-.092,0,.223,.183,.188);
  ball(coat,0,.075,0,.253,.254,.204);
  ball(wood,0,.085,-.2,.239,.264,.129);
  ball(0xe18537,0,.166,-.226,.245,.15,.133);
  part(roll,0x377281,0,.257,-.258,.084,.52,.084,PI/2);
  for(const s of [-1,1]){
    part(roll,ink,s*.142,.257,-.258,.095,.047,.095,PI/2);
    dot(ink,s*.158,.16,.114,.048,.153,.043,s*.24);
    dot(amber,s*.164,.136,.148,.037,.049,.018);
  }
  part(roll,ink,0,-.007,0,.249,.077,.206);
  part(cord,amber,0,.025,.225,.076,.076,.097);
  ball(scarf,0,.266,0,.299,.103,.242);
  const body=joint(root,0,.513,0);

  // The two silhouettes have pointed and rounded ears respectively.
  ball(coat,0,.039,0,.427,.377,.389);
  ball(rim,0,-.044,.073,.415,.32,.386);
  ball(fur,0,-.056,.182,.379,.292,.335);
  for(const s of [-1,1]){
    if(red){
      part(tip,rim,s*.275,.327,-.028,.134,.242,.119,-s*.32);
      part(tip,amber,s*.283,.325,.016,.085,.169,.09,-s*.32);
    }else{
      ball(rim,s*.297,.312,-.03,.135,.148,.098);
      dot(0x61dcff,s*.303,.327,.012,.092,.1,.071);
    }
    dot(ink,s*.409,.008,.024,.055,.132,.132);
    dot(scarf,s*.438,.008,.024,.038,.095,.095);
    dot(0xff8b78,s*.226,-.094,.447,.063,.033,.021,0,0,s*.66);
  }
  // Visor, reflective stripe and brass headlight.
  ball(white,0,.212,.109,.408,.078,.329);
  ball(coat,0,.196,.158,.431,.069,.339);
  part(roll,ink,0,.287,.339,.107,.088,.107,0,PI/2);
  part(roll,amber,0,.287,.39,.089,.031,.089,0,PI/2);
  dot(white,0,.287,.412,.067,.067,.023);
  dot(ink,0,-.068,.52,.035,.022,.015);
  part(smile,ink,0,-.094,.515,.054,.046,.052,PI);
  const head=joint(body,0,.553,.011);
  for(const s of [-1,1]){
    ball(ink,s*.146,0,.452,.044,.078,.028,0,0,s*.36);
    dot(white,s*.146-.009,.032,.481,.015,.018,.01);
  }
  const eyes=joint(head,0,-.018,.039);
  const arms=[], legs=[];
  for(const s of [-1,1]){
    ball(coat,0,-.106,0,.088,.186,.1);
    part(roll,scarf,0,-.214,.006,.097,.059,.097);
    ball(ink,0,-.28,.011,.099,.109,.102);
    dot(ink,-s*.061,-.265,.07,.056,.065,.049);
    arms.push(joint(body,s*.26,.175,.048));
    ball(ink,0,-.068,0,.094,.147,.102);
    ball(wood,0,-.193,.039,.116,.11,.157);
    dot(0x24273c,0,-.25,.039,.118,.052,.16);
    part(roll,amber,0,-.147,.007,.11,.04,.111);
    legs.push(joint(body,s*.119,-.204,0));
  }
  ball(scarf,0,0,-.131,.083,.041,.206);
  const streamer=joint(body,0,.228,-.28);
  ball(scarf,0,0,-.103,.084,.039,.157);
  dot(white,0,.004,-.185,.078,.041,.027);
  const tail=joint(streamer,0,0,-.271);

  let last=0, phase=0, yaw=0, landed=0, prevGround=true;
  return function update(p,time,menu=false){
    const dt=Math.min(.08,Math.max(0,time-last));last=time;
    const t=time+seat*1.98,air=!p.ground,pull=p.pulling&&!menu;
    const speed=menu?0:Math.min(1,abs(p.vx)/5.3);
    phase+=dt*(8+speed*9);
    const step=sin(phase)*speed,breath=sin(t*3.4), wave=menu?sin(t*6):0;
    const facing=menu?-.18*side:pull?-side*.78:p.face*(.44+.65*speed);
    yaw+=(facing-yaw)*(1-Math.exp(-dt*17));
    if(!prevGround&&p.ground)landed=1;
    prevGround=p.ground;landed=Math.max(0,landed-dt*5.6);
    const squash=sin(landed*PI)*.146+(pull&&!air ? .067:0);
    root.position.set(p.x,p.y,0);root.rotation.y=yaw;
    root.scale.set(1+squash*.36,1-squash,1+squash*.36);
    body.position.y=.516+(air?0:abs(step)*.073)+breath*.009;
    body.rotation.x=pull?-.34:air?-.094:.145*speed;
    body.rotation.z=menu?breath*.073:step*.07;
    head.rotation.set(-.244+(pull ? .16:0)+.03*breath-(air?p.vy*.012:0),
      menu ? .081*sin(t*1.4):-yaw*.27,menu ? .08*side:.031*step);
    eyes.scale.y=pull ? .55:Math.max(.045,Math.min(1,abs((t+1)%3.22-.15)*12));
    for(let i=0;i<2;i++){
      const s=i*2-1, waving=menu&&s===side;
      arms[i].rotation.set(pull?-1.24:waving?-.28:air?-.42:step*s*.91,0,
        s*(waving?2.42+wave*.29:pull ? .22:air?1.48+.2*breath:.32+.05*breath));
      legs[i].rotation.set(air?s*.53-.23:pull?s*.53:-step*s*.81,0,s*(pull ? .34:air ? .19:.07));
    }
    streamer.rotation.set(-.66+.7*speed+.13*sin(t*6),.38*sin(t*2),0);
    tail.rotation.set(.39*sin(t*6-.71)-.16,.34*cos(t*3),0);
  };
}


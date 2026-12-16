import * as T from './three.js';
import {catalog,slots} from './decor.js';

const {PI,sin,cos}=Math,tau=PI*2;
const V=(...args)=>new T.Vector3(...args);
const sun=0xffc955,bronze=0x975123,brass=0xe59d36,red=0xd9372b,ink=0x132138,
  jade=0x148985,azure=0x3779b1,ivory=0xffeabc,pink=0xff94a7,oak=0x854126;
const solid=new T.MeshPhongMaterial({vertexColors:true,shininess:26,specular:0x493527,side:T.DoubleSide});
const crystal=new T.MeshPhongMaterial({color:0x8cf4ee,transparent:true,opacity:.19,depthWrite:false,shininess:87,specular:0xffffff});
const lamp=new T.MeshBasicMaterial({vertexColors:true});
const sphere=new T.SphereGeometry(1,13,9),bud=new T.SphereGeometry(1,7,5),cube=new T.BoxGeometry();
const cone=new T.CylinderGeometry(.08,1,1,14),rod=new T.CylinderGeometry(1,1,1,12);
const ring=new T.TorusGeometry(1,.054,6,36);
const cache=new Map();

// Each entry shares its geometry between both sides of the ship and the preview.
function model(id){
  if(cache.has(id))return cache.get(id);
  const root=new T.Group(),parts=[];
  let positions=[],normals=[],colors=[],indices=[];
  function shape(g,c,x,y,z,w,h,d,a=0,rx=0,ry=0){
    const off=positions.length/3,v=V(),tint=new T.Color(c);
    const {position:p,normal:n}=g.attributes;
    const q=typeof a==='number'?new T.Quaternion().setFromEuler(new T.Euler(rx,ry,a)):a;
    for(let j=0;j<p.count;j++){
      v.set(p.getX(j)*w,p.getY(j)*h,p.getZ(j)*d).applyQuaternion(q);
      positions.push(v.x+x,v.y+y,v.z+z);
      v.set(n.getX(j)/w,n.getY(j)/h,n.getZ(j)/d).normalize().applyQuaternion(q);
      normals.push(v.x,v.y,v.z);colors.push(tint.r,tint.g,tint.b);
    }
    for(const i of g.index.array)indices.push(i+off);
  }
  function add(mat=solid,animate=null){
    const g=new T.BufferGeometry();
    for(const [k,v] of [['position',positions],['normal',normals],['color',colors]])
      g.setAttribute(k,new T.Float32BufferAttribute(v,3));
    g.setIndex(indices);
    const mesh=new T.Mesh(g,mat);
    root.add(mesh);
    if(animate)parts.push([root.children.length-1,animate]);
    positions=[];normals=[];colors=[];indices=[];
    return mesh;
  }
  const ball=(...v)=>shape(sphere,...v),dot=(...v)=>shape(bud,...v);
  const box=(...v)=>shape(cube,...v),disc=(...v)=>shape(rod,...v);
  function bar(c,a,b,r){
    const v=b.clone().sub(a),m=b.clone().lerp(a,.5);
    shape(rod,c,m.x,m.y,m.z,r,v.length(),r,new T.Quaternion().setFromUnitVectors(V(0,1,0),v.normalize()));
  }
  function hoop(c,y,r,a=0,x=0){shape(ring,c,0,y,0,r,r,r,a,x);}
  function base(w=.249){
    disc(ink,0,.047,0,w,.094,w);
    disc(brass,0,.092,0,w*1.06,.034,w*1.06);
    disc(oak,0,.129,0,w*.93,.052,w*.93);
    for(let j=0;j<8;j++)dot(sun,w*cos(j*PI/4),.047,w*sin(j*PI/4),.017,.017,.017);
  }
  if(id==='arrow'){
    base();
    disc(bronze,0,.46,0,.038,.656,.038);
    for(let j=0;j<3;j++)disc(sun,0,.2+j*.128,0,.068,.035,.068);
    ball(sun,0,.864,0,.069,.069,.069);add();
    bar(brass,V(-.47,0,0),V(.47,0,0),.029);
    for(const sign of [-1,1]){
      shape(cone,red,-.425,sign*.063,0,.078,.24,.041,-2.02*sign);
      box(sun,-.355,sign*.05,0,.205,.024,.034,-.43*sign);
    }
    shape(cone,sun,.454,0,0,.137,.258,.046,-PI/2);
    ball(red,.031,.046,0,.163,.104,.104,-.157);
    ball(brass,.148,.125,0,.087,.089,.074);
    shape(cone,ivory,.254,.116,0,.04,.124,.041,-PI/2);
    for(const s of [-1,1]){
      dot(ink,.169,.14,s*.061,.017,.017,.017);
      ball(0xff753d,-.073,.183,s*.079,.051,.216,.042,.691);
    }
    add(solid,(o,t)=>o.rotation.y=sin(t*.732)*.57).position.y=.705;
  }else if(id==='orrery'){
    base();disc(brass,0,.248,0,.072,.206,.072);hoop(brass,.689,.428);add();
    ball(0xffbd35,0,.689,0,.155,.155,.155);add(lamp);
    for(const sign of [-1,1]){
      hoop(sign===1?sun:jade,0,.341,0,sign*.922);
      ball(sign===1?0x3dccc9:ivory,.341,0,0,.072,.072,.072);
      add(solid,(o,t)=>o.rotation.y=sign*t*.741).position.y=.689;
    }
  }else if(id==='whale'){
    base();
    bar(brass,V(0,.151,0),V(0,.526,0),.019);add();
    ball(azure,-.082,.045,0,.374,.213,.159,.059);
    ball(0xfff6d8,-.086,-.021,0,.337,.16,.149,.059);
    for(const s of [-1,1]){
      dot(ink,-.297,.054,s*.126,.025,.025,.025);
      ball(0x36aabb,.304,.089,0,.204,.104,.073,.437);
      ball(azure,.471,.21,s*.065,.162,.043,.101,s*.849,0,-s*.552);
      ball(jade,-.035,-.047,s*.139,.149,.042,.12,-.428);
      for(let j=0;j<6;j++)dot(ivory,-.092+j*.052,.16+.055*sin(j*1.28),s*.1,.014,.014,.014);
    }
    for(let j=-1;j<=1;j++)ball(0x71e2ff,-.226+j*.098,.379-.071*Math.abs(j),0,.034,.08,.034,-.44*j);
    add(solid,(o,t)=>{o.rotation.z=.182*sin(t*1.814);o.position.y=.578+.048*cos(t*2);});
  }else if(id==='blooms'){
    box(oak,0,.102,0,1.07,.196,.372);
    for(let j=0;j<4;j++)box(j%2?bronze:brass,0,.041+j*.051,0,1.09,.026,.38);
    for(let j=-4;j<=4;j++){
      const x=j*.116,y=.354+.138*cos(j*1.39),z=.059*sin(j*5.242);
      bar(jade,V(x,.19,0),V(x,y,z),.016);
      dot(0x55953f,x,.264,z,.065,.155,.056,j*.686);
      for(let k=0;k<6;k++)dot(j%2?pink:0xffbc20,x+.067*cos(k*tau/6),y+.067*sin(k*tau/6),z,.054,.058,.05);
      dot(j%2?sun:0xa74711,x,y,z,.062,.062,.072);
    }
    add();
  }else if(id==='mill'){
    box(oak,0,.074,0,.428,.14,.359);
    shape(new T.CylinderGeometry(.59,1,1,12),ivory,0,.385,0,.22,.553,.206);
    disc(brass,0,.529,0,.197,.056,.179);
    shape(cone,red,0,.755,0,.234,.304,.218);
    box(ink,0,.231,.18,.081,.143,.044);
    for(const s of [-1,1])box(azure,.098*s,.413,.135,.041,.058,.045);
    add();
    for(let j=0;j<4;j++){
      const a=j*PI/2;
      for(const [length,c,w,h] of [[.249,bronze,.031,.502],[.318,ivory,.157,.356],[.431,red,.157,.081]])
        box(c,-length*sin(a),length*cos(a),c===bronze?0:.019,w,h,c===red?.047:.034,a);
    }
    ball(brass,0,0,.05,.091,.091,.079);add(solid,(o,t,n,speed)=>o.rotation.z=-t*1.2-speed*.031).position.set(0,.627,.253);
  }else if(id==='lantern'){
    base(.196);disc(jade,0,.256,0,.108,.26,.108);
    for(const y of [.369,.871])disc(brass,0,y,0,.219,.069,.219);
    for(let j=0;j<6;j++)disc(bronze,.18*cos(j*tau/6),.622,.18*sin(j*tau/6),.021,.538,.021);
    shape(cone,jade,0,.999,0,.351,.244,.276);
    ball(sun,0,1.119,0,.061,.086,.061);
    for(const x of [-.262,.262]){
      disc(brass,x,.811,0,.011,.16,.011);ball(red,x,.659,0,.044,.096,.044);
    }
    add();ball(0xffb32e,0,0,0,.166,.269,.166);
    add(lamp,(o,t,n)=>o.scale.setScalar(.77+.224*n+.06*cos(t*4))).position.y=.624;
  }else if(id==='horn'){
    box(oak,0,.143,0,.67,.256,.409);
    for(const y of [.054,.234])box(brass,0,y,0,.694,.039,.427);
    box(bronze,0,.149,.216,.371,.111,.028);
    for(const x of [-.144,0,.144])dot(sun,x,.149,.227,.026,.026,.024);
    bar(brass,V(.214,.25,-.131),V(.214,.536,-.131),.041);
    const funnel=new T.LatheGeometry([[.044,0],[.051,.209],[.088,.317],[.142,.411],[.281,.507],[.338,.514],[.335,.54],[.163,.473],[.037,.246]].map(a=>new T.Vector2(...a)),32);
    shape(funnel,sun,.214,.497,-.134,1,1,1,.875,.763);
    bar(bronze,V(.194,.416,.056),V(.041,.319,.118),.016);add();
    disc(ink,0,0,0,.187,.046,.187);disc(red,0,.025,0,.072,.012,.072);
    dot(ivory,.036,.036,0,.014,.014,.014);
    add(solid,(o,t)=>o.rotation.y=2*t).position.set(-.049,.298,0);
  }else if(id==='sakura'){
    base();bar(oak,V(0,.144,0),V(-.115,.421,0),.074);
    bar(oak,V(-.115,.421,0),V(.141,.691,0),.064);
    for(let j=0;j<6;j++){
      const x=.327*sin(j*1.391),h=.771+.164*cos(j*3.851),z=.132*cos(j*4);
      bar(oak,V(0,.517,0),V(x,h,z),.031);
      ball(j%2?pink:0xed617d,x,h,z,.209,.143,.129);
      for(let k=0;k<9;k++)dot(k%2?0xffb6c4:0xffdbd9,x+.17*cos(k*tau/9),h+.121*sin(k*tau/9),z+.066,.042,.039,.048);
    }
    add();
    for(let i=0;i<3;i++){
      dot(pink,0,0,0,.037,.014,.025);
      add(solid,(o,t)=>{const u=(.36*t+i*.377)%1;o.rotation.z=t*3+i;o.position.set(.36*sin(t+i*4),.815-u*.708,.141);});
    }
  }else{
    base(.35);
    disc(ink,0,.169,0,.352,.054,.352);add();
    ball(ivory,0,.124,0,.29,.13,.116);
    for(const x of [-.151,0,.151])ball(red,x,.124,0,.055,.14-.14*Math.abs(x),.123-.16*Math.abs(x));
    ball(azure,0,-.125,0,.218,.091,.079);
    for(const s of [-1,1])bar(brass,V(s*.151,-.126,0),V(s*.182,.11,0),.01);
    add(solid,(o,t)=>{o.rotation.z=.098*sin(2*t);o.position.y=.488+.032*sin(1.277*t);});
    shape(new T.SphereGeometry(1,24,20,0,tau,0,2.13),ivory,0,.436,0,.426,.529,.426);add(crystal);
  }
  const result={root,parts};cache.set(id,result);return result;
}

// Animation updates only joint transforms. Assets are instantiated lazily.
export function makePiece(id){
  const {root:template,parts}=model(id),root=template.clone();
  return {root,update(t,night=0,speed=0){
    for(const [index,step] of parts)step(root.children[index],t,night,speed);
  }};
}

export function makeFittings(ship){
  const mounts=slots.map(slot=>{
    const pair=[-1,1].map(s=>{
      const mount=new T.Group();
      if(slot.id==='rail'){
        mount.position.set(3.39*s,.464,0);
        mount.rotation.y=s*PI/2;
      }else{
        // The gunwale follows the superellipse used in vessels.js.
        const x=slot.id==='bow'?2.11:1.92;
        const depth=9.1*Math.pow(1-Math.pow(x/3.69,2/.51),.27);
        mount.position.set(s*x,1.006,slot.id==='bow'?-depth:depth);
        mount.rotation.y=s*(slot.id==='bow'?-.474:.369);
      }
      ship.add(mount);return mount;
    });
    return {id:slot.id,pair,installed:null,pieces:[]};
  });
  let phase=0,last=0;
  return (s,clock,night)=>{
    const speed=Math.abs(s.ship.v);
    phase+=Math.max(0,Math.min(.15,clock-last))*speed;
    last=clock;
    for(const mount of mounts){
      const item=s.decor?.fitted?.[mount.id]||null;
      if(mount.installed!==item){
        mount.installed=item;
        const valid=catalog.some(o=>o.id===item&&o.slot===mount.id);
        mount.pieces=[];
        for(const anchor of mount.pair){
          anchor.clear();
          if(!valid)continue;
          const part=makePiece(item);
          anchor.add(part.root);mount.pieces.push(part);
        }
      }
      for(const part of mount.pieces)part.update(clock,night,phase);
    }
  };
}

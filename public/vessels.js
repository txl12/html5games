import * as T from './three.js';

// Metres, Y up, bow towards -Z. Bake rigid decorations together per material.
// Joint transforms stay separate, so the renderer needn't traverse the rivets.
const {PI,sin,cos,sqrt,pow,abs,min,max,atan2}=Math, TAU=PI*2;
const V=(...xyz)=>new T.Vector3(...xyz), C=color=>new T.Color(color);
const up=V(0,1,0), zAxis=V(0,0,1);
const lerp=(a,b,t)=>a+(b-a)*t;
const clamp=x=>max(0,min(1,x));
const rot=(x,y,z)=>new T.Quaternion().setFromEuler(new T.Euler(x,y,z));
function group(parent,x=0,y=0,z=0){
  const g=new T.Group();if(parent)parent.add(g);
  g.position.set(x,y,z);return g;
}
const brass=0xe29636,gold=0xffcb64,pale=0xffe899,old=0x985325;
const mahogany=0x693421,teak=0xba6335,cream=0xffedba,scarlet=0xd82d22;
const navy=0x12294a,blue=0x184365,black=0x14172a,sea=0x11a6aa;

const plain=new T.MeshPhongMaterial({vertexColors:true,shininess:19,specular:0x25202c});
const silk=plain.clone(),wood=plain.clone(),metal=plain.clone();
const glow=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
metal.shininess=56;metal.specular.setHex(0xddd4b4);
metal.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
    vec3 glint = reflect(-normalize(vViewPosition),normal);
    float strip = 1.0-smoothstep(.0,.16,abs(glint.y-.34*glint.x+.4));
    outgoingLight += diffuseColor.rgb * (.2 + .55*strip + .21*max(0.,glint.y));
    #include <opaque_fragment>
  `);
};
function pigments(grain){
  let seed=91;
  const rng=()=>((seed=(seed*16807)%2147483647)/2147483647);
  const N=512,data=new Uint8Array(N*N*4);
  for(let j=0;j<N;j++)for(let i=0;i<N;i++){
    const x=i/N*TAU,y=j/N*TAU;
    const wave=y*27+sin(x+2*sin(y))*.8+.82*cos(x*3+y*4)+.45*cos(2*x-6*y);
    const noise=grain?
      224+10*sin(wave)+7*cos(wave*4)+7*sin(wave*2)+6*sin(y*5+cos(x*2))+12*rng():
      223+(i%4<2?-1:1)*10+(j%4<2?-1:1)*9+16*rng()+6*cos(x*18)*sin(y*19);
    const k=(j*N+i)*4;
    data[k]=data[k+1]=data[k+2]=min(255,noise);data[k+3]=255;
  }
  const tex=new T.DataTexture(data,N,N);
  tex.wrapS=tex.wrapT=T.RepeatWrapping;
  tex.minFilter=T.LinearMipMapLinearFilter;tex.magFilter=T.LinearFilter;
  tex.generateMipmaps=true;tex.anisotropy=4;tex.needsUpdate=true;return tex;
}
wood.map=pigments(true);wood.bumpMap=wood.map;wood.bumpScale=.008;wood.shininess=15;
silk.map=pigments(false);silk.bumpMap=silk.map;silk.bumpScale=.002;silk.side=T.DoubleSide;
const round=new T.SphereGeometry(1,16,11),small=new T.SphereGeometry(1,7,5);
const roll=new T.CylinderGeometry(1,1,1,16),peg=new T.CylinderGeometry(1,1,1,7);
const cube=new T.BoxGeometry(),disc=new T.CylinderGeometry(1,1,1,40);
const point=new T.CylinderGeometry(.05,1,1,12);
const ringCache=new Map();
function hoop(radius,r,tess){
  const key=radius+'_'+r+'_'+tess;
  if(!ringCache.has(key))ringCache.set(key,new T.TorusGeometry(radius,r,5,tess));
  return ringCache.get(key);
}
function grid(w,h,sample,flip=false){
  const g=new T.BufferGeometry(),xyz=[],uv=[],i=[];
  for(let j=0;j<=h;j++)for(let k=0;k<=w;k++){
    const u=k/w,v=j/h;
    const a=sample(u,v);xyz.push(a.x,a.y,a.z);uv.push(u,v);
    if(k===w||j===h)continue;
    const n=j*(w+1)+k;
    if(flip)i.push(n,n+w+1,n+1,n+1,n+w+1,n+w+2);
    else i.push(n,n+1,n+w+1,n+w+1,n+1,n+w+2);
  }
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setIndex(i);g.computeVertexNormals();return g;
}
const line=(a,b,n,fn)=>Array.from({length:n+1},(_,i)=>fn(lerp(a,b,i/n)));
class Batch{
  constructor(){this.parts=new Map();}
  add(g,mat,tint,p=V(),dim=[1,1,1],q=null,repeat=[1,1]){
    if(!this.parts.has(mat))this.parts.set(mat,{P:[],N:[],I:[],U:[],C:[]});
    const b=this.parts.get(mat),base=b.P.length/3;
    const {position:a,normal:n,uv}=g.attributes,[w,h,d]=dim;
    const v=V(),col=typeof tint==='function'?null:C(tint);
    for(let i=0;i<a.count;i++){
      const u=uv.getX(i),y=uv.getY(i);
      v.set(a.getX(i)*w,a.getY(i)*h,a.getZ(i)*d);
      if(q)v.applyQuaternion(q);v.add(p);
      const c=col||tint(v,u,y);
      b.P.push(v.x,v.y,v.z);b.C.push(c.r,c.g,c.b);
      v.set(n.getX(i)/w,n.getY(i)/h,n.getZ(i)/d).normalize();
      if(q)v.applyQuaternion(q);
      b.N.push(v.x,v.y,v.z);b.U.push(u*repeat[0],y*repeat[1]);
    }
    for(const i of g.index.array)b.I.push(i+base);
    return this;
  }
  ball(c,x,y,z,w,h,d,m=plain,q=null){this.add(round,m,c,V(x,y,z),[w,h,d],q);}
  dot(c,x,y,z,w,h=w,d=w,m=plain,q=null){this.add(small,m,c,V(x,y,z),[w,h,d],q);}
  box(c,x,y,z,w,h,d,m=wood,q=null){this.add(cube,m,c,V(x,y,z),[w,h,d],q);}
  ring(c,x,y,z,r,t,m=metal,q=null,n=28){this.add(hoop(r,t,n),m,c,V(x,y,z),[1,1,1],q);}
  rod(c,a,b,r,m=metal,g=peg){
    const v=b.clone().sub(a);
    this.add(g,m,c,a.clone().lerp(b,.5),[r,v.length(),r],new T.Quaternion().setFromUnitVectors(up,v.normalize()));
  }
  tube(c,points,r,m=metal,steps=0){
    this.add(new T.TubeGeometry(new T.CatmullRomCurve3(points),steps||max(8,points.length+2),r,5),m,c);
  }
  flush(parent,shadow=true){
    for(const [mat,o] of this.parts){
      const g=new T.BufferGeometry();
      for(const [k,v,n] of [['position',o.P,3],['normal',o.N,3],['color',o.C,3],['uv',o.U,2]])
        g.setAttribute(k,new T.Float32BufferAttribute(v,n));
      g.setIndex(o.I);
      const mesh=new T.Mesh(g,mat);mesh.castShadow=mesh.receiveShadow=shadow&&!mat.isMeshBasicMaterial;
      parent.add(mesh);
    }
    this.parts.clear();return parent;
  }
}

let lightDisc;
function bloom(parent,p,color,r){
  if(!lightDisc){
    const pixels=new Uint8Array(64*64*4).fill(255);
    for(let j=0;j<64;j++)for(let i=0;i<64;i++){
      const u=(i-31.5)/32,v=(j-31.5)/32;
      pixels[(j*64+i)*4+3]=255*pow(max(0,1-sqrt(u*u+v*v)),2.4);
    }
    lightDisc=new T.DataTexture(pixels,64,64);
    lightDisc.magFilter=T.LinearFilter;lightDisc.needsUpdate=true;
  }
  const o=new T.Sprite(new T.SpriteMaterial({map:lightDisc,color,depthWrite:false,blending:T.AdditiveBlending}));
  o.position.copy(p);o.scale.setScalar(r);parent.add(o);return o;
}
function sailFlag(parent,origin,color,size=1){
  const g=grid(16,5,(u,v)=>V(0,(v-.5)*.46*size,(u-.32*abs(v-.5)*pow(u,5))*1.65*size));
  const mat=silk.clone();mat.vertexColors=false;mat.color.setHex(color);
  const f=new T.Mesh(g,mat);f.position.copy(origin);parent.add(f);
  return t=>{
    const {position:p,uv}=g.attributes;
    for(let k=0;k<p.count;k++){
      const u=uv.getX(k),v=uv.getY(k);
      p.setX(k,sin(u*8-t*7)*.124*size*u);
      p.setY(k,((v-.5)*.46-.14*u+.087*sin(u*9-t*4)*u)*size);
    }
    p.needsUpdate=true;g.computeVertexNormals();
  };
}

// Sections of a carved superelliptic hull, with a continuous brass rubbing strake.
const sp=(x,p)=>Math.sign(x)*pow(abs(x),p);
function hull(a,y,offset=0){
  const depth=-y/4.8;
  const w=3.69*(1-.19*depth-.74*pow(max(depth,0),3))+offset;
  const l=9.1*(1-.11*depth-.47*pow(max(depth,0),3))+offset;
  return V(w*sp(sin(a),.51),y,l*sp(cos(a),.54));
}
function aft(x,y,pad=.05){
  const depth=-y/4.8;
  const w=3.69*(1-.19*depth-.74*pow(max(depth,0),3));
  const a=Math.asin(sp(max(-.987,min(.987,x/w)),1/.51));
  return hull(a,y,pad);
}
const goldBand=(b,c,y,h,pad)=>b.add(grid(84,1,(u,v)=>hull(TAU*u,y+v*h,pad)),metal,c);
function star(b,x,y,z,r){
  for(let i=0;i<8;i++){
    const a=i*PI/4,l=i%2?r*.63:r;
    b.add(point,metal,gold,V(x+sin(a)*l/2,y+cos(a)*l/2,z),[r*.13,l,r*.089],rot(0,0,-a));
  }
  b.ring(pale,x,y,z+.025,r*.41,r*.042);
  b.ball(gold,x,y,z+.02,r*.21,r*.21,r*.14,metal);
  b.dot(0x9afdfa,x,y,z+.15*r,r*.103,r*.103,r*.057,glow);
}
function hullBody(b,windows){
  const planks=[0x204168,0x254267,0x1c335b,0x233b61,0x273b63];
  for(let j=0;j<19;j++){
    const y=-j*.246;
    b.add(grid(84,2,(u,v)=>hull(u*TAU,y-.246+v*.246,.016*sin(v*PI))),wood,
      (p,u,v)=>C(planks[j%5]).multiplyScalar(.62+.33*sin(v*PI)),V(),[1,1,1],null,[16,.19]);
  }
  b.ball(navy,0,-4.4,0,.95,.43,5.41,wood);
  for(const [y,h] of [[-.209,.204],[-1.46,.128],[-3.19,.112],[-4.1,.08]]){
    goldBand(b,brass,y,h,.056);goldBand(b,gold,y+.012,.033,.073);
    for(let i=0;i<48;i++){
      const p=hull(i*TAU/48,y+h*.61,.08);
      b.dot(pale,p.x,p.y,p.z,.032,.032,.032,metal);
    }
  }
  for(let j=0;j<23;j++){
    const a=(j+.5)*TAU/23;
    b.tube(old,line(-4.28,-.09,15,y=>hull(a,y,.015)),.058);
  }
  // Arched windows, divided lights and narrow copper mullions.
  function windowFrame(p,a,w){
    const q=rot(.689*cos(a),a,-.527*sin(a));
    const pos=(x,y,z)=>V(x,y,z).applyQuaternion(q).add(p);
    const h=.463;
    for(let i=0;i<2;i++){
      const pad=i===0?.099:0,m=i===0?b:windows,mat=i===0?wood:glow;
      const c=i===0?mahogany:0xffc564;
      m.add(cube,mat,c,pos(0,-.1,i*.038),[w*2+2*pad,.733+pad*2,.105],q);
      m.add(round,mat,c,pos(0,.224,i*.039),[w+pad,w+pad,.061],q);
    }
    const arch=[pos(-w,-h,.101),...line(PI,0,10,t=>pos(cos(t)*w,.224+sin(t)*w,.1)),pos(w,-h,.101)];
    b.tube(brass,arch,.056);
    b.rod(gold,pos(-w-.074,-h,.09),pos(w+.074,-h,.09),.064);
    for(const x of [-.36,.36])b.rod(mahogany,pos(x*w,-h,.127),pos(x*w,.22+.92*w,.127),.031);
    for(const y of [-.14,.197])b.rod(old,pos(-w,y,.119),pos(w,y,.119),.026);
    for(const s of [-1,1])b.rod(old,pos(0,.2,.134),pos(w*.78*s,.225+w*.56,.13),.025);
  }
  for(const s of [-1,1]){
    for(let k=0;k<5;k++){
      const a=PI/2-Math.asin(sp((-4.73+k*2.25)/8.29,1/.54));
      windowFrame(hull(a*s,-2.42,.126),s*PI/2,.41);
    }
    windowFrame(aft(1.59*s,-2.39,.106),s*.27,.46);
  }
  windowFrame(aft(0,-2.39,.137),0,.53);
  // Scrolled acanthus ornament on both stern cheeks.
  function scroll(arr,s,r=.057){
    const pts=arr.map(([x,y])=>aft(s*x,y,.124));
    b.tube(gold,pts,r,metal,36);
    const p=pts[pts.length-1];b.dot(pale,p.x,p.y,p.z,r*1.24,r*1.24,r*1.24,metal);
  }
  for(const s of [-1,1]){
    scroll([[.045,-1.43],[.48,-1.21],[1.08,-.7],[1.76,-.624],[2.51,-1.08],[2.94,-.9],[2.98,-.437],[2.67,-.407],[2.61,-.609],[2.74,-.64]],s,.073);
    scroll([[1.03,-.76],[1.12,-.5],[1.4,-.31],[1.65,-.43],[1.536,-.539]],s,.037);
    scroll([[.43,-1.28],[.66,-1.065],[.98,-1.064],[1.034,-1.29],[.89,-1.26]],s,.041);
    scroll([[1.62,-.64],[2.12,-1.14],[2.41,-1.24]],s,.035);
    scroll([[.04,-3.25],[.3,-3.68],[.97,-3.51],[1.16,-3.82],[.87,-3.84]],s,.04);
  }
  star(b,0,-.705,aft(0,-.705,.11).z,.536);
  for(let i=0;i<34;i++){
    const a=(i+.5)*TAU/34;
    if(abs(sin(a))<.765)continue;
    const p=hull(a,-.86,.044);
    b.add(cube,metal,brass,p,[.057,.228,.228],rot(PI/4,0,0));
  }
}

function decking(b){
  const w=3.685,plank=2*w/25;
  for(let j=0;j<25;j++){
    const x=-w+(j+.5)*plank;
    const length=9.08*pow(1-pow(abs(x)/w,2/.51),.27);
    const tint=[0xb26439,0xdf9152,0xcb7b49,0xc1744b,0xc57841][j%5];
    for(let z=-length,k=0;z<length-.012;k++){
      const end=min(length,z+(k===0?1+(j*1.37)%3:4.27));
      b.box(tint,x,-.058,(z+end)/2,plank-.009,.114,end-z-.014);
      if(end-z>.36)for(const t of [end-.092,z+.092])b.dot(0x673a28,x,.002,t,.021,.004,.021);
      z=end;
    }
  }
  // Open companionway to the pier and a clear centre aisle.
  for(let j=0;j<5;j++){
    b.box(teak,0,-.079-.017*j,-8.77-.316*j,2.24,.165,.303);
    b.box(brass,0,.004-.017*j,-8.912-.316*j,2.24,.016,.033,metal);
  }
  for(const s of [-1,1]){
    for(const [l,r] of [[-.0,1.528],[1.615,PI-.119]]){
      const arc=line(l,r,34,a=>hull(a*s,.025,.001));
      for(const [y,rr,col] of [[.92,.078,teak],[.834,.027,brass],[.404,.026,brass]]){
        b.tube(col,arc.map(p=>V(p.x,y,p.z)),rr,col===teak?wood:metal);
      }
      for(const a of line(l,r,7,n=>n)){
        const p=hull(a*s,0);
        b.rod(mahogany,p,V(p.x,.94,p.z),.082,wood,roll);
        for(const y of [.10,.79,.96])b.rod(brass,V(p.x,y,p.z),V(p.x,y+.066,p.z),.094);
      }
    }
  }
  const flat=rot(PI/2,0,0);
  for(const r of [1.34,1.48,1.81,.42])b.ring(gold,0,.006,.375,r,.018,metal,flat,60);
  b.add(disc,wood,navy,V(0,.005,.375),[1.322,.012,1.322]);
  for(let k=0;k<32;k++){
    const a=k*PI/16;
    b.box(brass,sin(a)*1.636,.008,.375+cos(a)*1.636,.041,.015,k%4?.137:.234,metal,rot(0,a,0));
    if(k%4===0){
      const l=k%8?.865:1.205;
      b.add(point,metal,k%8?brass:pale,V(sin(a)*l*.5,.021,.375+cos(a)*l*.5),[.166,l,.009],
        new T.Quaternion().setFromUnitVectors(up,V(sin(a),0,cos(a))));
    }
  }
  b.add(disc,metal,brass,V(0,.038,.375),[.115,.025,.115]);
  // Helm and pedestal.
  b.add(disc,wood,mahogany,V(0,.475,-3.22),[.187,.96,.187]);
  for(const y of [.08,.745,1.052])b.add(roll,metal,brass,V(0,y,-3.22),[.248,.091,.248]);
  b.ball(mahogany,0,.976,-2.799,.145,.145,.039,wood);
  star(b,0,.976,-2.761,.115);
  b.rod(brass,V(0,.976,-3.23),V(0,.976,-2.82),.14,metal,roll);
  for(const r of [.488,.539])b.ring(r<.5?brass:mahogany,0,.975,-3,r,r<.5?.028:.054,r<.5?metal:wood);
  for(let j=0;j<8;j++){
    const a=j*PI/4,tip=V(.706*sin(a),.975+.706*cos(a),-3);
    b.rod(teak,V(0,.975,-3),tip,.034,wood,roll);
    b.ball(gold,tip.x,tip.y,tip.z,.051,.099,.051,metal,rot(0,0,-a));
  }
  // Brass-bound workbench with two drawers, a chart and rolled charts.
  b.box(mahogany,2.32,.51,5.26,1.65,.96,1.031);
  b.box(teak,2.32,1.034,5.26,1.84,.122,1.224);
  for(const s of [-1,1]){
    b.box(brass,2.32,.19+.12*s,5.784,1.63,.034,.022,metal);
    b.box(teak,2.32+s*.342,.64,5.8,.625,.47,.056);
    b.ring(gold,2.32+s*.342,.64,5.852,.071,.014);
    b.box(brass,2.32+.75*s,.55,5.26,.063,1.032,1.066,metal);
    b.box(teak,2.32+s*.342,.64,4.72,.625,.47,.056);
    b.ring(gold,2.32+s*.342,.64,4.666,.071,.014);
    b.rod(cream,V(1.998+.516*s,1.166,4.966),V(1.998+.516*s,1.166,5.661),.078,silk,roll);
  }
  b.box(cream,1.998,1.105,5.31,1,.021,.69,silk);
  b.ring(old,1.98,1.119,5.32,.214,.01,metal,flat);
}

// The envelope is made of separate gores, pinched at the sewn seams.
const GAS_HEIGHT=14;
function envelope(a,b,pad=0){
  const seam=sin(a*12);
  const r=(5.21+.116*seam*seam)*pow(max(.0001,cos(b)),.92)+pad;
  return V(r*sin(a),GAS_HEIGHT+r*cos(a),12.66*sin(b));
}
function balloon(parent){
  const b=new Batch();
  const end=1.453;
  for(let j=0;j<24;j++){
    const a=j*TAU/24,da=TAU/24;
    const base=C(j%4===1?scarlet:cream);
    b.add(grid(5,34,(u,v)=>envelope(a+da*u,(2*v-1)*end)),silk,(p,u,v)=>{
      const seams=.77+.24*pow(max(0,sin(PI*u)),.35);
      return base.clone().multiplyScalar(seams*(.86+.14*sin(v*PI)));
    },V(),[1,1,1],null,[1,11]);
    b.tube(j%4===1?gold:old,line(-end,end,24,t=>envelope(a,t,.012)),.026,metal,29);
    if(j%4===1){
      for(const s of [-1,1]){
        const curve=line(-1.31,1.31,38,t=>envelope(a+da*(.5+s*(.29+.114*cos(6*t))),t,.029));
        b.tube(gold,curve,.021);
      }
    }
  }
  // Tension hoops, scalloped piping, ties and gussets.
  for(const r of [-1.16,-.638,.638,1.16]){
    b.tube(old,line(0,TAU,120,a=>envelope(a,r,.097)),.112,metal,130);
    for(const s of [-1,1])b.tube(gold,line(0,TAU,120,a=>envelope(a,r+s*.012,.169)),.039,metal,125);
    for(let k=0;k<12;k++){
      const a=(k+.5)*TAU/12;
      const p=envelope(a,r,.18);
      b.ball(brass,p.x,p.y,p.z,.284,.126,.266,metal,rot(0,0,-a));
      b.dot(pale,p.x+.09*sin(a),p.y+.09*cos(a),p.z,.095,.095,.095,metal);
    }
  }
  for(let k=0;k<8;k++){
    const a=k*PI/4;
    const p=envelope(a,1.215,.126);
    b.tube(brass,[p,p.clone().lerp(envelope(a,1.404,.119),.53),envelope(a,1.401,.172)],.065);
  }
  for(const s of [-1,1]){
    b.ball(navy,0,GAS_HEIGHT,s*12.481,1.19,1.19,.589,metal);
    b.ring(brass,0,GAS_HEIGHT,s*12.518,1.142,.087);
    b.ring(gold,0,GAS_HEIGHT,s*12.867,.883,.051);
    b.ball(gold,0,GAS_HEIGHT,s*12.982,.434,.434,.344,metal);
    b.dot(0xffc763,0,GAS_HEIGHT,s*13.225,.202,.202,.264,glow);
    // Suspended ribbon ornament runs along the flanks.
    for(const range of [[-1.16,-.638],[-.638,.638],[.638,1.16]]){
      const [l,r]=range;
      const points=line(0,1,60,k=>envelope(s*(1.709+.263*sin(PI*k)),lerp(l,r,k),.119));
      b.tube(old,points,.104);b.tube(gold,points.map(p=>V(p.x+s*.071,p.y,p.z)),.049);
    }
    for(const u of [-1,1]){
      const a=s*2.497;
      const top=envelope(a,u*.638,.182),foot=V(3.393*s,1.425,6.269*u);
      for(let k=-1;k<=1;k+=2){
        const lower=foot.clone().add(V(0,0,k*.126)),upper=top.clone().add(V(.189*s,0,k*.89));
        b.rod(mahogany,lower,upper,.047,plain);
        b.rod(brass,lower,lower.clone().lerp(upper,.088),.074);
      }
      b.tube(old,[top,V(3.84*s,6.12,4.91*u),V(3.622*s,.906,3.335*u)],.047,wood);
      b.rod(old,top,foot,.046,wood);
    }
  }
  for(const s of [-1,1]){
    const arc=line(-.638,.638,42,t=>envelope(s*2.649,t,.149));
    b.tube(old,arc,.084);
    b.tube(gold,arc.map(p=>V(p.x,p.y-.058,p.z)),.05);
  }
  for(let k=0;k<8;k++){
    const x=1.46*sin(k*PI/4),z=1.46*cos(k*PI/4);
    b.rod(brass,V(x,8.49,z),V(x,9.186,z),.052);
  }
  b.ring(brass,0,8.49,0,1.46,.087,metal,rot(PI/2,0,0));
  b.flush(parent,false);
}

function screw(parent,s,high){
  const base=group(parent,s*(high?4.37:4.184),high?-.69:-1.22,high?-3.87:5.51);
  if(high)base.scale.setScalar(.782);
  const b=new Batch();
  b.ball(navy,0,0,0,.983,.976,1.634,metal);
  b.rod(navy,V(0,0,-.69),V(0,0,.69),.959,wood,disc);
  b.rod(old,V(0,0,0),V(-s*1.294,.36,0),.319,metal,roll);
  for(let k=-1;k<=1;k++){
    b.ring(k===0?old:brass,0,0,k*.674,k===0?.993:.979,k===0?.035:.066);
    b.ring(gold,0,0,k*.674+.058,k===0?.995:.979,.022);
  }
  for(let k=0;k<16;k++){
    const a=k*PI/8,x=sin(a),y=cos(a);
    b.dot(pale,x*.99,y*.99,.676,.039,.039,.039,metal);
    b.rod(black,V(x*.987,y*.987,-.48),V(x*.987,y*.987,-.18),.032,plain);
    if(k%2===1)b.rod(brass,V(x*.979,y*.979,.077),V(x*.981,y*.981,.561),.029);
  }
  for(let k=0;k<3;k++){
    const a=k*2*PI/3;
    const x=sin(a)*.62,y=cos(a)*.62;
    b.tube(brass,[V(x*.91,y*.91,1.24),V(x,y,1.44),V(x*.55,y*.55,1.61)],.069);
  }
  b.ring(gold,0,0,1.235,.677,.079);
  b.rod(old,V(0,0,1.41),V(0,0,1.99),.275,metal,roll);
  b.ring(0x84fafa,0,0,1.603,.301,.046,glow);
  b.flush(base);
  const fan=group(base,0,0,1.87);
  for(let k=0;k<4;k++){
    const a=k*PI/2;
    const q=rot(0,0,-a).multiply(rot(0,.458,0));
    b.ball(mahogany,sin(a)*1.18,cos(a)*1.18,0,.205,1.046,.076,wood,q);
    b.ball(gold,sin(a)*2.027,cos(a)*2.027,.008,.145,.219,.063,metal,q);
    b.rod(brass,V(0,0,0),V(sin(a)*.514,cos(a)*.514,0),.092);
  }
  b.ball(brass,0,0,.124,.399,.399,.35,metal);
  b.ring(gold,0,0,.396,.234,.048);
  b.dot(old,0,0,.458,.126,.126,.086,metal);
  b.flush(fan);
  return fan;
}
function pendant(parent,p){
  const handle=group(parent,p.x,p.y,p.z);
  const b=new Batch();
  b.rod(old,V(),V(0,-.288,0),.026);
  b.ball(brass,0,-.286,0,.215,.096,.215,metal);
  for(let k=0;k<6;k++){
    const a=k*TAU/6;
    b.rod(old,V(cos(a)*.191,-.297,sin(a)*.191),V(cos(a)*.144,-.704,sin(a)*.144),.021);
  }
  b.ball(brass,0,-.708,0,.161,.069,.161,metal);
  b.flush(handle);
  b.ball(0xffde6f,0,-.495,0,.178,.223,.178,glow);
  const bulb=b.flush(group(handle),false);
  const s=bloom(bulb,V(0,-.494,0),0xffad38,2);
  return {handle,bulb,s};
}
function flightFeathers(g){
  const b=new Batch();
  for(let j=0;j<9;j++){
    const a=j*.139-.22,l=5.084-j*.334;
    const pos=(u,v)=>V(l*u*cos(a)-v*.23*sin(a),u*u*.926+.07*cos(PI*v),l*u*sin(a)+.38*v*sin(PI*u)+u*1.479);
    b.add(grid(14,5,(u,v)=>pos(u,v*2-1)),silk,j%2===0?gold:cream);
    b.tube(brass,line(0,1,14,t=>pos(t,-1)),.038);
  }
  b.flush(g);
}

export function makeShip(){
  const root=group(),b=new Batch(),windows=new Batch(),high=group(root);
  hullBody(b,windows);decking(b);
  balloon(high);
  const lanterns=[],fans=[],signals=[],wings=[];
  const boost=group(root),planters=group(root);
  for(const s of [-1,1]){
    fans.push(screw(root,s,false),screw(boost,s,true));
    const g=group(root,s*3.39,-1.27,.31);
    g.scale.x=s;flightFeathers(g);wings.push(g);
    for(const u of [-1,1]){
      const x=3.393*s,z=u*6.269;
      b.rod(mahogany,V(x,-.16,z),V(x,1.61,z),.156,wood,roll);
      b.ball(brass,x,1.619,z,.213,.237,.213,metal);
      for(const y of [.125,1.385])b.rod(gold,V(x,y,z),V(x,y+.111,z),.179,metal,roll);
      b.tube(brass,[V(x,1.26,z),V(x,.991+1.211,z),V(x,2.324,z-u*.26),V(x,2.23,z-u*.5)],.045);
      lanterns.push(pendant(root,V(x,2.243,z-u*.49)));
      lanterns.push(pendant(high,V(2.29*s,10.03,u*5.58)));
    }
    signals.push(sailFlag(high,V(3.34*s,4.77,6.758),scarlet,1.06));
    b.box(mahogany,3.354*s,.247,0,.47,.427,1.269);
    b.rod(brass,V(3.354*s,.403,-.733),V(3.354*s,.403,.733),.044);
  }
  b.flush(root);
  const lits=windows.flush(group(root),false);
  for(const s of [-1,1])for(const z of [-2.409,2.578]){
    b.box(teak,3.514*s,.713,z,.679,.421,1.769);
    b.box(brass,3.514*s,.901,z,.713,.061,1.8,metal);
    for(let j=0;j<11;j++){
      const x=s*(3.491+.133*sin(j*8)),a=z+.71*cos(j*5.448);
      b.dot(0x328052,x,.99,a,.136,.274,.159,plain,rot(0,0,.65*cos(j*4)));
      b.dot([0xff91ac,0xffaf31,0xfff5c6][j%3],x,1.149+.153*sin(j),a,.097,.12,.095);
    }
  }
  b.flush(planters);
  let angle=0,last=0;
  function update(t,{speed=0,night=0,onDeck=false,level=0,lanterns:on=true}={}){
    high.visible=!onDeck;
    lits.visible=on||night>.36;
    boost.visible=level>=1;planters.visible=level>=2;
    angle+=min(.1,max(0,t-last))*(7+speed*.474);last=t;
    fans.forEach((f,i)=>f.rotation.z=angle*(i<2?-1:1));
    wings.forEach((w,i)=>{w.visible=level>=3;w.rotation.z=(i===0?-1:1)*(.117+.1*sin(t*1.57));});
    lanterns.forEach(({handle,bulb,s},i)=>{
      handle.rotation.x=-.1*sin(t*1.436+i)-speed*.0054;
      handle.rotation.z=.125*sin(t*1.781+i*.369);
      bulb.visible=on||night>.36;
      s.material.opacity=.54+.36*night+.08*cos(t*6+i);
    });
    if(high.visible)signals.forEach(fn=>fn(t));
  }
  update(0);return {root,update};
}


function glider(parent){
  const b=new Batch();
  const point=(s,u,v)=>{
    const chord=(1-u)*1.45+.39;
    return V(s*2.48*u,.231*sin(PI*u)+.37*u+.135*sin(PI*v),u*.781+v*chord-.67);
  };
  for(const s of [-1,1]){
    for(let k=0;k<6;k++){
      const panel=grid(4,10,(u,v)=>point(s,(k+u)/6,v));
      b.add(panel,silk,k%3===1?scarlet:cream);
      b.tube(old,line(0,1,10,v=>point(s,k/6,v)),.016);
    }
    for(const e of [0,1])b.tube(brass,line(0,1,12,u=>point(s,u,e)),.029);
    for(const e of [0,1])b.rod(mahogany,V(s*.39,-.44,0),point(s,.618,e),.011);
    b.rod(mahogany,V(s*.389,-.44,0),point(s,.19,.264),.024);
  }
  b.rod(gold,V(-.483,-.44,0),V(.483,-.44,0),.032);
  b.flush(parent);
}

export function makeTraveler(seat=0){
  const root=group(),body=group(root,0,.758,0),head=group(body,0,.792,0);
  const skin=0xffbf90,cheek=0xf18c75,ginger=!seat;
  const coat=ginger?0xe78022:0x167c82,trim=ginger?0xffcb54:0x36c2b8;
  const hair=ginger?0x632725:0x241a2b,curls=ginger?0x933520:0x402433;
  const tie=ginger?0xcb2219:0x63f1da,pants=ginger?0x3b3042:0x19355a;
  const b=new Batch();
  const torso=grid(24,15,(u,t)=>{
    const x=u*TAU;return V(sin(x)*(.178+.094*pow(1-t,5)+.067*sin(.9*t*PI)),
      -.129+.739*t,.167*cos(x)*(1-.289*t+.21*sin(PI*t)));
  });
  b.add(torso,silk,(p,u,v)=>C(v<.049||v>.91?trim:coat).multiplyScalar(.78+.185*sin(PI*v)));
  b.ball(coat,0,.522,0,.229,.137,.152,silk);
  b.ball(skin,0,.629,0,.118,.138,.115);
  b.ball(pants,0,.013,0,.191,.142,.15,silk);
  b.add(roll,wood,mahogany,V(0,.136,0),[.255,.085,.194]);
  b.box(gold,0,.139,-.198,.127,.091,.022,metal);
  b.box(mahogany,0,.14,-.211,.085,.05,.012,plain);
  b.rod(trim,V(0,.17,-.167),V(0,.514,-.147),.014,silk);
  for(const y of [.23,.348,.465])b.dot(brass,.017,y,-.175,.022,.022,.022,metal);
  // Leather harness and rolled bivouac lashed to a waxed canvas pack.
  for(const s of [-1,1]){
    b.tube(mahogany,[V(s*.143,.154,-.146),V(s*.174,.364,-.12),V(s*.177,.578,-.094),V(s*.167,.597,.061),V(s*.167,.406,.146)],.028,wood);
    b.box(brass,s*.177,.42,-.132,.056,.072,.023,metal);
    b.ball(0x783e28,s*.228,.083,-.054,.073,.088,.098,wood);
    b.dot(gold,s*.228,.099,-.153,.016,.016,.016,metal);
  }
  b.ball(mahogany,0,.305,.188,.234,.256,.144,wood);
  b.box(0x9c5234,0,.238,.287,.315,.208,.084,wood);
  b.ball(teak,0,.385,.274,.198,.104,.074,wood);
  b.box(gold,0,.312,.353,.079,.073,.016,metal);
  b.rod(0x498e83,V(-.238,.521,.212),V(.238,.521,.212),.075,silk,roll);
  for(const s of [-1,1])b.rod(0x783e28,V(s*.111,.521,.212),V(s*.15,.521,.212),.083,wood,roll);
  b.ball(tie,0,.591,0,.223,.106,.224,silk);
  b.ball(tie,.146,.547,.161,.109,.097,.101,silk);
  b.flush(body);
  const ribbon=group(body,.131,.587,.148);
  const wave=sailFlag(ribbon,V(),tie,.447);
  const wave2=sailFlag(ribbon,V(-.097,-.031,.02),tie,.3);
  const wing=group(body,0,1.464,0);glider(wing);
  // Faces are turned slightly up to read even from the follow camera.
  b.ball(skin,0,-.026,-.033,.268,.28,.263);
  b.ball(hair,0,.057,.049,.309,.313,.304);
  b.dot(skin,0,-.074,-.292,.019,.018,.019);
  b.tube(0x813433,[V(-.041,-.124,-.276),V(0,-.141,-.271),V(.046,-.122,-.275)],.007,plain);
  for(const s of [-1,1]){
    b.ball(skin,s*.255,-.036,0,.056,.074,.059);
    b.ball(cheek,s*.146,-.086,-.245,.047,.019,.012,plain,rot(0,-s*.53,0));
    b.tube(hair,[V(s*.057,.048,-.287),V(s*.106,.068,-.266),V(s*.16,.061,-.233)],.011,plain);
    for(let k=0;k<4;k++){
      const x=s*(.237+.016*sin(k*1.63)),d=.076*k;
      b.ball(k%2?hair:curls,x,.026-d*.31,-.092+d,.061,.165+.042*cos(k),.104,plain,rot(-.26,0,s*.129));
    }
    if(ginger){
      b.ball(curls,s*.164,.198,.186,.153,.141,.156);
      b.ball(tie,s*.182,.169,.245,.104,.072,.147,silk);
    }
  }
  for(let j=-3;j<=3;j++){
    const x=j*.068;
    b.ball(j%2?hair:curls,x,.182+.024*sin(j*2),-.175+x*x*1.5,.084,.147,.097,
      plain,rot(.34,-x,-.47));
  }
  b.add(grid(40,3,(u,v)=>V(.306*sin(u*TAU),.148+v*.079,.31*cos(u*TAU))),wood,mahogany);
  for(const s of [-1,1]){
    const q=rot(.513,-s*.32,0);
    b.ring(brass,s*.13,.198,-.287,.105,.026,metal,q);
    b.ball(0x224762,s*.13,.202,-.296,.098,.101,.045,metal,q);
    b.dot(0xa5f1ff,s*.13-.032,.244,-.316,.031,.012,.014,glow,q);
  }
  b.rod(old,V(-.041,.204,-.294),V(.041,.204,-.294),.026);
  b.flush(head);
  for(const s of [-1,1]){
    const q=rot(0,-s*.36,0);
    b.ball(0xffefd4,s*.104,0,-.273,.053,.061,.016,plain,q);
    b.ball(ginger?0x72331e:0x07505c,s*.103,0,-.283,.04,.056,.017,plain,q);
    b.ball(black,s*.101,.008,-.292,.032,.044,.014,plain,q);
    b.dot(0xfffdf0,s*.101-.011,.029,-.306,.012,.012,.007,glow);
  }
  const eyes=b.flush(group(head,0,-.013,0));
  const limbs=[];
  for(const s of [-1,1]){
    const shoulder=group(body,s*.239,.486,0);
    b.ball(coat,0,-.131,0,.09,.213,.102,silk);
    b.ball(trim,0,-.256,0,.088,.061,.093,silk);
    b.dot(brass,s*.086,-.141,0,.012,.034,.034,metal);
    b.flush(shoulder);
    const elbow=group(shoulder,0,-.287,0);
    b.ball(coat,0,-.121,0,.077,.171,.083,silk);
    b.add(roll,wood,mahogany,V(0,-.206,0),[.088,.112,.087]);
    b.ring(gold,0,-.165,0,.088,.014,metal,rot(PI/2,0,0),16);
    b.ball(mahogany,0,-.303,-.011,.074,.106,.079,wood);
    b.dot(mahogany,-s*.052,-.287,-.056,.053,.073,.049,wood);
    b.flush(elbow);
    const hip=group(body,s*.114,-.016,0);
    b.ball(pants,0,-.164,0,.102,.221,.114,silk);
    b.flush(hip);
    const knee=group(hip,0,-.328,0);
    b.ball(pants,0,-.081,0,.091,.159,.096,silk);
    b.ball(mahogany,0,-.235,0,.101,.148,.105,wood);
    b.add(roll,wood,teak,V(0,-.149,0),[.112,.074,.108]);
    b.ball(mahogany,0,-.316,-.047,.106,.086,.158,wood);
    b.ball(black,0,-.373,-.05,.111,.032,.161);
    b.box(gold,s*.1,-.139,0,.029,.039,.073,metal);
    for(let j=0;j<3;j++){
      const p=V(-.066,-.196-j*.028,-.095-j*.007);
      b.rod(cream,p,V(.066,p.y,p.z),.007,wood);
    }
    b.flush(knee);limbs.push({s,shoulder,elbow,hip,knee});
  }
  let phase=0,last=0;
  function update(t,{speed=0,air=false,glide=false,working=false,sitting=false}={}){
    const mix=clamp(speed/7),dt=max(0,min(.08,t-last));last=t;
    phase+=dt*(6.79+mix*7);
    const stride=sin(phase)*mix,idle=sin(t*3.19+seat);
    eyes.scale.y=max(.065,min(1,abs((t+seat)%3.18-.23)*16));
    body.position.y=(sitting?.426:.753)+.013*idle+(air||glide||sitting?0:.056*abs(stride));
    body.rotation.x=glide?-.31:working?-.234-.164*cos(t*6):-.185*mix;
    body.rotation.y=.078*stride;
    head.rotation.set(.027*idle+(working?-.31:.079),.134*sin(t*1.723+seat),.034*idle);
    ribbon.rotation.x=.568-.56*mix-.59*Number(glide);
    wave(t);wave2(t+.419);
    wing.visible=glide;
    wing.rotation.x=.31;wing.rotation.z=.057*sin(t*2);
    for(const {s,shoulder,elbow,hip,knee} of limbs){
      hip.rotation.x=sitting?1.47:glide?-.376:air?.43+s*.49:.913*s*stride;
      knee.rotation.x=sitting?-1.48:air||glide?-.672:-mix*(.37+.469*cos(phase)*s);
      shoulder.rotation.z=s*(glide?2.92:air?1.538:working?.41:.164+.043*idle);
      shoulder.rotation.x=glide?0:working?.747+s*.56*cos(t*7):sitting?.721:-.854*s*stride;
      elbow.rotation.x=working?.649+s*.27*sin(t*7):air?.11:.25+mix*.653;
    }
  }
  update(0);return {root,update};
}

export function makeFox(){
  const root=group(),body=group(root,0,.364,0),head=group(body,0,.168,-.227);
  const b=new Batch(),fur=0xf57921,milk=0xffe5ae;
  b.ball(fur,0,0,.026,.155,.182,.254);
  b.ball(milk,0,-.017,-.126,.157,.162,.13);
  b.ring(sea,0,.068,-.156,.166,.027,plain,rot(PI/2+.39,0,0));
  b.dot(gold,0,-.041,-.258,.036,.039,.036,metal);
  b.flush(body);
  b.ball(fur,0,0,0,.211,.172,.184);
  b.ball(milk,0,-.069,-.096,.144,.079,.147);
  b.ball(black,0,-.049,-.235,.042,.026,.029);
  for(const s of [-1,1]){
    const q=rot(0,0,-s*.34);
    b.add(point,plain,fur,V(s*.146,.129,0),[.096,.236,.086],q);
    b.add(point,plain,0x9a3423,V(s*.146,.136,-.043),[.061,.172,.057],q);
    b.ball(milk,s*.137,-.054,-.075,.094,.062,.084,plain,q);
    b.ball(black,s*.097,.005,-.168,.024,.037,.019);
    b.dot(cream,s*.101,.016,-.187,.009);
  }
  b.flush(head);
  b.ball(fur,0,.138,.16,.123,.141,.258,plain,rot(-.666,0,0));
  b.ball(milk,0,.263,.338,.091,.101,.166,plain,rot(-.68,0,0));
  const tail=b.flush(group(body,0,.007,.176));
  const legs=[];
  for(const s of [-1,1])for(const l of [-1,1]){
    b.ball(fur,0,-.083,0,.055,.145,.069);
    b.ball(0x633434,0,-.199,-.019,.059,.056,.084);
    legs.push(b.flush(group(body,s*.096,-.111,l*.143)));
  }
  return {root,update(t){
    tail.rotation.y=.69*sin(t*4.7);tail.rotation.x=.198*cos(t*4.73);
    head.rotation.set(.074+.07*sin(t*4),.243*sin(t*2.4),.108*cos(t*3.3));
    body.position.y=.363+.023*abs(sin(t*8));
    legs.forEach((l,i)=>l.rotation.x=.388*sin(t*8)*([0,3].includes(i)?1:-1));
  }};
}

// The spinal wave is applied to the entire whale in object space. Ribs, eyes
// and points of light move with the same surface rather than lagging behind.
export function makeWhale(){
  const root=group(),pod=group(root),b=new Batch();
  const clock={value:0};
  const hide=plain.clone(),stars=glow.clone();
  hide.side=T.DoubleSide;hide.shininess=35;hide.specular.setHex(0x718499);
  for(const material of [hide,stars]){
    material.onBeforeCompile=shader=>{
      shader.uniforms.flight=clock;
      shader.vertexShader='uniform float flight;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>',`
        vec3 transformed = position;
        float caudal=smoothstep(-13.,47.,position.z);
        float fin=smoothstep(9.,32.,abs(position.x));
        transformed.y += 7.8*caudal*sin(flight*1.27-position.z*.048)
                     + 6.7*fin*sin(flight*1.31-abs(position.x)*.073);
        transformed.x += 2.1*caudal*cos(flight*.85-position.z*.059);
        `);
    };
  }
  // Monotone longitudinal samples. Profile is widest behind the snout.
  const profile=[[-44,0,0,.3],[-43,4,2.4,.2],[-39,7.6,4.7,.1],[-32,9.9,6.51,0],
    [-24,10.86,7.92,.14],[-14,10.22,8.31,.435],[-4,8.46,7.676,.658],
    [8,5.514,5.476,.134],[21,2.675,2.646,-.417],[29,1.72,1.556,-.287],
    [35,2.31,1.17,.205],[38,2,.746,.207],[40,.003,.004,0]];
  function bodyAt(z,a,r=0){
    let k=1;
    while(k<profile.length-1&&profile[k][0]<z)k++;
    const t=clamp((z-profile[k-1][0])/(profile[k][0]-profile[k-1][0]));
    const [w,h,y]=[1,2,3].map(i=>{
      const p=profile[k-1][i],q=profile[k][i];
      const m=(q-profile[max(0,k-2)][i])*.5,n=(profile[min(k+1,profile.length-1)][i]-p)*.5;
      return lerp(p,q,t*t*(3-2*t))+t*(1-t)*(m*(1-t)-n*t);
    });
    return V((w+r)*sin(a),y+(h+r)*cos(a),z);
  }
  b.add(grid(52,100,(u,v)=>bodyAt(-44+84*v,TAU*u)),hide,(p,u,v)=>{
    const band=cos(TAU*u)+.035*sin(35*v)+.024*cos(68*v);
    const c=C(0x297faf).lerp(C(0x5b67b3),clamp(band));
    c.lerp(C(0xc5f5ff),clamp(.03-band*3.43));
    return c;
  });
  for(const s of [-1,1]){
    // Pleats and long jaw line.
    for(let i=0;i<8;i++){
      const a=PI-s*(.092+i*.168);
      b.tube(0x69c2de,line(-42.96,-6+i*.84,25,z=>bodyAt(z,a,.049)),.073,hide);
    }
    b.tube(0x173769,line(-44,-25,25,z=>bodyAt(z,s*(1.659+.121*sin(PI*(z+44)/19)),.077)),.113,hide);
    const eye=bodyAt(-29.01,s*1.492);
    const q=rot(0,s*1.373,0);
    b.ball(0x083453,eye.x,eye.y,eye.z,1.84,1.161,.413,hide,q);
    b.ball(0x40e9ef,eye.x+s*.334,eye.y,eye.z,.868,.876,.277,stars,q);
    b.ball(black,eye.x+s*.541,eye.y,eye.z,.583,.651,.197,hide,q);
    b.dot(0xfffdcf,eye.x+s*.666,eye.y+.299,eye.z-.308,.166,.166,.166,stars);
    for(const tail of [false,true]){
      const pos=(u,v)=>{
        const chord=tail?7.7:12.13;
        const x=tail?1.24+u*14.547:7.735+u*25.02;
        const y=tail?.11+u*u*.63:-2.846-3.318*sin(PI*u*.96);
        const z=tail?30.923+u*12.44:-19.294+u*22.403;
        const shape=pow(max(0,1-u),.611)*(1+.384*sin(PI*u));
        return V(s*x,y+(1.775-v*v*1.215)*shape,z+(v+1)*.5*shape*chord);
      };
      for(const face of [-1,1]){
        b.add(grid(32,12,(u,v)=>{
          const p=pos(u,v*2-1);
          if(face<0)p.y-=2.33*(1-u)*sin(PI*v);
          return p;
        }),hide,(p,u,v)=>C(face===1?0x3b8dcc:0xabebf7).lerp(C(0xbbfff9),pow(u,2)));
      }
      b.tube(0x9cebf9,line(0,1,30,u=>pos(u,-1)),.173,stars);
      for(let j=0;j<4;j++){
        const pts=line(.04,.91-j*.058,26,u=>pos(u,-.742+j*.346));
        b.tube(0x66cedf,pts,.075,stars);
      }
    }
    // Freckles, a chain of astral markings and tiny four-point stars.
    for(let i=0;i<126;i++){
      const z=-38+(i*.618033*61)%61,a=.12+1.35*(.5+.486*sin(i*5.859));
      const p=bodyAt(z,s*a,.059),r=.071+pow(.5+.5*cos(59*i),6)*.18;
      b.dot(i%5?0xbdf8ff:0xffd990,p.x,p.y,p.z,r,r,r,stars);
    }
    for(let i=0;i<8;i++){
      const z=-23+i*6.172,a=1.219+.199*sin(i*1.528),p=bodyAt(z,a*s,.166);
      b.dot(0xfff5b5,p.x,p.y,p.z,.214,.637,.124,stars);
      b.dot(0xb6feff,p.x,p.y,p.z,.202,.131,.612,stars);
      if(i>0)b.rod(0x96f5ff,bodyAt(z-6.172,(1.219+.199*sin((i-1)*1.528))*s,.166),p,.038,stars);
    }
  }
  b.add(grid(18,6,(u,v)=>V((v-.5)*1.82*(1-u),3.53+6.09*u+.78*sin(v*PI)*(1-u),2.9+11.7*u+v*8.739*(1-u))),hide,0x388cbe);
  b.flush(pod,false);
  return {root,update(t){
    clock.value=t;
    pod.rotation.z=.073*sin(t*.693);
    pod.rotation.x=.036*sin(t*.564);
    pod.position.y=1.39*sin(t*.752);
  }};
}

import * as T from './three.js';
import {islands,ground} from './atlas.js';
import {plan} from './buildings.js';

// All meshes use an island-local origin, including distant silhouettes. Static
// props share a packed vertex buffer; grass uses a separate nonsolid batch.
const {sin,cos,PI,hypot,max,min,abs,sqrt}=Math, TAU=PI*2;
const clamp=(x,l,r)=>min(r,max(l,x));
const random=s=>()=> (s=s*16807%2147483647)/2147483647;
const at=(a,i)=>a[Math.floor((i-Math.floor(i))*a.length)];
const palette={
  meadow:['#99c558','#628d40','#ccda6c','#d1aa6f','#688a43','#85b532','#d6552f','#e48438','#99462d'],
  sakura:['#aac96b','#608d6a','#eed990','#cdb886','#e76d95','#ffbad3','#a43d4f','#e86440','#613c49'],
  frost:['#c4e5fb','#82aecc','#e0fcff','#9fbdd4','#2a7b83','#d9faff','#28547f','#398c98','#467aaa'],
  ruin:['#c0c265','#758c56','#d9bc71','#cbaf85','#4b876a','#85b953','#845834','#cb762e','#a3543e'],
  forest:['#7db748','#34694e','#a2ca43','#ac9251','#298968','#7abc41','#ba5a32','#b7772f','#447659'],
  desert:['#f2c581','#d09563','#ffdd95','#c28856','#5aa868','#79bf84','#1b899d','#449db9','#d45729'],
  glow:['#4a908d','#314971','#62b2b0','#9684ad','#9371dc','#52efef','#a03cb5','#434d9b','#1aaab4'],
  storm:['#68879c','#3d4d72','#86b4bd','#929fb5','#297d84','#4ea1a3','#3d6978','#ad4b45','#3f6983']
};
const wood='#734229',beam='#542e24',gold='#f5b348',cloth='#ffedc3',stone='#847579',ink='#312336',roof='#b9482b';
const colors=new Map();
function color(v){
  if(typeof v!=='string')return v;
  if(!colors.has(v))colors.set(v,new T.Color(v));
  return colors.get(v);
}
function tone(v,k){return color(v).clone().multiplyScalar(k);}
const ico=new T.IcosahedronGeometry(1,0).attributes.position.array;
const faces=[];
for(let i=0;i<ico.length;i+=9)faces.push([[...ico.slice(i,i+3)],[...ico.slice(i+3,i+6)],[...ico.slice(i+6,i+9)]]);
class Batch {
  constructor(){
    this.pos=[];this.col=[];this.effects=[];this.idx=[];this.uv=[];
    this.base=[0,0,0,1,0,1];this.stack=[];
  }
  frame(x,y,z,a=0,s=1){
    const [X,Y,Z,C,S,H]=this.base;
    this.stack.push(this.base);
    this.base=[X+C*x+S*z,Y+H*y,Z-S*x+C*z,(C*cos(a)-S*sin(a))*s,(S*cos(a)+C*sin(a))*s,H*s];
  }
  pop(){this.base=this.stack.pop();}
  vertex(x,y,z,f,k=1,fx=0){
    const [X,Y,Z,C,S,H]=this.base;
    this.pos.push(X+C*x+S*z,Y+H*y,Z-S*x+C*z);
    const c=color(f);
    this.col.push(min(255,255*c.r*k),min(255,255*c.g*k),min(255,255*c.b*k));
    this.effects.push(fx);
  }
  triangle(a,b,d,f,fx=0){
    const n=this.effects.length;
    this.vertex(...a,f,1,fx);this.vertex(...b,f,1,fx);this.vertex(...d,f,1,fx);
    this.idx.push(n,n+1,n+2);
  }
  quad(a,b,d,e,f,fx=0){
    const n=this.effects.length;
    this.vertex(...a,f,1,fx);this.vertex(...b,f,1,fx);this.vertex(...d,f,1,fx);this.vertex(...e,f,1,fx);
    this.idx.push(n,n+1,n+2,n,n+2,n+3);
  }
  box(x,y,z,w,h,d,f,fx=0){
    const a=x-w/2,b=x+w/2,u=y-h/2,v=y+h/2,l=z-d/2,r=z+d/2;
    this.quad([a,u,r],[b,u,r],[b,v,r],[a,v,r],f,fx);
    this.quad([b,u,l],[a,u,l],[a,v,l],[b,v,l],f,fx);
    this.quad([b,u,r],[b,u,l],[b,v,l],[b,v,r],f,fx);
    this.quad([a,u,l],[a,u,r],[a,v,r],[a,v,l],f,fx);
    this.quad([a,v,r],[b,v,r],[b,v,l],[a,v,l],f,fx);
    this.quad([a,u,l],[b,u,l],[b,u,r],[a,u,r],f,fx);
  }
  // Tapered pillars. y is the bottom rather than the centre.
  cone(x,y,z,r,q,h,f,n=8,fx=0){
    for(let i=0;i<n;i++){
      const a=i*TAU/n,b=(i+1)*TAU/n;
      const A=[x+r*sin(a),y,z+r*cos(a)],B=[x+r*sin(b),y,z+r*cos(b)],
        C=[x+q*sin(b),y+h,z+q*cos(b)],D=[x+q*sin(a),y+h,z+q*cos(a)];
      this.quad(A,B,C,D,f,fx);
      if(q>.001)this.triangle([x,y+h,z],D,C,f,fx);
    }
  }
  span(a,b,width,f,fx=0){
    const x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2],l=hypot(x,z);
    if(l<.001)return this.box(b[0],(a[1]+b[1])*.5,b[2],width,abs(y),width,f,fx);
    const u=width*.5/l,v=u/hypot(l,y);
    const corners=p=>[-1,1].flatMap(i=>[-1,1].map(j=>[p[0]-z*u*i-x*y*v*j,p[1]+l*l*v*j,p[2]+x*u*i-z*y*v*j]));
    const A=corners(a),B=corners(b);
    for(let [i,j] of [[0,1],[1,3],[3,2],[2,0]])this.quad(A[i],A[j],B[j],B[i],f,fx);
  }
  ball(x,y,z,a,b,d,f,fx=0){
    f=color(f);
    for(const face of faces){
      const n=this.effects.length;
      for(const p of face)this.vertex(x+a*p[0],y+b*p[1],z+d*p[2],f,.87+.26*p[1],fx);
      this.idx.push(n,n+1,n+2);
    }
  }
  mesh(material){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(this.pos,3));
    g.setAttribute('color',new T.Uint8BufferAttribute(this.col,3,true));
    g.setAttribute('effect',new T.Float32BufferAttribute(this.effects,1));
    if(this.uv.length)g.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2));
    g.setIndex(this.idx);
    g.computeVertexNormals();
    const a=g.attributes.normal.array,packed=new Int8Array(a.length);
    for(let i=0;i<a.length;i++)packed[i]=clamp(a[i],-1,1)*127;
    g.setAttribute('normal',new T.Int8BufferAttribute(packed,3,true));
    g.computeBoundingSphere();
    return new T.Mesh(g,material);
  }
}

function surfaces(){
  const time={value:0},wind={value:1},night={value:0};
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=256;
  let seed=random(277);
  let ctx=canvas.getContext('2d');
  const a=ctx.createImageData(256,256);
  for(let i=0;i<a.data.length;i+=4){
    a.data[i]=seed()*255;a.data[i+1]=seed()*255;a.data[i+2]=seed()*255;a.data[i+3]=255;
  }
  ctx.putImageData(a,0,0);
  const grain=new T.CanvasTexture(canvas);grain.wrapS=grain.wrapT=T.RepeatWrapping;
  const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
  mat.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{uTime:time,uWind:wind,uNight:night,uGrain:{value:grain}});
    const shared='varying vec3 vPoint; varying float vEffect; uniform float uTime,uWind,uNight;\n';
    shader.vertexShader=shared+'attribute float effect;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vEffect=effect;vPoint=position;
      if (effect>0.0 && effect<1.99){
        float sway=sin(position.x*.39+position.z*.16+uTime*2.21)
          +.48*sin(position.z*1.18+position.x*.9+uTime*3.22);
        transformed.xz+=vec2(.13,.055)*sway*uWind*effect;
      }`);
    shader.fragmentShader=shared+'uniform sampler2D uGrain;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec2 coord=vPoint.xz+vec2(vPoint.y*.81,vPoint.y*.46);
      float grain=texture2D(uGrain,coord*.022).g;
      float wash=texture2D(uGrain,coord*.0033).r;
      outgoingLight*=.84+.16*grain+.17*wash;
      #ifdef USE_MAP
        vec2 path=vPoint.xz;
        float under=texture2D(uGrain,path*.022).b;
        path.y+=.015*sin(3.*path.x)+.02*(under-.5);
        path.x+=.12*mod(floor(path.y),2.)+.11*sin(.46*path.y);
        vec2 cell=abs(fract(path*vec2(1.08,1.0)+.5)-.5);
        float stone=smoothstep(.43,.51,max(cell.x,cell.y)+.05*under);
        float pathMix=1.-smoothstep(2.,2.75,abs(vPoint.x)+.58*(wash-.5));
        outgoingLight*=1.+pathMix*(.085+.22*(under-.5)-.38*stone);
      #endif
      if(vEffect>2.6 && vEffect<3.4){
        outgoingLight+=vec3(1.0,.43,.085)*(.024+uNight*1.35);
      }else if(vEffect>3.65 && vEffect<4.35){
        outgoingLight+=vColor.rgb*(.38+uNight);
      }else if(vEffect>4.55){
        float ripple=texture2D(uGrain,coord*vec2(.005,.017)-vec2(.015,.009)*uTime).g;
        outgoingLight+=vec3(.26,.73,.92)*(.13+.72*smoothstep(.66,.90,ripple));
      }
      #include <opaque_fragment>`);
  };
  const water=new T.MeshBasicMaterial({transparent:true,vertexColors:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true});
  water.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{uTime:time,uNight:night,uGrain:{value:grain}});
    shader.vertexShader='varying vec2 vFalls;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvFalls=uv;');
    shader.fragmentShader='varying vec2 vFalls;uniform float uTime,uNight;uniform sampler2D uGrain;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec2 uvf=vFalls;
      float f=texture2D(uGrain,uvf*vec2(.21,.048)-vec2(0.,uTime*.07)).r;
      float g=texture2D(uGrain,uvf*vec2(.097,.023)-vec2(0.,uTime*.04)).g;
      float a=clamp(1.-uvf.y*uvf.y*1.3+.32*(g-.5),0.,1.);
      outgoingLight=mix(outgoingLight,vec3(.85,1.,1.),smoothstep(.24,.87,(g+f)*.5));
      outgoingLight*=1.-uNight*.62;
      diffuseColor.a=a*(.44+.54*f)*smoothstep(.0,.084,min(uvf.x,1.-uvf.x));
      #include <opaque_fragment>`);
  };
  // Hand-shaped leaf clusters on alpha-tested cards. The cards are grouped
  // in one mesh and don't need the transparency pass or per-tree sorting.
  const stamp=document.createElement('canvas');
  stamp.width=stamp.height=256;ctx=stamp.getContext('2d');
  for(let i=0;i<147;i++){
    const a=seed()*TAU,d=104*sqrt(seed()),k=seed()*.57+.65;
    let brightness=180+Math.floor(seed()*76);
    ctx.fillStyle='rgb('+brightness+','+brightness+','+brightness+')';
    ctx.save();ctx.translate(128+cos(a)*d,128+sin(a)*d*.8);
    ctx.rotate(.56*sin(a)-.21*d*.01+seed()-.5);
    ctx.scale(k,k);ctx.beginPath();ctx.moveTo(0,13);
    ctx.bezierCurveTo(-12,-7,-7,-18,2,-20);
    ctx.bezierCurveTo(15,-9,10,7,0,13);ctx.fill();ctx.restore();
  }
  const leaves=new T.MeshLambertMaterial({map:new T.CanvasTexture(stamp),side:T.DoubleSide,alphaTest:.52,vertexColors:true});
  leaves.map.colorSpace=T.SRGBColorSpace;
  leaves.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{uTime:time,uWind:wind,uNight:night});
    shader.vertexShader='uniform float uTime,uWind;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      transformed.x+=.16*uWind*sin(position.x*.8+position.z+uTime*2.)*uv.y;
      transformed.y+=.124*uWind*sin(position.x*.3+uTime*2.4)*uv.y;`);
    shader.fragmentShader='uniform float uNight;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      outgoingLight=mix(outgoingLight,diffuseColor.rgb*(.83-.62*uNight),.5);
      #include <opaque_fragment>`);
  };
  return {mat,leaves,water,time,night,wind};
}


// Meadow paint, cobbles, paths and contact shadows all live on one ground map.
function turf(o,p,trees,rocks,pal){
  const r=o.r,rd=random(348+o.id),canvas=document.createElement('canvas');
  canvas.width=canvas.height=r>=100?1536:1024;
  const c=canvas.getContext('2d',{alpha:false}),k=canvas.width/(2*r);
  c.setTransform(k,0,0,k,r*k,r*k);
  c.fillStyle=pal[0];c.fillRect(-r,-r,2*r,2*r);
  function circle(x,z,a,f,h=a){
    c.fillStyle=f;c.beginPath();c.ellipse(x,z,a,h,0,0,TAU);c.fill();
  }
  function bloom(x,z,w,start,end){
    const g=c.createRadialGradient(x,z,0,x,z,w);
    g.addColorStop(0,start);g.addColorStop(1,end);
    c.fillStyle=g;c.fillRect(x-w,z-w,w*2,w*2);
  }
  for(let i=0;i<400;i++){
    const x=(2*rd()-1)*r,z=(2*rd()-1)*r,f=pal[rd()<.48?1:2];
    bloom(x,z,3+rd()*19,f+'a2',f+'00');
  }
  c.lineCap='round';
  function pave(x,z,u,v,w){
    c.beginPath();c.moveTo(x,z);c.lineTo(u,v);
    for(let [offset,s] of [[2.5,'44'],[1.2,'aa'],[0,'ff']]){
      c.lineWidth=w+offset;c.strokeStyle=pal[3]+s;c.stroke();
    }
    let l=hypot(u-x,v-z);
    for(let j=0;j<l*7;j++){
      const t=rd(),a=x+(u-x)*t+(rd()-.5)*w,b=z+(v-z)*t+(rd()-.5)*w;
      circle(a,b,.14+rd()*.43,rd()<.47?'#ffefbc4c':'#8d522c2e',rd()*.32);
    }
  }
  for(const {x,z,z0} of p.streets)pave(0,z0,x,z,2.95);
  for(const {x,z,r:w,kind} of p.lots)if(kind!=='ruin'){
    const u=Math.abs(x)<23?0:x-Math.sign(x)*(w+4);
    pave(u,z,x,z,2.1);
    circle(x,z,w,pal[3]+'ca');
    bloom(x,z,w*1.6,'#452730fc','#35153100');
  }
  pave(0,r,0,-r*.79,5.05);
  for(let i=0;i<2*r;i++){
    const z=r-i;
    if(z<-r*.78)break;
    for(let j=-2;j<=2;j++)if(rd()>.17){
      const x=j*.94+.15*(i%2);
      c.fillStyle=rd()<.5?'#fff9cf45':'#75433521';
      c.beginPath();c.roundRect(x-.41,z-.44,.84,.91,.12);c.fill();
    }
  }
  for(let i=0;i<48000;i++){
    const x=rd()*2*r-r,z=rd()*2*r-r;
    c.fillStyle=rd()<.57?'#19361017':'#ffffcb28';
    c.fillRect(x,z,.14+.42*rd(),.17+.16*rd());
  }
  for(const {x,z,h} of trees){
    bloom(x-.7,z+.8,h*.63,'#092037aa','#09341c00');
    bloom(x,z,h*.29,'#1236419b','#09341c00');
  }
  for(let [x,y,z,w] of rocks)bloom(x,z,w*2,'#152535aa','#101d3100');
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;return map;
}

function landform(o,group,M,detail,trees,rocks,b){
  const {r,biome}=o,p=plan(o),h=(x,z)=>ground(o,x,z)-o.y;
  const pal=palette[biome],rand=random(129+o.id),top=detail?new Batch():b;
  const N=detail?max(100,Math.ceil(r*1.32)):48,R=detail?Math.ceil(r*.44):7;
  let start=top.effects.length;
  for(let i=0;i<=R;i++)for(let j=0;j<N;j++){
    const a=j*TAU/N,d=i*r/R,x=d*cos(a),z=d*sin(a);
    const f=detail?'#ffffff':pal[0];
    top.vertex(x,h(x,z),z,f,.965+rand()*.06);
    if(detail)top.uv.push(.5+x/(2*r),.5-z/(2*r));
    if(i>0){
      const u=start+i*N+j,v=start+i*N+(j+1)%N;
      top.idx.push(u-N,v-N,u,v-N,v,u);
    }
  }
  if(detail){
    const mat=M.mat.clone();
    mat.onBeforeCompile=M.mat.onBeforeCompile;
    mat.map=turf(o,p,trees,rocks,pal);
    const mesh=top.mesh(mat);mesh.receiveShadow=true;group.add(mesh);
  }
  // Flowing basalt strata taper to staggered inverted peaks below the grass.
  const cliff=biome==='desert'?'#b77a59':biome==='frost'?'#8eafcf':biome==='storm'?'#51537c':'#817689';
  const levels=[[1,0,pal[0]],[1.005,-.022,pal[1]],[1,-.049,'#71604f'],[.982,-.132,cliff],[.934,-.33,cliff],[.74,-.43,'#514452'],[.59,-.62,'#594762'],[.37,-.78,'#504369'],[.19,-.9,'#534066'],[.01,-1.15,'#434066']];
  start=b.effects.length;
  for(let i=0;i<levels.length;i++)for(let j=0;j<N;j++){
    const [d,e,f]=levels[i],a=j*TAU/N,v=sin(a*15)+cos(a*7)*1.53+.62*cos(a*23);
    const q=d+min(.043,i*i*.0016)*(v+.67*rand());
    const x=q*r*cos(a),z=q*r*sin(a);
    const y=h(r*cos(a),r*sin(a))+e*r*(1+min(i*.064,.22)*(rand()-.54+v*.39));
    b.vertex(x+i*i*.001*r,y,z,f,.79+rand()*.48);
    if(i>0){
      const u=start+i*N+j,w=start+i*N+(j+1)%N;
      b.idx.push(u-N,w-N,u,w-N,w,u);
    }
  }
  // Cracked stone ribs project through the rim and break the radial silhouette.
  const ribs=detail?Math.ceil(r*.77):26;
  for(let i=0;i<ribs;i++){
    const a=i*TAU/ribs,k=.015+rand()*.056,u=r*(.982+rand()*.034);
    const x=u*cos(a),z=u*sin(a),y=h(x,z)-r*(.03+.041*rand());
    const w=r*k,l=r*(.091+.22*rand());
    b.ball(x,y-l*.81,z,w,l,w*.91,tone(cliff,.83+rand()*.71));
    b.ball(x,y-l*.13,z,w*1.02,w*.61,w*1.01,pal[1]);
    if(detail&&i%2===0){
      const m=r*(1.09+.13*rand()),e=cos(a)*m,v=sin(a)*m;
      b.ball(e,-r*(.35+.34*rand()),v,w*.41,w*1.2,w*.41,cliff);
    }
  }
  const rockCount=detail?Math.floor(r*1.4):30;
  for(let i=0;i<rockCount;i++){
    const a=i*TAU/rockCount,k=rand(),d=r*(.993-.59*k*k);
    const x=d*cos(a),z=d*sin(a),y=h(x,z)-r*(.156+.52*k*k);
    const w=r*(.022+.086*rand()),l=r*(.087+.22*rand());
    const pale=biome==='frost';
    b.ball(x,y-l*.56,z,w,l,w*.83,tone(cliff,.84+rand()*.5));
    if(detail&&k<.4){
      b.ball(x,y+l*.14,z,w*.74,w*.49,w*.72,pal[1]);
      if(!pale)for(let j=0;j<5;j++){
        const q=x+w*rand()*.7,u=z+rand()*w*.7;
        b.triangle([q-.33,y,u],[q+.36,y,u+.25],[q-.4,y-r*rand()*.24,u-.35],pal[1],.43);
      }
    }
  }
  // A necklace of folded basalt and trailing gardens outside the walkable
  // rim. Leave both the landing corridor and the outgoing stream unobstructed.
  const C=detail?119:36;
  for(let i=0;i<C;i++){
    const angle=i*TAU/C,ca=cos(angle),sa=sin(angle);
    if(sa>.8&&abs(ca)<.094||p.wet&&sa>.67&&ca<-.41&&ca>-.69)continue;
    const x=r*ca,z=r*sa,y=h(x,z),k=.035+.036*(.5+.5*sin(8*angle))+.045*rand();
    const rise=sa<-.32?.064+.099*cos(angle*5)**2:.019;
    b.frame(x,y,z,PI/2-angle);
    const d=r*k,A=r*(rise*rand()-.05);
    const B=r*(.22+.15*cos(12*angle)+k*rand());
    b.ball(0,A-B*.56,d*.61,d*.83,B*.77,d*.78,tone(cliff,.96+.49*rand()));
    b.ball(0,A-.31*d,d*.64,d*.92,d*.51,d*.79,tone(pal[1],.91+rand()*.42));
    if(detail){
      for(let j=0;j<7;j++){
        const px=(rand()-.5)*d,pz=d*(.86+rand()*.41);
        const top=A-d*(.042+rand()*.21),bottom=top-r*rand()*.22;
        b.triangle([px-.18*d,top,pz],[px+.13*d,top,pz],[px+.14*d,bottom,pz+.17*d],pal[j%2],.53);
      }
      if(rand()>.43){
        let pink=o.biome==='sakura'||o.id===0&&rand()>.47;
        const f=pink?'#e17a95':pal[1];
        b.ball(0,A+.11*d,d*.71,d*.43,d*.28,d*.42,f);
        b.ball(.24*d,A+.22*d,d*.61,d*.32,d*.23,d*.31,tone(f,1.31));
      }
    }
    b.pop();
  }
}

// Ruined aqueducts mark the entrance to the former observatory. Beyond the
// northern boundary they frame the skyline without obscuring a quest marker.
function arches(o,b,detail){
  if(o.biome!=='ruin'&&o.id!==0)return;
  const rand=random(536+o.id),pal=palette[o.biome];
  const rock='#8d8690',wall='#debb8e',plinth='#b79773';
  const scale=o.r/135;
  b.frame(0,0,-o.r*1.105,0,scale);
  for(let j=-3;j<=3;j++){
    const x=j*17,high=abs(j)===3;
    b.ball(x,-13,0,17,36+rand()*11,20,rock);
    b.ball(x,9,0,15,10,17,pal[1]);
    b.box(x,16,0,4,29,6,wall);
    b.box(x,23.4,0,5,1.65,7,plinth);
    b.box(x,30.8,0,5,1.39,7,plinth);
    if(high){
      b.cone(x,15,0,6.9,4.38,19.2,wall,8);
      b.cone(x,34.2,0,6.2,.01,8.6,o.id===0?roof:'#3b9597',8);
      b.cone(x,41.4,0,.43,.13,3.5,gold,5);
      if(detail)for(let k=0;k<3;k++)b.box(x+(k-1)*2.39,30.4,4.42,1.2,3.3,.66,'#524551',3);
    }
    if(j===3)continue;
    const N=detail?12:6;
    for(let k=0;k<N;k++){
      const X=angle=>x+8.5+6.7*cos(angle),Y=angle=>23.1+6.7*sin(angle);
      const a=k*PI/N,v=(k+1)*PI/N;
      for(const z of [-3,3])b.quad([X(a),Y(a),z],[X(a),31,z],[X(v),31,z],[X(v),Y(v),z],tone(wall,.89+rand()*.19));
      b.quad([X(a),Y(a),-3],[X(a),Y(a),3],[X(v),Y(v),3],[X(v),Y(v),-3],stone);
    }
    b.box(x+8.5,31.37,0,17.1,.88,6.95,plinth);
    if(detail)for(let k=0;k<8;k++)b.box(x+1+2.14*k,32.27,2.72,1.26,1.1,1.05,wall);
  }
  b.pop();
}

function spring(o,group,M,detail,b){
  const p=plan(o),r=o.r;
  if(!p.wet)return;
  const h=(x,z)=>ground(o,x,z)-o.y,rd=random(165+o.id);
  const water=o.biome==='frost'?'#8de1fb':'#289eb8';
  let stop=.75;
  while(hypot(p.stream(stop),r*stop)<r)stop+=.001;
  const R=detail?76:16,C=detail?14:4,start=b.effects.length,banks=[];
  for(let i=0;i<=R;i++){
    const v=.047+(stop-.047)*i/R,z=r*v,x=p.stream(v),w=p.bank(v)*min(1,sqrt(i/R)*3.7);
    for(let j=0;j<=C;j++){
      const t=2*j/C-1,edge=clamp((i/R-.845)/.155,0,1);
      const aEnd=Math.atan2(stop*r,p.stream(stop))-t*.045;
      const u=(x+t*w*(1+.026*sin(i*.66)))*(1-edge)+r*cos(aEnd)*edge;
      const vEnd=z*(1-edge)+r*sin(aEnd)*edge,a=h(u,vEnd)+.13;
      const f=j===0||j===C?'#dfffe8':abs(t)>.76?'#5fe3d2':water;
      b.vertex(u,a,vEnd,f,.92+rd()*.1,5);
      if(i>0&&j>0){
        const n=start+i*(C+1)+j;
        b.idx.push(n,n-C-1,n-C-2,n,n-C-2,n-1);
      }
    }
    if(detail&&i%2===0)for(const q of [-1,1]){
      const u=x+q*w*(.9+rd()*.25),k=.25+rd()*.65;
      if(!p.nearSite(u,z,1))banks.push([u,h(u,z),z,k*1.3,k,k,'#82a7a4']);
    }
  }
  for(const stone of banks)b.ball(...stone);
  // Converging threads of foam, translucent spray and two different fall speeds.
  const fx=new Batch();
  function cascade(angle,width,depth){
    const C=detail?23:9,H=detail?18:9,offset=fx.effects.length;
    for(let i=0;i<=H;i++)for(let j=0;j<=C;j++){
      const a=angle+width*(j/C-.5),s=i/H,d=r*(.995+.093*(1-Math.exp(-s*24))+.022*s*sin(j*1.24));
      const u=r*cos(a),v=r*sin(a);
      const y=h(u,v)+.28-r*depth*(.22*s+.78*s*s)+.19*sin(j);
      const x=d*cos(a),z=d*sin(a);
      fx.vertex(x,y,z,j%3===0?'#d6fcff':'#4dc2ea');fx.uv.push(j/C,s);
      if(i*j>0){
        let q=offset+i*(C+1)+j;
        fx.idx.push(q,q-C-1,q-C-2,q,q-C-2,q-1);
      }
    }
  }
  const angle=Math.atan2(r*stop,p.stream(stop));
  cascade(angle,.101,1.22);cascade(angle+.038,.029,.84);
  if(o.id!==0&&o.r>105)cascade(-.23,.08,.85);
  const mesh=fx.mesh(M.water);mesh.renderOrder=1;group.add(mesh);
}


function homes(o,b,group,M,detail){
  const p=plan(o),pal=palette[o.biome],rand=random(o.id+88876);
  const bells=group.userData.bells=[];
  const goldLight='#ffc54e',glass='#396176';
  function light(x,y,z,w,h,frame=true){
    b.box(x,y,z,w,h,.09,glass,3);
    if(frame){
      b.box(x,y,z+.076,.086,h,.095,beam);
      b.box(x,y+h*.067,z+.076,w,.075,.095,beam);
      b.box(x,y-h*.53,z,w+.37,.15,.36,wood);
    }
  }
  function lantern(x,y,z){
    b.box(x,y,z,.32,.58,.32,goldLight,3);
    b.box(x,y-.29,z,.39,.08,.39,wood);b.cone(x,y+.28,z,.35,.09,.21,beam,4);
  }
  function cottage(lot,i){
    const high=i%3===0,H=high?6.38:3.79,W=4.3,D=3.62;
    const wall=['#ffe2ad','#ffdfbd','#ffedce','#ecc491','#fae8cb'][i%5];
    const tile=pal[6+i%3];
    b.box(0,(H-2.8)*.5,0,W*2,H+2.8,D*2,wall);
    for(let side of [-1,1]){
      b.triangle([-W,H,D*side],[W,H,D*side],[0,H+2.7,D*side],wall);
      b.quad([0,H+2.93,-4.1],[0,H+2.93,4.1],[side*4.97,H-.25,4.1],[side*4.97,H-.25,-4.1],tile);
    }
    b.box(1.94,H+2,1,1,3.42,1,'#cf8756');
    if(!detail)return;
    b.box(0,-.75,0,W*2+.29,2.16,D*2+.32,'#937e69');
    b.box(2,H+3.71,1,1.25,.32,1.2,wall);
    b.box(0,H+2.99,0,.29,.22,8.42,'#88422e');
    // Terracotta battens, projecting eaves and raked bargeboards.
    for(const side of [-1,1]){
      const edge=side*4.94;
      b.box(edge,H-.31,0,.23,.29,8.23,beam);
      for(let j=1;j<=9;j++)b.box(edge*j/10,H+2.96-.318*j,0,.09,.1,8.22,tone(tile,.7));
      for(const end of [-1,1]){
        b.span([0,H+2.94,4.13*end],[edge,H-.25,4.13*end],.22,wood);
        b.box(4.26*side,H*.5,3.58*end,.25,H,.25,wood);
      }
      b.frame(0,0,0,side<0?PI:0);
      b.box(0,H-.09,D+.02,8.6,.21,.23,wood);
      if(high)b.box(0,3.49,D+.02,8.76,.2,.2,wood);
      b.box(0,H+1.05,D+.05,1.22,1.53,.23,wood);
      light(0,H+1.04,D+.17,.9,1.3);
      for(const x of [-2.69,2.69]){
        for(let j=0;j<=Number(high);j++){
          let y=1.92+j*2.92;
          b.box(x,y,D+.1,1.48,1.93,.24,beam);
          light(x,y,D+.24,1.25,1.65);
          for(let a of [-1,1])b.box(x+.92*a,y,D+.16,.43,1.8,.19,i%2?teal:roof);
          if(side===1&&j===0){
            b.box(x,y-.95,D+.4,1.8,.27,.62,wood);
            for(let k=0;k<6;k++)b.ball(x-.7+.28*k,y-.7+rand()*.16,D+.43,.26,.21,.28,k%2?'#e44955':'#61862b');
          }
        }
      }
      b.box(0,1.44,D+.09,2.07,2.83,.23,beam);
      b.box(0,1.35,D+.2,1.71,2.66,.12,i%3?wood:teal);
      for(let m=-2;m<=2;m++)b.box(m*.29,1.37,D+.271,.035,2.52,.025,beam);
      for(const y of [.45,2.1])b.box(-.46,y,D+.299,.83,.112,.043,ink);
      b.box(.57,1.4,D+.32,.15,.17,.14,gold);
      b.box(0,2.93,D+.36,2.53,.23,1.07,tile);
      b.box(0,.14,D+.41,2.37,.28,1.05,'#b99f8c');
      if(side===1)lantern(1.29,2.23,D+.43);
      b.pop();
      b.frame(0,0,0,side*PI/2);
      for(let k of [-1.63,1.63]){
        b.box(k,1.9,W+.04,1.62,1.86,.16,wood);
        light(k,1.91,W+.13,1.32,1.55);
        if(high)light(k,4.77,W+.12,1.33,1.78);
      }
      b.pop();
    }
  }
  const teal='#196e72';
  function stall(i){
    const accent=i%2?teal:'#d14134';
    b.box(0,.6,0,5.25,1.43,2.96,wood);
    if(!detail){b.box(0,3.21,0,5.86,1.1,4.5,accent);return;}
    for(let x of [-2.4,2.4])for(let z of [-1.25,1.25])b.box(x,1.53,z,.17,4.41,.17,beam);
    for(let j=0;j<9;j++){
      let x=(j-4.5)*.68,f=j%2?cloth:accent;
      for(const z of [-2.25,2.25])b.quad([x,3.96,0],[x+.68,3.96,0],[x+.68,3.07,z],[x,3.07,z],f);
      b.box(x+.34,2.89,2.25,.676,.38,.08,f);
      b.triangle([x,2.73,2.25],[x+.68,2.73,2.25],[x+.34,2.5,2.25],f);
    }
    b.box(0,1.22,0,5.47,.17,3.32,'#ae6c33');
    for(let j=-1;j<=1;j++){
      b.box(j*1.55,1.36,.51,1.42,.25,1.33,beam);
      for(let k=0;k<9;k++)b.ball(j*1.55+.37*(k%3-1),1.53+rand()*.13,.09+Math.floor(k/3)*.37,.24,.26,.24,['#cf3438','#f09d2b','#8bb03c'][j+1]);
    }
    lantern(2.42,2.15,1.66);
  }
  function pillar(relic){
    for(let j=0;j<3;j++)b.cone(0,-1.78+j*.61,0,4.63-j*.34,4.51-j*.34,1.16,'#b9a391',8);
    for(let i=0;i<9;i++){
      const a=i*TAU/9;
      b.frame(sin(a)*3.23,0,cos(a)*3.23,a);
      const h=(i*7+o.id)%4===0?5.6:12;
      b.cone(0,.45,0,.77,.57,h,'#d5c1b4',7);
      b.box(0,h+.6,0,1.36,1.09,1.38,'#ab9293');
      if(h>8)b.box(0,h+1.56,0,2.64,1.54,1.21,'#dfceab');
      b.pop();
    }
    b.cone(0,14.1,0,3.74,3.3,.7,'#f4d999',12);
    b.cone(0,14.8,0,3.37,.14,4.6,o.biome==='storm'?'#2f6271':'#3f9a97',12);
    b.cone(0,19,0,.56,.05,3.6,gold,6);
    b.cone(0,3,0,0,1.31,2.4,'#4beade',6,4);
    b.cone(0,5.4,0,1.31,0,2.4,'#9df9fd',6,4);
  }
  function tower(mill,l){
    const h=mill?16.7:23.6,top=mill?3.05:2.85;
    const plaster='#f8e3c0',style=o.biome==='meadow'?roof:pal[6];
    b.cone(0,-2.1,0,4.66,top,h+2.1,plaster,12);
    b.cone(0,h-.25,0,top+1.05,top+1,.65,wood,12);
    b.cone(0,h+.4,0,top+1.21,top-.12,1.33,style,12);
    b.cone(0,h+1.73,0,top-.12,.19,mill?4:7.14,style,12);
    const mast=h+(mill?5.73:8.87);
    b.cone(0,mast,0,.12,.1,3.1,gold,6);
    b.triangle([0,mast+1.15,0],[0,mast+3.1,0],[4.6,mast+1.83,0],roof,1.5);
    if(detail){
      b.cone(0,-1.67,0,5.06,4.72,3.04,'#938178',12);
      b.box(0,1.56,4.47,2.35,3.05,.54,wood);lantern(1.5,2.59,4.68);
      for(let i=0;i<8;i++){
        b.frame(0,0,0,i*TAU/8);
        for(let j=0;j<(mill?2:3);j++){
          const radius=4.14-j*(mill?.4:.34),y=5.39+j*4.52;
          b.box(0,y,radius,1.16,2.04,.3,wood);
          light(0,y,radius+.17,.87,1.71);
        }
        b.pop();
      }
      if(!mill)for(let i=0;i<4;i++){
        b.frame(0,h-3.6,0,i*PI/2);
        b.ball(0,0,3,2.24,2.24,.49,wood);b.ball(0,0,3.19,2,2,.49,cloth);
        b.span([0,0,3.69],[0,1.51,3.69],.13,beam);b.span([0,0,3.69],[.9,.46,3.69],.15,beam);
        b.pop();
      }
    }
    if(mill){
      const blades=new Batch();
      for(let j=0;j<4;j++){
        const n=detail?7:1;
        const uv=(u,v)=>{
          const a=j*PI/2;
          return [u*cos(a)-v*sin(a),u*sin(a)+v*cos(a),.08];
        };
        blades.span(uv(0,0),uv(12,0),.34,wood);
        for(let k=0;k<n;k++){
          let d=3+k*8.58/n,e=d+8.55/n;
          blades.quad(uv(d,.24),uv(d,d*.21+.65),uv(e,e*.21+.65),uv(e,.24),cloth);
          if(detail)blades.span(uv(e,.24),uv(e,e*.21+.75),.11,wood);
        }
        blades.span(uv(3,1.32),uv(11.58,3.15),.19,roof);
      }
      blades.ball(0,0,.3,1,1,.79,gold);
      const moving=blades.mesh(M.mat);moving.castShadow=detail;moving.scale.setScalar(l.s);
      moving.position.set(l.x+sin(l.dir)*4.65*l.s,ground(o,l.x,l.z)-o.y+(h-1.61)*l.s,l.z+cos(l.dir)*4.65*l.s);
      moving.rotation.order='YXZ';moving.rotation.y=l.dir;
      bells.push(moving);group.add(moving);
    }
  }
  for(const [i,l] of p.lots.entries()){
    const {x,z,kind}=l;
    b.frame(x,ground(o,x,z)-o.y,z,l.dir,l.s);
    if(kind==='cottage')cottage(l,i);
    if(kind==='stall')stall(i);
    if(kind==='mill'||kind==='tower')tower(kind==='mill',l);
    if(kind==='relic')pillar();
    if(kind==='ruin'){
      const h=(o.biome==='ruin'?9:3)+6*rand();
      b.box(0,-.2,0,3.8,2.3,3.8,stone);
      b.box(0,h*.46,0,2.48,h,2.48,'#b6a597');
      b.box(0,h,0,3.43,.85,3.41,'#9e958a');
      b.box(0,h+.58,0,3.49,.46,3.5,pal[1]);
      if(detail)for(let j=1;j<=3;j++)b.box(0,h*j/4,1.29,.46,.75,.06,'#88d7d5',4);
    }
    b.pop();
  }
}


function pier(o,b,detail,group){
  const p=plan(o),y=(x,z)=>ground(o,x,z)-o.y;
  const r=o.r;
  b.frame(0,0,r);
  b.box(0,-.54,-.49,7.39,.96,17.37,beam);
  if(!detail){b.pop();return;}
  const planks=['#c0844b','#a2643a','#bc7443','#9c5f37','#c28358'];
  const rand=random(128);
  for(let i=0;i<37;i++){
    const z=-8.78+i*.46;
    b.box(0,-.08,z,7.44,.22,.443,at(planks,rand()));
    for(let j=0;j<4;j++)b.box(rand()*4-2,.036,z+rand()*.26-.13,rand()*2.75,.012,.016,'#896046');
    for(let x of [-2.89,2.89])b.box(x,.039,z,.072,.021,.072,'#423640');
  }
  const lamps=[];
  function lamp(x,z,h){
    lamps.push(x,h+.48,z+r);
    b.box(x,h+.46,z,.67,.95,.67,'#ffcf6c',3);
    b.box(x,h-.04,z,.86,.14,.86,beam);
    b.box(x,h+1.06,z,.88,.18,.88,wood);
    b.cone(x,h+1.14,z,.76,.05,.5,'#2a6975',4);
    for(let u of [-.3,.3])for(let v of [-.3,.3])b.box(x+u,h+.5,z+v,.076,1,.076,beam);
    b.ball(x,h+1.69,z,.1,.15,.1,gold);
  }
  for(let q of [-1,1]){
    const x=q*3.43;
    b.box(x,-.63,0,.26,.48,17.29,'#a36537');
    for(let i=0;i<=5;i++){
      const z=-8.5+i*3.25,h=i%5===0?3.09:1.24;
      b.box(x,(h-2.57)/2,z,.47,h+2.57,.47,wood);
      b.box(x,h,z,.54,.19,.54,gold);
      for(let j=0;j<3;j++)b.box(x,1.08-j*.13,z,.536,.083,.536,'#ce995d');
      if(i%5===0)lamp(x,z,h);
      if(i===5)break;
      for(let j=0;j<9;j++){
        const step=j=>[x,1.04-.29*sin(PI*j/9),z+3.25*j/9];
        b.span(step(j),step(j+1),.087,'#edbc7a');
      }
      for(let h of [1,1.35])b.span([x,-2.52,z],[x,-.53,z+h],.24,wood);
    }
    // Bunting follows the avenue; no low hanging geometry over the entrance.
    for(let i=0;i<6;i++){
      const z=o.r*(.898-i*.134);
      const u=5.09*q;
      if(p.nearSite(u,z,.37)||p.onRoad(u,z,.25))continue;
      const h=y(u,z);
      b.box(u,h+2.7,z-r,.205,6.56,.205,beam);
      b.box(u,h+5.67,z-r,.58,.39,.58,'#ce9858');
      lamp(u,z-r,h+6);
      b.box(u+q*.91,h+5.01,z-r,2.64,.11,.11,wood);
      const cloth=i%2?'#118698':'#d24336';
      b.quad([u+q*.44,h+4.9,z-r],[u+q*1.96,h+4.9,z-r],[u+q*1.96,h+2.33,z-r],[u+q*.44,h+2.33,z-r],cloth,.47);
      b.triangle([u+q*.44,h+2.33,z-r],[u+q*1.96,h+2.33,z-r],[u+q*1.2,h+1.77,z-r],cloth,.47);
      for(let side of [-.065,.065]){
        const v=z-r+side,x=u+q*1.2;
        b.quad([x,h+4.65,v],[x+.43,h+3.52,v],[x,h+2.47,v],[x-.43,h+3.52,v],gold,.47);
        b.box(x,h+3.54,v,.22,.32,.025,'#fff9c0',.47);
      }
    }
  }
  for(const v of [.898,.61,.24]){
    const z=v*r,ht=ground(o,0,z)-o.y+6.6;
    if(p.nearSite(5,z,1)||p.nearSite(-5,z,1))continue;
    const pt=j=>[-5.09+j*10.18/14,ht-1.16*sin(j*PI/14),z-r];
    for(let j=0;j<14;j++){
      const a=pt(j),e=pt(j+1),m=pt(j+.5);
      b.span(a,e,.056,wood);
      b.triangle(a,e,[m[0],m[1]-.69,m[2]+.13],['#ba3927',cloth,'#167389',gold][j%4],.67);
    }
  }
  b.pop();
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(lamps,3));
  const m=new T.PointsMaterial({size:5,color:'#ff9b36',transparent:true,blending:T.AdditiveBlending,depthTest:false,depthWrite:false});
  m.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      diffuseColor.a *= pow(max(0.,1.-2.*length(gl_PointCoord-.5)),3.);
      #include <opaque_fragment>`);
  };
  group.userData.lamps=new T.Points(g,m);
  group.add(group.userData.lamps);
}

function foliagePlan(o){
  const r=o.r,p=plan(o),rnd=random(63287+o.id);
  const trees=[],rocks=[],forest=o.biome==='forest';
  function clear(x,z,w){
    return !p.onRoad(x,z,w)&&!p.nearSite(x,z,w)&&!p.inCreek(x,z,w)&&
      !p.lots.some(l=>(x-l.x)**2+(z-l.z)**2<(w+l.r+1)**2);
  }
  function tree(x,z,h,kind){
    if(!clear(x,z,1.27)||hypot(x,z)>r*.974)return;
    if(trees.some(p=>(p.x-x)**2+(p.z-z)**2<(.24*(p.h+h))**2))return;
    trees.push({x,z,y:ground(o,x,z)-o.y,h,kind});
  }
  for(const side of [-1,1]){
    for(let i=0;i<=7;i++)tree(side*(11.5+2*rnd()),r*.846-17*i,9.4+rnd()*5.2,i%3);
  }
  for(let i=0;i<r*(forest?3.4:1.76);i++){
    const a=rnd()*TAU,d=r*sqrt(rnd()),h=(5+10*rnd())*(forest?1.43:1);
    tree(d*cos(a),d*sin(a),h,Math.floor(rnd()*8));
  }
  for(let i=0;i<r*1.7;i++){
    const x=r*(rnd()*2-1),z=r*(rnd()*2-1),w=.43+rnd()**2*1.7;
    if(hypot(x,z)<r&&clear(x,z,w))rocks.push([x,ground(o,x,z)-o.y,z,w]);
  }
  return {trees,rocks,clear};
}

function grove(o,b,f,detail,cards){
  const rd=random(o.id+6969),pal=palette[o.biome],biome=o.biome;
  for(const [x,y,z,w] of f.rocks){
    if(!detail)continue;
    b.ball(x,y-.16,z,w,.73*w,.95*w,biome==='desert'?'#c98a60':'#6b7478');
    b.ball(x,y+w*.29,z,.85*w,.51*w,.86*w,pal[1]);
  }
  for(const {x,y,z,h,kind} of f.trees){
    const pine=biome==='frost'||(biome==='forest'&&kind<2);
    const desert=biome==='desert',fungus=biome==='glow',crystal=biome==='storm';
    const pink=biome==='sakura'||(biome==='meadow'&&(kind===0||kind===5));
    const green=at(['#438855','#59934a','#668f33','#92af36','#719b35'],rd());
    let shade=pink?'#f07d9d':fungus?pal[4]:crystal?'#3c6694':green;
    if(desert)shade='#438958';
    b.frame(x,y,z,kind*.91,h);
    if(crystal){
      for(let j=0;j<(detail?3:1);j++){
        const w=rd()*.3+.062;
        b.cone(-.25+j*.21,-.11,0,.14,.08,w+.32,'#455078',5);
        b.cone(-.25+j*.21,.21+w,0,.08,.001,.21,'#7bdfff',5,4);
      }
    }else if(pine){
      b.cone(0,-.14,0,.086,.046,.86,beam,5);
      for(let j=0;j<(detail?4:2);j++){
        let radius=detail?.32-j*.05:.31-j*.09,y=.16+j*(detail?.17:.35);
        b.cone(0,y,0,radius,.001,detail?.37:.58,pal[4],detail?8:5);
        if(biome==='frost')b.cone(0,y+.071,0,radius*.94,.001,detail?.34:.53,pal[5],detail?8:5);
      }
    }else if(fungus){
      b.cone(0,-.1,0,.13,.049,.98,'#7dccce',6,4);
      b.ball(0,.79,0,.47,.18,.47,shade,.28);
      b.ball(0,.735,0,.46,.106,.46,pal[5],4);
      if(detail)for(let j=0;j<10;j++)b.ball(.29*cos(j*2),.915,.29*sin(j*2),.041,.027,.041,'#e1faff',4);
    }else if(desert){
      b.cone(0,-.11,0,.081,.05,.83,wood,5);
      for(let i=0;i<9;i++){
        const a=i*TAU/9,u=sin(a),v=cos(a);
        b.triangle([0,.57,0],[u*.23+v*.09,.83,v*.23-u*.09],[u*.53,.43+.32*rd(),v*.53],i%2?shade:'#7aad55',.86);
      }
    }else{
      b.cone(0,-.12,0,.069,.032,.76,wood,6);
      b.ball(0,.75,0,.49,.347,.47,shade,.33);
      if(detail){
        for(let j=0;j<7;j++){
          const a=j*TAU/8,u=cos(a)*(.3+rd()*.14),v=sin(a)*(.3+.14*rd()),k=.58+rd()*.41;
          const light=pink?['#f895b9','#ffd0d7','#ea6f98']:['#78b339','#b2ca4e','#6bad3e'];
          b.span([0,.38,0],[u*.84,k,v*.83],.035,beam);
          b.ball(u,k,v,.224,.162+rd()*.1,.255,tone(shade,.83+rd()*.42),.48);
          b.ball(u+.01,k+.123,v,.186,.116,.196,at(light,rd()),.52);
          cards.frame(x,y,z,kind*.91,h);
          for(let m=0;m<12;m++){
            const d=TAU*m/12,q=u+cos(d)*.184,h1=k-.115+rd()*.247,z1=v+sin(d)*.194;
            cards.frame(q,h1,z1,PI/2-d);
            const l=.109+.067*rd(),slope=.082*sin(17*d);
            cards.quad([-l,-l,-slope],[l,-l,-slope],[l,l,slope],[-l,l,slope],m%3?at(light,rd()):shade);
            cards.uv.push(0,0,1,0,1,1,0,1);cards.pop();
          }
          cards.pop();
        }
      }
    }
    b.pop();
  }
}

function field(o,f){
  const b=new Batch(),rn=random(o.id+8080),r=o.r,desert=o.biome==='desert';
  const pal=palette[o.biome],colors=o.biome==='glow'?['#4affde','#fcadff']:['#fffdee','#ffc42f','#fff9a0','#f47f7a','#c083ef'];
  const n=Math.floor(r*r*(desert?.096:.57));
  for(let i=0;i<n;i++){
    const a=rn()*TAU,d=sqrt(rn())*r;
    const edge=i%5===0;
    const x=edge?(rn()<.5?-1:1)*(3.57+rn()*8.92):cos(a)*d,z=edge?(rn()*1.5-.54)*r:sin(a)*d;
    if(!f.clear(x,z,-.62))continue;
    const y=ground(o,x,z)-o.y;
    const h=(.32+rn()*.49)*(edge?1.23:1),q=sin(x*.22)+cos(z*.35)+.4*cos(x*.7+z*.83);
    const green=q<0?pal[1]:pal[2],red=at(colors,.5+.16*q+sin(z*.13)*.24);
    for(let j=0;j<4;j++){
      const u=x+rn()*.48-.24,v=z+rn()*.48-.24,w=rn()*.14+.068,idx=b.effects.length;
      b.vertex(u-w,y-.15,v-.065,pal[1],.95,0);b.vertex(u+w,y-.15,v+.055,pal[1],1,0);
      b.vertex(u+rn()*.3-.15,y+rn()*h*.67+.12,v+.086,green,1.15,h);
      b.idx.push(idx,idx+1,idx+2);
    }
    if((rn()<.15||q>1.12||edge&&rn()>.58)&&!desert){
      const idx=b.effects.length;
      b.vertex(x-.035,y-.1,z,pal[1]);b.vertex(x+.035,y-.1,z+.03,pal[1]);
      b.vertex(x,y+h+.05,z,green,1,h);b.idx.push(idx,idx+1,idx+2);
      const k=.15*h+.087;
      for(let j=0;j<4;j++){
        const a=j*PI/2;
        b.triangle([x,y+h-.064,z],[x+cos(a-.85)*k,y+h+.047,z+sin(a-.85)*k],
          [x+cos(a+.85)*k,y+h+.075,z+sin(a+.85)*k],red,h);
      }
    }
  }
  return b;
}


function fireflies(o){
  const p=new Float32Array(1024*3),rnd=random(52+o.id);
  for(let i=0;i<p.length;i+=3){
    const a=rnd()*TAU,d=sqrt(rnd())*o.r;
    p[i]=cos(a)*d;p[i+2]=sin(a)*d;
    p[i+1]=ground(o,p[i],p[i+2])-o.y+2+rnd()*12;
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(p,3));
  const mat=new T.PointsMaterial({size:.142,color:o.biome==='sakura'?'#ffbbcf':'#feffab',opacity:.72,transparent:true,depthWrite:false});
  mat.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      diffuseColor.a *= 1.-smoothstep(.19,.52,length((gl_PointCoord-.5)*vec2(1.,1.35)));
      #include <opaque_fragment>`);
  };
  const obj=new T.Points(g,mat);
  return obj;
}

export function createLandscape(scene){
  const M=surfaces(),cache=new Map();
  function* build(o,detail){
    const group=new T.Group();
    const b=new Batch(),f=foliagePlan(o);
    group.position.set(o.x,o.y,o.z);
    landform(o,group,M,detail,f.trees,f.rocks,b);
    spring(o,group,M,detail,b);
    arches(o,b,detail);
    if(detail)yield;
    homes(o,b,group,M,detail);
    if(detail)yield;
    const cards=new Batch();
    grove(o,b,f,detail,cards);
    if(cards.uv.length)group.add(cards.mesh(M.leaves));
    pier(o,b,detail,group);
    if(detail)yield;
    const mesh=b.mesh(M.mat);
    mesh.castShadow=mesh.receiveShadow=detail;
    group.add(mesh);
    if(detail){
      yield;
      const grass=field(o,f).mesh(M.mat);
      grass.receiveShadow=true;
      group.add(grass);
      group.userData.pollen=fireflies(o);
      group.add(group.userData.pollen);
    }
    scene.add(group);
    return group;
  }
  function release(o){
    let item=cache.get(o);
    if(!item?.near)return;
    scene.remove(item.near);
    for(let mesh of item.near.children){
      mesh.geometry.dispose();
      if(mesh.material!==M.mat&&mesh.material!==M.water&&mesh.material!==M.leaves){
        mesh.material.map?.dispose();mesh.material.dispose();
      }
    }
    item.near=null;
  }
  for(let o of islands)cache.set(o,{far:null,near:null});
  let phase=0,last=0;
  return function update(t,camera,night=0,wind=1){
    M.time.value=t;M.night.value=night;M.wind.value=wind;
    phase+=clamp(t-last,0,.1)*(.22+wind*.083);last=t;
    let limit=2;
    const q=islands.map(o=>({o,d:camera.position.distanceTo(new T.Vector3(o.x,o.y,o.z))}))
      .sort((a,b)=>a.d-b.d);
    for(const {o,d} of q){
      const item=cache.get(o),range=o.id===0?500:o.r+245,near=d<range;
      if(!item.near&&near&&limit>0){
        // Build detailed geometry in stages on approach. A direct spawn on an
        // island still gets a complete walkable surface on the first frame.
        item.pending??=build(o,true);
        let result=item.pending.next();
        while(!result.done&&(!item.far||d<o.r+65))result=item.pending.next();
        if(result.done){item.near=result.value;item.pending=null;}
        limit=0;
      }
      if(d>range+146){release(o);item.pending=null;}
      if(!item.far&&(!item.near||d>range+22)&&limit>0&&d<2400){item.far=build(o,false).next().value;limit--;}
      const detailed=!!item.near&&(d<range+56||!item.far);
      if(item.far)item.far.visible=!detailed&&d<2400;
      if(item.near)item.near.visible=detailed;
      const model=detailed?item.near:item.far;
      if(!model||!model.visible)continue;
      for(const blade of model.userData.bells)blade.rotation.z=phase+o.id;
      const pollen=model.userData.pollen;
      if(pollen){
        model.userData.lamps.material.opacity=night*.86+.06;
        pollen.position.set(sin(t*.26)*3.7,1.8*sin(t*.43),cos(t*.34)*3);
        pollen.material.opacity=.45+.38*night+.15*sin(t*.37);
      }
    }
  };
}

import * as T from './three.js';
export {Model,bank,hotel,lamp,blooms,palm,umbrella,linerModel,cruiser,waterfront,cruise};

// One mesh per moving part. The sea uses distance to real quay outlines,
// avoiding a baked illustration that would break when the camera tilts.
const {sin,cos,sqrt,min,max,hypot,PI}=Math,tau=PI*2;
const ivory=0xfaecd1,white=0xfff9ea,brass=0xffbe50,brick=0xd14b26,red=0xe33c32,
  ink=0x213951,wood=0xb16035,glass=0x105875,quay=0xf4ce99,sea=0x0f9f9d,
  green=0x05763c,slate=0x5f6976,leaf=0x8fbb38,peach=0xff9b64;
const pebble=new T.IcosahedronGeometry(1,0).attributes.position.array;
const canopy=new T.IcosahedronGeometry(1,1).attributes.position.array;
const hues=new Map();
function tint(f){
 if(!hues.has(f))hues.set(f,new T.Color(f));
 return hues.get(f);
}
class Model {
 constructor(){
  this.points=[];this.colors=[];this.indices=[];this.lights=[];this.atlas=[];this.layer=0;this.normals=[];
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
  this.lights.push(lit||0);this.atlas.push(x,z,this.layer);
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
 // Continuous rounded ledges, expressed as nested horizontal profiles.
 rounded(x,y,z,w,h,d,r,f,lit){
  const e=min(r*.37,h*.31,.037);
  const corners=[];
  for(let i=0;i<4;i++)for(let j=0;j<=3;j++){
   let a=tau*(i+j/3)*.25;
   corners.push([x+(i===0||i===3?1:-1)*(w*.5-r),z+(i<2?1:-1)*(d*.5-r),cos(a),sin(a)]);
  }
  const layer=(v,k)=>corners.map(([X,Z,dx,dz])=>[X+(r-k)*dx,y+v,Z+(r-k)*dz]);
  let bottom=layer(-h*.5,0),edge=layer(h*.5-e,0),top=layer(h*.5,e);
  for(let i=0;i<16;i++){
    let j=(i+1)%16;
    this.face(f,bottom[j],bottom[i],edge[i],edge[j],lit);
    this.face(f,edge[j],edge[i],top[i],top[j],lit);
    this.face(f,[x,y+h*.5,z],top[j],top[i],null,lit);
  }
 }
 // Smooth analytic normals keep tiny leaves and pebbles legible at board scale.
 oval(x,y,z,a,b,c,f,lit,jitter=0,fine=false){
  const p=fine?canopy:pebble,dx=this.tx[3]/this.tx[5],dz=this.tx[4]/this.tx[5];
  const first=this.lights.length;
  for(let i=0;i<p.length;){
   const u=p[i++],v=p[i++],w=p[i++],n=sin(u*13.21-v*11.13+w*7.31+x*7.51+z*4.63);
   let radius=1+n*jitter;
   this.pt(x+a*u*radius,y+b*v*radius,z+c*w*radius,f,lit,.84+.26*v+.37*jitter*n);
   const k=1/hypot(u/a,v/b,w/c);
   this.normals.push(this.lights.length-1,(dx*u/a+dz*w/c)*k,v/b*k,(dx*w/c-dz*u/a)*k);
  }
  for(let j=first;j<this.lights.length;j+=3)this.indices.push(j,j+1,j+2);
 }
 rock(x,y,z,a,b,c,f,lit){
  if(a>.13)return this.oval(x,y,z,a,b,c,f,lit,.088,a>.36||b>.45);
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
  g.setAttribute('detail',new T.Float32BufferAttribute(this.atlas,3));
  g.setIndex(this.indices);g.computeVertexNormals();
  const n=this.normals;
  for(let i=0;i<n.length;i+=4)g.attributes.normal.setXYZ(n[i],n[i+1],n[i+2],n[i+3]);
  const mesh=new T.Mesh(g,mat);mesh.castShadow=mesh.receiveShadow=true;
  return mesh;
 }
}

function bank(b,outline,h,color){
 const pts=outline.map(([x,z])=>new T.Vector2(x,z));
 b.layer=h===.32?3:2;
 for(const [a,c,d] of T.ShapeUtils.triangulateShape(pts,[])){
  const pos=i=>[pts[i].x,h,pts[i].y];
  b.face(color,pos(a),pos(d),pos(c));
 }
 b.layer=0;
 for(let i=0;i<outline.length;i++){
  const [x,z]=outline[i],[X,Z]=outline[(i+1)%outline.length];
  b.layer=4;
  b.face(0xb58563,[x,h,z],[X,h,Z],[X,-.03,Z],[x,-.03,z]);
  b.layer=0;
  b.rod([x,h,z],[X,h,Z],.116,ivory);
  if(h>.36)b.rod([x,.118,z],[X,.118,Z],.128,0x966452);
 }
}

// The height and albedo lookup is baked once from the actual building batch.
// It drives diffuse contact shadows, shoreline reflections and ambient bounce.
export function bakeCity(model,span=20.8,W=384){
 const S=W/span,p=model.points,f=model.colors,tri=model.indices;
 const bytes=new Uint8Array(W*W*4),raster=new Float32Array(p.length);
 for(let i=0;i<p.length;i+=3){
  raster[i]=p[i]*S+W*.5-.5;raster[i+1]=p[i+1]*41;raster[i+2]=p[i+2]*S+W*.5-.5;
 }
 for(let i=0;i<tri.length;i+=3){
  const a=tri[i]*3,b=tri[i+1]*3,c=tri[i+2]*3;
  const x=raster[a],z=raster[a+2],X=raster[b],Z=raster[b+2],u=raster[c],v=raster[c+2];
  const I=X-x,J=Z-z,M=u-x,N=v-z,D=I*N-J*M;
  if(Math.abs(D)<.003)continue;
  const y=raster[a+1],s=raster[b+1]-y,t=raster[c+1]-y;
  const xa=max(0,Math.ceil(min(x,X,u))),xb=min(W-1,max(x,X,u));
  const za=max(0,Math.ceil(min(z,Z,v))),zb=min(W-1,max(z,Z,v));
  for(let m=za;m<=zb;m++)for(let l=xa;l<=xb;l++){
   const q=((l-x)*N-(m-z)*M)/D,k=((m-z)*I-(l-x)*J)/D;
   if(q<0||k<0||q+k>1)continue;
   const ix=(m*W+l)*4,h=y+q*s+k*t;
   if(bytes[ix+3]>h)continue;
   for(let j=0;j<3;j++)bytes[ix+j]=min(f[a+j]*255,255);
   bytes[ix+3]=min(255,h);
  }
 }
 const tex=new T.DataTexture(bytes,W,W,T.RGBAFormat);
 tex.magFilter=tex.minFilter=T.LinearFilter;tex.needsUpdate=true;return tex;
}
export function grain(){
 const W=128,data=new Uint8Array(W*W*4);let state=381;
 for(let i=0;i<data.length;i++)data[i]=(state=state*16807%2147483647)%256;
 const texture=new T.DataTexture(data,W,W,T.RGBAFormat);
 texture.generateMipmaps=true;
 texture.wrapS=texture.wrapT=T.RepeatWrapping;
 texture.magFilter=T.LinearFilter;texture.minFilter=T.LinearMipmapLinearFilter;
 texture.needsUpdate=true;
 return texture;
}
function waterfront(scene,coasts,time,dusk,pattern,heights,liner,region){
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
  uniforms:{time,dusk,pattern,heights,liner,port:{value:region==='kr'?2:region==='us'?1:0}},
  vertexShader:`varying vec2 p; varying float d;attribute float coast;
   void main(){p=position.xz; d=coast;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`uniform float time,dusk,port;varying vec2 p;varying float d;
   uniform sampler2D heights,pattern;
   uniform vec4 liner;
   float hash(vec2 v){return fract(sin(dot(v,vec2(125.63,79.25)))*7534.44);}
   void main(){
    float t=time*.77;
    vec3 n=texture2D(pattern,p*.016+vec2(-t*.005,t*.002)).rgb-.5;
    vec3 j=texture2D(pattern,p*vec2(.041,.108)+vec2(.009*t,.005*t)+.008*n.rg).rgb-.5;
    vec2 bend=n.rg*.114+j.rg*.085;
    float swell=.53*sin(p.x*1.45+t)*sin(p.y*1.84+t)+.17*sin(p.x*2.3+p.y*3.-t)+n.b*.82+j.g*.23;
    float shore=d+.142*swell;
    float deep=smoothstep(.19,4.8,shore);
    vec3 water=mix(vec3(.009,.612,.591),vec3(.001,.212,.471),deep);
    float spark=pow(max(0.,1.-abs(j.x*.76+n.r*.36+j.z)*2.9),6.);
    float caustic=spark*(.055+.19*max(.0,n.g+n.r))*(1.-deep);
    water+=caustic*vec3(.29,.8,1.);
    water+=swell*vec3(.004,.073,.057)+vec3(.03,.16,.12)*exp(-.9*shore);
    water=mix(water,water*vec3(.07,.11,.29),dusk);
    float angle=sin(t*2.6+p.x*.86+n.x);
    float foam=1.-smoothstep(.02,.116,abs(shore-.231-.104*angle+j.b*.078));
    float ring=1.-smoothstep(.0,.077,abs(shore-.492-.155*angle+j.r*.124));
    float swash=.46+.25*sin(p.x*4.+p.y*3.+swell*2.+t)+j.r*.48;
    water+=vec3(.82,.95,.93)*(.92*foam+ring*.43)*(.98-.74*dusk)*swash;

    vec3 sky=mix(vec3(.41,.9,1.),vec3(.13,.26,.62),dusk);
    float ripple=j.y*.32+n.x*.09;
    vec3 refl=sky;
    float bank=0.;
    for(int i=0;i<6;i++){
      float range=.16+.364*float(i);
      vec2 samplePoint=p+bend+vec2(ripple,-range+j.x*.203);
      vec4 building=texture2D(heights,samplePoint/20.8+.5);
      float high=building.w*6.22;
      float cover=step(range*1.44,high)*step(.2,high);
      refl=mix(refl,building.xyz*.6,cover);
      bank=max(bank,cover);
    }
    float facet=clamp(.103+.26*swell+j.b*.36,.065,.48);
    water=mix(water,refl*mix(1.,.14,dusk),facet*mix(.19,.84,bank));
    vec2 a=p*vec2(1.33,5.4)+swell*.25;
    float seed=hash(floor(a));
    float flare=sin(t*2.9+seed*39.);
    vec2 f=fract(a)-.5+(vec2(seed,hash(floor(a).yx))-.5)*.48;
    float glint=1.-smoothstep(.045,.145+seed*.158,length(f*vec2(1.,1.7)));
    water+=glint*smoothstep(.64,1.,flare)*vec3(.92,.96,.94)*(1.-.68*dusk);
    water+=smoothstep(.49,.69,j.x+.57*n.b)*vec3(.64,.76,.81)*(1.-.85*dusk);
    float flicker=smoothstep(.03,.49,j.g-j.b+.27*n.x);
    water+=dusk*exp(-max(.01,d)*1.426)*(.062+flicker*bank*.65)*vec3(.99,.414,.075);
    vec2 rel=p-liner.xy;
    float across=dot(rel,vec2(-liner.w,liner.z)),along=dot(rel,liner.zw);
    float hull=length(vec2(across,along*.304));
    float bubble=exp(-pow(abs(hull-.514)*8.,2.))*(.43+j.b);
    float wake=abs(abs(across)-.41-.16*(-along));
    bubble+=smoothstep(.34,1.5,-along)*(1.-smoothstep(1.49,3.36,-along))*exp(-wake*wake*25.)*(.43+j.g+n.r*.33);
    water=mix(water,vec3(.74,.987,.96)*(1.-dusk*.73),clamp(bubble*.76,0.,.92));
    vec2 v=p-vec2(8.02,6.27);
    float sweep=dot(normalize(v),vec2(cos(.73*time),sin(.73*time)));
    float beam=smoothstep(.954,.997,sweep+.002*swell);
    if(port>1.5)water=water*vec3(.91,1.07,1.)+vec3(.041,.076,.026)*(1.-dusk);
    else if(port>.5)water=water*vec3(.817,.657,.927)+vec3(.005,.013,.043);
    else water+=dusk*beam*smoothstep(1.3,3.5,length(v))*(1.-smoothstep(3.,8.,length(v)))*vec3(.32,.27,.09);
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
  let p=[0,0,0];
  for(let i=1;i<=6;i++){
   let q=[.085*sin(i*.52),i/6,0];
   b.rod(p,q,.093-i*.0068,i%2?0x9e552a:0xb37a39);p=q;
  }
  for(let i=0;i<11;i++){
   const t=tau*i/11,u=sin(t),v=cos(t),q=i%2?.17:.269,r=i%3?.62:.49;
   let previous;
   for(let j=0;j<=4;j++){
    const k=j/4,f=k*r,l=sin(k*PI)*.11;
    const Y=1+sin(k*2.83)*q-(i%2?.31:.16)*k*k;
    const L=[f*u-l*v,Y-l*.63,f*v+l*u],R=[f*u+l*v,Y-l*.63,f*v-l*u],M=[f*u,Y,f*v];
    let C=i%3?0x319149:0x80b935;
    if(j){
     b.face(C,previous.L,previous.M,M,L);
     b.face(i%3?0x6bb331:0xb8d639,previous.M,previous.R,R,M);
    }
    previous={L,R,M};
   }
  }
  for(let i=0;i<3;i++)b.oval(.08*cos(2.09*i),.957,.08*sin(2.09*i),.061,.083,.061,0xaab332);
 });
}
function umbrella(b,x,y,z,f){
 b.box(x,y+.28,z,.04,.56,.04,ivory);
 for(let j=0;j<10;j++){
  const point=(i,d,h)=>[x+d*cos(tau*i/10),y+h,z+d*sin(tau*i/10)];
  const c=j%2?white:f,L=point(j,.44,.46),M=point(j+.5,.462,.448),R=point(j+1,.44,.46);
  const P=point(j,.258,.6),Q=point(j+1,.258,.6);
  b.face(c,Q,P,[x,y+.67,z]);
  b.face(c,P,Q,R,L);
  b.face(c,L,M,R);b.face(c,L,point(j+.5,.459,.381),R);
 }
 b.oval(x,y+.683,z,.046,.043,.046,brass);
}
function lamp(b,x,y,z){
 b.box(x,y+.33,z,.046,.66,.046,ink);
 b.box(x,y+.71,z,.146,.21,.146,0xffdf8a,2);
 b.box(x,y+.84,z,.163,.033,.163,0x9e5420);
}
// Shaded arcades, balconies, shutters and the characteristic stepped skyline.
function blooms(b,x,y,z,w,f=0xe83c53){
 b.box(x,y,z,w,.083,.163,0xc86b45);
 for(let i=0;i<3;i++){
   const u=x+(i-1)*w*.304;
   b.oval(u,y+.069,z,.233*w,.094,.101,i%2?0x53982c:green,null,.13);
   b.oval(u+.039,y+.124,z+.043,.078,.072,.069,f,null,.15);
 }
}
function awning(b,x,y,z,w,c,segments=9){
 const W=w/segments;
 for(let i=0;i<segments;i++){
   const X=x-w*.5+i*W,k=i%2?white:c;
   b.face(k,[X,y,z],[X+W,y,z],[X+W,y-.098,z+.248],[X,y-.098,z+.248]);
   b.face(k,[X,y-.098,z+.248],[X+W,y-.098,z+.248],[X+W,y-.166,z+.31],[X,y-.166,z+.31]);
   b.face(k,[X,y-.166,z+.31],[X+W,y-.166,z+.31],[X+W,y-.243,z+.31],[X,y-.243,z+.31]);
   b.face(k,[X,y-.243,z+.31],[X+W,y-.243,z+.31],[X+.5*W,y-.289,z+.31]);
 }
}
function hotel(b,x,y,z,w,h,d,a,f,roof,boutique=false){
 const style=Math.abs(Math.round(x*3.89+5.72*z))%6;
 const canopy=[0xd62527,0x0d918f,0xe03b31,0x214982,0xe44b26,0x0f7576][style];
 const deckRoof=!roof,facade=style===1?0xf7886b:f;
 b.place(x,y,z,a,1,()=>{
  b.box(0,h*.5,0,w,h,d,facade);
  b.box(0,.09,0,w+.06,.18,d+.06,ivory);
  b.box(0,h,0,w+.17,.096,d+.17,white);
  b.box(0,h-.099,0,w+.065,.086,d+.065,ivory);
  const u=w*.5+.086,v=d*.5+.086,h0=h+.06,k=h0+.31+.058*style,t=u*.55;
  if(!deckRoof){
   b.layer=1;
   b.face(roof,[-u,h0,v],[u,h0,v],[t,k,0],[-t,k,0]);
   b.face(roof,[u,h0,-v],[-u,h0,-v],[-t,k,0],[t,k,0]);
   b.face(roof,[u,h0,v],[u,h0,-v],[t,k,0]);
   b.face(roof,[-u,h0,-v],[-u,h0,v],[-t,k,0]);
   b.layer=0;
   const lip=style%2?0xe45e35:0xf88b4f;
   b.box(0,k,0,t*2+.09,.067,.083,lip);
   for(let q of [-1,1])for(let s of [-1,1])b.rod([s*t,k,0],[s*u,h0,q*v],.053,lip);
   b.box(t*.85,k-.09,-.244,.197,.485,.191,ivory);
   b.box(t*.85,k+.155,-.244,.23,.056,.237,brick);
   if(w>1.47&&style!==1){
     b.box(-.27,h0+.104,v*.56,.34,.39,.281,ivory);
     b.box(-.27,h0+.184,v*.56+.138,.22,.21,.05,glass,.648);
     b.box(-.27,h0+.315,v*.55,.426,.071,.338,sea);
     b.rod([-.43,h0+.357,v*.55],[-.27,h0+.464,v*.55],.068,sea);
     b.rod([-.11,h0+.357,v*.55],[-.27,h0+.464,v*.55],.068,sea);
   }
  }else{
   b.box(0,h+.073,0,w-.12,.09,d-.12,0xaf8057);
   for(let s of [-1,1]){
    b.box(0,h+.149,s*(d*.5-.032),w+.102,.168,.077,white);
    b.box(s*(w*.5-.051),h+.149,0,.08,.166,d,white);
   }
   if(w>1.65){
    b.rounded(-.158,h+.123,.01,w*.548,.067,d*.498,.193,0x47c3d3,.15);
    b.layer=6;
    b.rounded(-.158,h+.162,.01,w*.53,.024,d*.466,.173,0x0cc7d8,0);
    b.layer=0;
    b.place(w*.272,h+.115,-.165,.102,.655,()=>umbrella(b,0,0,0,canopy));
   }else{
    b.box(-w*.139,h+.25,-.155,w*.481,.26,d*.486,ivory);
    b.box(-w*.139,h+.399,-.155,w*.546,.059,d*.555,sea);
    b.box(-w*.139,h+.244,d*.249-.142,w*.414,.116,.047,glass,.68);
   }
   blooms(b,-.172,h+.226,d*.5-.043,w*.557);
   b.oval(w*.331,h+.315,d*.34,.176,.213,.161,green,null,.098);
  }
  const rows=max(1,Math.floor(h/.56));
  for(let side=0;side<4;side++){
   const width=side%2?d:w,depth=(side%2?w:d)*.5,n=max(2,Math.floor(width/.442));
   b.place(0,0,0,side*PI*.5,1,()=>{
    for(let j=0;j<rows;j++){
     let Y=h*(j+.45)/rows;
     for(let i=0;i<n;i++){
      let X=width*((i+.5)/n-.5),door=!j&&i===Math.floor(n*.5);
      b.layer=5;
      let lit=((j*3+i+side+style)%4===0)?.042:(i%2?.572:.812);
      b.box(X,Y,depth,.236,door?.49:.294,.063,glass,lit);
      b.layer=0;
      if(!side){
       b.box(X,Y+.158,depth+.035,.29,.049,.112,ivory);
       if(!door&&style%3===1)for(let k of [-1,1])b.box(X+k*.161,Y,depth+.034,.058,.321,.04,0x0d787d);
       if(!door&&style%3===2)b.box(X,Y,depth+.044,.037,.274,.027,ivory);
      }
     }
     if(j%2&&width>1.4){
      b.box(0,Y-.19,depth,.98*width,.067,.32,white);
      if(side===0){
       b.box(0,Y-.057,depth+.143,.95*width,.026,.029,ink);
       for(let t=0;t<7;t++)b.box((t-3)*width*.152,Y-.104,depth+.14,.026,.146,.031,ink);
      }
     }
     if(!side&&j===1&&boutique&&w>1.35)blooms(b,w*.195,Y-.143,depth+.115,w*.361);
    }
   });
  }
  for(let s of [-1,1])b.box(s*(w*.5-.036),h*.5,d*.5+.034,.114,h,.089,ivory);
  if(boutique)awning(b,0,.732,d*.5+.043,w*.882,canopy);
 });
}

// The seafront hotel follows the curves of a transatlantic liner.
function riviera(b){
 b.place(7.84,.58,-3.69,-.167,1,()=>{
  b.rounded(0,.422,0,2.843,.845,1.98,.371,0xfaac76);
  b.rounded(0,.515,0,2.92,.357,2.047,.457,glass,.74);
  b.rounded(0,.75,0,3.042,.127,2.153,.462,ivory);
  for(let i=-3;i<=3;i++){
   b.box(i*.363,.435,1.025,.117,.863,.129,ivory);
   b.box(i*.363,.636,1.085,.081,.464,.06,brass);
  }
  awning(b,0,.726,1.079,1.574,0x0c7f89);
  for(let j=0;j<3;j++){
   const W=2.784-j*.193,Z=-j*.075,Y=.826+j*.59;
   b.rounded(0,Y+.215,Z,W,.43,1.808,.522,0xf4cea3);
   b.layer=5;
   b.rounded(0,Y+.241,Z,W+.047,.256,1.861,.506,0x12526c,.716);
   b.layer=0;
   b.rounded(0,Y+.398,Z,W+.064,.062,1.911,.554,brass);
   b.rounded(0,Y+.491,Z,W+.357,.16,2.057,.589,ivory);
   b.rounded(0,Y+.577,Z,W+.302,.046,2.012,.581,0x0b8885,.11);
   for(let s of [-1,1]){
    b.box(.492*s,Y+.229,Z+.945,.096,.429,.092,ivory);
    blooms(b,.754*s,Y+.058,Z+.993,.37,j%2?0xdb3e63:0xf88536);
   }
  }
  b.rounded(0,2.669,-.212,1.996,.163,1.455,.422,0xffdfaf);
  b.rounded(0,2.793,-.212,1.553,.161,1.323,.409,ivory);
  b.lathe(0,2.874,-.273,[[0,.59],[.411,.59,0x0a7b7d,.278],[.512,.663,brass],[.604,.552,ivory],[.754,.441,0x0da7ad],[.945,.198,0x0c8b8c],[1,0,brass]],20);
  for(let i=0;i<12;i++)b.place(0,2.894,-.273,tau*i/12,1,()=>{
   b.box(0,.196,.594,.087,.408,.06,ivory);
   b.rod([0,.583,.544],[0,.951,.193],.046,brass);
  });
  b.lathe(0,3.821,-.273,[[0,.124],[.125,.123,brass],[.452,.053,brass],[.563,0,brass]],10);
  b.oval(0,4.32,-.273,.079,.088,.079,brass,1);
  // Gold sunburst between the curved outer balconies.
  b.box(0,1.813,1.023,.608,2.128,.206,ivory);
  b.box(0,1.828,1.141,.416,1.925,.053,0x0d666a);
  for(let s of [-1,1])b.box(s*.29,1.825,1.121,.056,2.081,.056,brass);
  for(let j=-1;j<=1;j++)b.box(j*.114,1.991,1.188,.043,1.297-.39*Math.abs(j),.038,brass,.469);
  for(let j=0;j<12;j++){
   const t=tau*j/12;
   b.rod([.117*cos(t),1.263+.117*sin(t),1.203],[.233*cos(t),1.263+.233*sin(t),1.203],.043,brass,.388);
  }
  b.oval(0,1.263,1.206,.159,.17,.069,brass,.873);
 });
}
function terraces(b){
 b.place(-7.637,.5,-6.657,.078,1,()=>{
   b.rounded(0,1.051,0,3.804,2.102,1.79,.16,0xf5cc93);
   for(let i=0;i<3;i++){
    const y=.409+i*.617;
    b.box(0,y-.153,.94,3.841,.104,.316,ivory);
    b.box(0,y+.12,.906,3.654,.421,.108,0x115e75,.387);
    for(let j=-4;j<=4;j++)b.box(j*.413,y+.072,.962,.084,.567,.092,white);
    b.box(0,y+.354,.981,3.821,.084,.212,ivory);
   }
   b.rounded(0,2.136,0,3.991,.197,1.987,.234,ivory);
   b.rounded(0,2.225,0,3.884,.126,1.872,.2,0xbc8753);
   b.rounded(-.39,2.337,.078,2.249,.089,1.173,.458,ivory);
   b.layer=6;
   b.rounded(-.39,2.389,.078,2.132,.048,1.06,.443,0x0aaaae,0);
   b.layer=0;
   for(let i=-3;i<=3;i++){
    b.box(-.93+i*.068,2.415,.088,.129,.053,.707-.126*Math.abs(i),0x80e3ca);
   }
   for(let j=0;j<4;j++){
    const a=tau*j/4;
    b.place(1.225+.302*cos(a),2.248,.521*sin(a),0,.61,()=>umbrella(b,0,0,0,j%2?red:brass));
   }
   for(let i=-2;i<=2;i++)blooms(b,i*.714,2.298,.891,.631,i%2?0xeee13c:0xdd384d);
   b.place(-1.541,2.292,-.45,.178,.749,()=>palm(b,0,0,0,1,.24));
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
  b.rounded(0,2.59,0,2.28,.21,2.28,.19,ivory);
  b.rounded(0,2.74,0,2.19,.12,2.19,.174,brass);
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
  for(const i of [-1,1])for(const j of [-1,1])b.lathe(.923*i,2.741,.923*j,[[0,.146],[.247,.146,ivory],[.301,.155,brass],[.53,0,sea]],10);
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
  if(z>-6){
   for(let j=0;j<10;j++){
    const p=k=>[(k-5)*.284,1.635-.088*sin(k*PI/10),-.62];
    const a=p(j),c=p(j+1),u=p(j+.5);u[1]-=.242;
    b.rod(a,c,.021,ink);
    b.face([red,brass,white,sea][j%4],a,c,u,null,.462);
   }
  }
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
  b.rounded(0,.082,0,3.71,.165,1.58,.28,0x117f99);
  b.rounded(0,.2,0,3.6,.12,1.51,.284,white);
  b.rounded(0,.236,0,3.457,.087,1.414,.225,0x942948);
  for(let i of [-1,1])b.rounded(i*1.23,.301,.551,.711,.124,.546,.148,brass);
  b.rounded(0,.344,.768,1.228,.212,.357,.075,ivory);
  b.rounded(0,.359,.904,1.27,.058,.173,.057,brass);
  for(let j of [-1,1])b.rod([j*.17,1.956,.481],[j*1.05,.25,.693],.065,brass);
  for(let s of [-1,1])for(let k of [-1,1]){
   b.rod([s*1.05,.15,k*.59],[0,2.635,k*.36],.19,0xc63729);
   b.box(s*1.05,.33,k*.59,.35,.46,.36,brick);
  }
 });
 const v=(r,i,k)=>[r*cos(tau*i/36),r*sin(tau*i/36),k];
 for(let i=0;i<36;i++)for(let s of [-1,1]){
   let z=s*.175;
   m.rod(v(2.06,i,z),v(2.06,i+1,z),.099,0xe23d32,.34);
   m.rod(v(1.8,i,z),v(1.8,i+1,z),.093,brass,.42);
   if(s>0){
    m.rod(v(1.934,i,.285),v(1.934,i+1,.285),.059,white,.581);
    m.oval(...v(1.934,i,.342),.065,.065,.065,brass,1.21);
    m.rod(v(.592,i,.25),v(.592,i+1,.25),.066,ivory,.511);
   }
   m.rod(v(i%2?2.06:1.8,i,z),v(i%2?1.8:2.06,i+1,z),.047,white,.32);
   if(i%3===0){
    m.rod([0,0,z],v(2.06,i,z),.071,white,.19);
    m.rod(v(.69,i,z),v(.69,i+3,z),.053,brass,.76);
   }
 }
 m.rod([0,0,-.48],[0,0,.48],.39,ink);
 for(let s of [-1,1]){
   m.oval(0,0,.49*s,.47,.47,.18,brass,.72,0,true);
   m.oval(0,0,.614*s,.395,.395,.12,0xb91f3a,0,0,true);
 }
 for(let i=0;i<8;i++){
  const a=tau*i/8;
  m.face(brass,[.13*cos(a-.42),.13*sin(a-.42),.784],[.134*cos(a+.42),.134*sin(a+.42),.784],[.333*cos(a),.333*sin(a),.784],null,.636);
  m.rod(v(.508,i*4.5,.244),v(1.343,i*4.5,.202),.051,red,.166);
 }
 m.oval(0,0,.795,.149,.149,.065,brass,.856);
 rotor.add(m.bake(mat));
 for(let i=0;i<12;i++){
  const car=new Model(),c=[red,0x00b9c8,brass,0xc6388b][i%4];
  car.rounded(0,-.122,0,.525,.224,.516,.131,c);
  car.rounded(0,.096,0,.421,.232,.455,.103,glass,.556);
  car.rounded(0,.239,0,.534,.076,.553,.112,c);
  car.rounded(0,.009,0,.545,.055,.542,.121,white,.21);
  car.oval(0,.284,0,.158,.032,.151,brass,.3);
  for(let s of [-1,1])car.box(.118*s,.117,.224,.03,.221,.04,ivory);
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
function linerModel(mat){
 const b=new Model();
 const hull=[[0,-1.771],[-.286,-1.486],[-.417,-1.103],[-.47,-.648],[-.47,1.11],[-.441,1.319],[-.321,1.506],[0,1.54],[.321,1.506],[.441,1.319],[.47,1.11],[.47,-.648],[.417,-1.103],[.286,-1.486]];
 let base;
 // Streamlined bow, brass waterline, stepped quarterdeck.
 for(let [height,size,c] of [[.01,.817,0],[.094,.926,red],[.159,.968,brass],[.333,1,0x102f45],[.363,1.003,brass],[.402,1,white]]){
  const rim=hull.map(([x,z])=>[x*size,height,z*size]);
  if(base)for(let i=0;i<rim.length;i++){
    const j=(i+1)%rim.length;
    b.face(c,base[i],base[j],rim[j],rim[i]);
    if(height>.4){
     b.face(0xc7894f,rim[i],rim[j],[0,height,0]);
     const r=[rim[i][0],height+.096,rim[i][2]],q=[rim[j][0],height+.096,rim[j][2]];
     b.rod(rim[i],r,.024,brass);b.rod(r,q,.027,white);
    }
  }
  base=rim;
 }
 for(let s of [-1,1]){
  for(let i=0;i<9;i++)b.oval(.468*s,.243,-.614+i*.196,.019,.043,.043,0xffdea6,.71);
  b.box(.38*s,.447,.121,.156,.162,1.86,white);
  for(let j of [-1,1])b.rounded(.369*s,.563,.338+j*.367,.156,.085,.481,.077,0xf99124);
 }
 for(let [w,h,d,y,z,c,k] of [
  [.727,.133,2.339,.466,.02,ivory],
  [.691,.097,2.29,.581,.044,glass,.38],
  [.758,.071,2.372,.657,.024,white],
  [.644,.088,1.994,.721,-.084,white],
  [.635,.098,1.948,.81,-.083,0x12344b,.173],
  [.697,.056,2.056,.885,-.088,white],
  [.55,.115,1.648,.931,-.172,0xc68b55],
  [.541,.141,.577,1.014,-.729,glass,.316],
  [.639,.069,.657,1.11,-.727,white],
 ])b.rounded(0,y,z,w,h,d,.212,c,k);
 for(let z of [-.146,.321]){
   b.place(0,.987,z,.13,1,()=>{
    b.lathe(0,0,0,[[0,.134],[.053,.143,0x133448],[.227,.139,0xeb4031],[.282,.139,white],[.387,.127,ink],[.387,0,0x0c1d29]],14);
   });
 }
 b.rod([0,.427,-1.339],[0,1.426,-1.339],.034,ink);
 b.oval(0,1.418,-1.339,.061,.066,.061,brass,1);
 b.rounded(0,1.151,-.728,.436,.07,.394,.089,brass);
 for(let s of [-1,1])for(let j=0;j<8;j++){
   b.box(.364*s,.599,.128+j*.237-.88,.047,.073,.122,0xd0c176,.819);
 }
 b.rod([0,.498,1.177],[0,1.064,1.189],.034,ink);
 b.face(red,[0,1.051,1.179],[.067,1.048,1.53],[0,.881,1.179]);
 for(let i=0;i<15;i++){
   const z=-1.344+i*.162;
   const y=1.32-.258*i/15+.31*sin(PI*i/15);
   const end=y+.31*(sin(PI*(i+1)/15)-sin(PI*i/15))-.017;
   b.rod([0,y,z],[0,end,z+.162],.016,ink);
   b.face([red,ivory,sea,brass][i%4],[0,y,z],[0,end,z+.162],[.057,y-.146,z+.079],null,.27);
 }
 b.rounded(0,.45,1.326,.459,.084,.236,.083,0x5ccdc7);
 b.rounded(0,.434,-1.488,.196,.046,.195,.064,brass);
 return b.bake(mat);
}
function cruise(group,mat,liner){
 const ship=linerModel(mat);group.add(ship);
 const curve=new T.CatmullRomCurve3([[-5.141,7.471],[-3.253,5.97],[.5,4.976],[3.853,4.262],[4.59,6.046],[2.244,7.991],[-1.93,8.11]].map(([x,z])=>new T.Vector3(x,0,z)),true);
 const bubble=new Model();
 for(let j=0;j<35;j++){
  const r=.023+sin(j*6.8)**2*.053;
  const z=Math.abs(1-j*.089)-1.623;
  const x=max(.066,.44+min(0,z+.88)*.485)+.05*sin(j);
  bubble.oval((j%2?1:-1)*x,.019,z,r,.021,r*1.65,0xb6f6ff);
 }
 const foam=bubble.bake(mat);foam.castShadow=false;ship.add(foam);
 return t=>{
   const s=(.031*t+.752)%1;
   ship.position.copy(curve.getPointAt(s));
   ship.position.y=.027+.009*cos(t*2);
   const dir=curve.getTangentAt(s);
   ship.rotation.order='YXZ';ship.rotation.y=Math.atan2(-dir.x,-dir.z);
   ship.rotation.z=sin(t*1.76)*.023;
   liner.value.set(ship.position.x,ship.position.z,dir.x,dir.z);
   foam.scale.x=1+.068*sin(t*4.318);
 };
}
function cruiser(group,mat,size,accent,yacht,path,speed,offset){
 const boat=vessel(mat,accent,yacht);group.add(boat);boat.scale.setScalar(size);
 const curve=new T.CatmullRomCurve3(path.map(([x,z])=>new T.Vector3(x,0,z)),true);
 const foam=new Model();
 for(let j=0;j<22;j++){
  const r=.016+sin(j*6.8)**2*.055,x=(j%2?1:-1)*(.34+j*.012+.029*cos(j*7.62));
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
   wake.scale.z=.74+sin(t*8)*.058;
 };
}

function boulevard(b,rand){
 const pick=options=>options[Math.floor(rand()*options.length)];
 const stucco=[0xf9cc85,0xffe6b4,0xffa479,0xffcf78,0xf17f69,0xffd69d,0x7fc9ca];
 const roof=[0xef7341,0xdf482f,0xe77147,0xba3825];
 // Cypress and umbrella pines behind the waterfront.
 function grove(x,z,y,h){
  if(rand()<.4){
   b.oval(x,y+h*.65,z,h*.201,h*.651,h*.197,0x287638,null,.124,true);
   b.oval(x,y+h*.982,z,h*.154,h*.431,h*.143,0x56ac32,null,.096,true);
  }else{
   b.box(x,y+h*.31,z,.09,h*.59,.09,wood);
   b.oval(x,y+h*.626,z,h*.427,h*.413,h*.396,pick([0x769e23,0x108344,0x739d26]),null,.16,true);
   for(let j=0;j<5;j++){
    let a=tau*j/5+x;
    b.oval(x+h*.218*cos(a),y+h*(.722+.096*sin(2*a)),z+h*.241*sin(a),
      h*.227,h*.267,h*.229,[0x65ae34,0x6fc337,0x89bb34,0x53a42b,0xa5c638][j],null,.169);
   }
   b.oval(x,y+h*.92,z,h*.251,h*.294,h*.273,0x87bb3a,null,.154,true);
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
  [5.58,-6.32,1.53,1.93,1.5,-.175],[7.845,-6.42,2.28,1.431,1.42,-.1],
  [7.45,-3.51,1.7,2.82,1.49,-.14],[8.93,-3.65,1.04,1.9,1.48,-.08],
  [8.837,-1.61,1.34,1.141,1.15,-.31],
  [-1.73,-4.46,1.39,1.48,1.61,.011],[2.652,-4.27,1.456,1.74,1.65,-.12],[4.777,-4.014,2.179,2.14,1.57,-.225]
 ];
 for(const [x,z,w,h,d,a] of lots){
   const y=x<-4?.5:.58;
   const wall=pick(stucco),tiles=rand()<.22?null:pick(roof);
  if((x<-4&&z>-7&&z<-5.6)||(x>7&&z>-4&&z<-3))continue;
  hotel(b,x,y,z,w,h,d,a,wall,tiles,z>-5);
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
  const x=.43+cos(a)*1.81,z=-4.05+sin(a)*1.46;
  b.oval(x,.69,z,.36,.27,.299,0x379039,null,.18,true);
  for(let j=0;j<4;j++)b.oval(x+.167*sin(j*1.6),.876,z+.159*cos(j*1.6),.099,.073,.095,i%2?0xd33651:peach,null,.152);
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
   b.oval(8.02+r*cos(a),.217,6.32+r*sin(a),.19+rand()*.29,.164+rand()*.21,.319,[0x9b7962,0xcd9267,0x9a7151,0xe3b174][i%4],null,.174,i%2===0);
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
 glow(7.886,4.914,-3.96,.82,0xffb232);
 glow(7.639,2.049,-2.45,.98,0xffad31);
 glow(-7.99,2.902,-6.427,1.18,0x04dbd9);
 glow(4.67,3.115,-3.884,.739,0x0cddd4);
 glow(2.466,1.361,-3.16,.67,0xffbc31);
 glow(-1.69,1.257,-3.318,.639,0xffc133);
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
export function cityFinish(time,dusk,festival,pattern,heights,span=20.8){
 const mat=new T.MeshPhongMaterial({vertexColors:true,side:T.DoubleSide,shininess:36,specular:0x383535});
 mat.onBeforeCompile=shader=>{
   Object.assign(shader.uniforms,{cityNight:dusk,cityTime:time,bayMask:heights,bayGrain:pattern,bayFest:festival});
   shader.vertexShader=`attribute float lamp;attribute vec3 detail;varying float vLamp;
    varying vec3 vBay,vBayN,vDetail;
    `+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      vLamp=lamp;vDetail=detail;vBay=(modelMatrix*vec4(position,1.)).xyz;
      vBayN=mat3(modelMatrix)*normal;`);
   shader.fragmentShader=`
    uniform float cityNight,cityTime,bayFest;varying float vLamp;
    uniform sampler2D bayMask,bayGrain;
    varying vec3 vBay,vBayN,vDetail;
    float heightOcclusion(vec2 a,vec2 dir,float r,float y){
      float h=texture2D(bayMask,(a+r*dir)/${span.toFixed(1)}+.5).w*6.22;
      return smoothstep(.034+r*.15,.081+.81*r,h-y);
    }
    float shadeBay(){
      vec2 uv=vBay.xz+normalize(vBayN).xz*.111;
      float near=0.,far=0.,base=vBay.y+.019;
      for(int i=0;i<6;i++){
        float t=1.047198*float(i);
        vec2 d=vec2(cos(t),sin(t));
        near+=heightOcclusion(uv,d,.159,base);
        far+=heightOcclusion(uv,d,.515,base);
      }
      return clamp(.082*near+.047*far,0.,.61);
    }
    `+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
     vec2 local=vDetail.xy;
     vec3 grain=texture2D(bayGrain,(vBay.xz+vBay.y*.68)*.212).rgb-.5;
     vec3 dirt=texture2D(bayGrain,(vBay.xz+vBay.y*.25)*.020).rgb-.5;
     diffuseColor.rgb*=1.+grain.x*.118+dirt.y*.118;
     if(vDetail.z>.5&&vDetail.z<1.5){
       vec2 tile=local*vec2(8.6,6.2);
       vec2 cell=fract(tile);
       float roll=cos(tile.x*6.283185);
       float slit=1.-smoothstep(0.,.193,abs(cell.y-.13));
       float grainTile=texture2D(bayGrain,(floor(tile)+.5)/128.).b;
       diffuseColor.rgb*=1.+roll*.109+.23*(grainTile-.5)+.22*(cell.y-.5)-slit*.196;
     }else if(vDetail.z>1.5&&vDetail.z<2.5){
       vec2 blocks=local*vec2(2.94,4.68);
       blocks.x+=floor(blocks.y)*.5;
       float crack=max(abs(fract(blocks.x)-.5),abs(fract(blocks.y)-.5));
       diffuseColor.rgb*=1.-smoothstep(.37,.493,crack)*.116+dirt.z*.11;
     }else if(vDetail.z>2.5&&vDetail.z<3.5){
       float wash=sin(vBay.x*2.2+vBay.z*18.+dirt.z*3.);
       diffuseColor.rgb*=1.+.076*wash+.182*grain.g+.129*dirt.z;
     }else if(vDetail.z>3.5&&vDetail.z<4.5){
       vec2 blocks=vec2((local.x+local.y)*2.,vBay.y*6.);
       blocks.x+=floor(blocks.y)*.5;
       float crack=max(abs(fract(blocks.x)-.5),abs(fract(blocks.y)-.5));
       diffuseColor.rgb*=(1.-smoothstep(.36,.496,crack)*.19+grain.g*.14)*(.31+smoothstep(0.,.51,vBay.y)*.68);
     }else if(vDetail.z>4.5){
       diffuseColor.rgb+=vec3(.035,.124,.18)*(.6+.4*sin(vBay.x*6.+vBay.z+vBay.y*1.3));
     }
    `).replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
     float twinkle=bayFest*sin(cityTime*2.+vBay.x*7.+vBay.y*5.)*.138;
     totalEmissiveRadiance+=vec3(1.,.519,.124)*vLamp*cityNight*(.866+twinkle);
     if(vDetail.z>5.5){
       vec2 p=local*vec2(1.37,1.);
       float t=cityTime*.72;
       float caustic=sin(p.y*26.+t)*.07+sin(p.x*22.+p.y*7.+t)*.066;
       totalEmissiveRadiance+=vec3(.006,.384,.412)*(.47+cityNight*.62+caustic);
     }
     if(${span.toFixed(1)}<21.&&vDetail.z>1.5&&vDetail.z<2.5){
       float coast=length(vBay.xz-vec2(.39,-14.82))-12.84;
       float pool=exp(-pow(abs(coast-.067),2.)*6.87);
       totalEmissiveRadiance+=vec3(.337,.098,.008)*cityNight*pool*(.61+.32*cos(vBay.x*4.434));
     }
    `).replace('#include <opaque_fragment>',`
     float shade=shadeBay();
     vec3 light=outgoingLight-totalEmissiveRadiance;
     vec3 sky=mix(vec3(.068,.135,.162),vec3(.021,.049,.17),cityNight);
     float rim=pow(1.-abs(dot(normalize(vViewPosition),normal)),3.);
     light*=1.-shade*vec3(.96,.89,.71);
     light+=sky*rim*.415;
     light+=max(0.,dot(normalize(vBayN),vec3(.69,.18,-.713)))*vec3(.061,.048,.026);
     light*=mix(vec3(1.025,1.,.986),vec3(.61,.71,.9),cityNight);
     light+=diffuseColor.rgb*vec3(.026,.051,.087)*(1.-cityNight*.5);
     light=max(light,vec3(0.));
     // A soft shoulder conserves the hue of sunlit ivory rather than clipping it.
     vec3 high=max(light-.69,vec3(0.));
     outgoingLight=light-high+high/(1.+high*3.9)+totalEmissiveRadiance;
     #include <opaque_fragment>`);
 };
 mat.customProgramCacheKey=()=> 'fortune-bay-enamel'+span;
 return mat;
}
export function createCity(scene){
 const group=new T.Group();
 scene.add(group);
 const time={value:0},dusk={value:0},festival={value:0};
 const pattern={value:grain()},heights={value:null},liner={value:new T.Vector4(0,7,1,0)};
 const mat=cityFinish(time,dusk,festival,pattern,heights);
 let seed=6779;
 const rand=()=> (seed=seed*16807%2147483647)/2147483647;
 const b=new Model();
 const main=[[-2.89,-10.306],[10.306,-10.306],[10.306,.537],[8.8,.826],[7.55,.361],[6.12,-.79],[4.21,-1.433],[2.36,-1.681],[.32,-1.55],[-1.56,-1.66],[-2.81,-2.138],[-3.36,-3.43],[-3.13,-5.73],[-3.3,-8.41]];
 const fairground=[[-10.306,-10.306],[-5.19,-10.306],[-4.691,-8.3],[-4.854,-5.1],[-4.75,-2.63],[-4.544,-.489],[-4.785,1.27],[-6.66,1.485],[-8.71,1.373],[-10.306,1.86]];
 const west=[[-10.306,1.324],[-8.37,.868],[-5.01,.88],[-4.03,1.868],[-3.523,2.83],[-3.38,3.83],[-4.49,3.988],[-5.92,4.74],[-6.97,5.39],[-8.618,5.329],[-9.686,4.936],[-10.306,4.262]];
 const east=[[6.126,-1],[9.661,-1],[10.306,.229],[10.306,3.321],[9.542,3.83],[8.175,3.64],[7.47,2.877],[6.916,1.679],[6.412,.787]];
 const reef=Array.from({length:17},(_,i)=>[8.02+1.55*cos(tau*i/17),6.32+1.55*sin(tau*i/17)]);
 for(let [pts,h,c] of [[main,.58,quay],[fairground,.5,quay],[west,.32,0xffdc90],[east,.32,0xffdd91],[reef,.36,quay]])bank(b,pts,h,c);

 boulevard(b,rand);terraces(b);riviera(b);beach(b,rand);exchange(b);lighthouse(b);promenade(b);
 bridge(b,-4.035,-2.98,3.17);bridge(b,-4.023,-7.491,2.878);
 const update=[
  fair(b,group,mat),docks(b,group,mat),illuminations(group,time,dusk),
  cruise(group,mat,liner),
  cruiser(group,mat,.883,brass,false,[[-3.154,1.016],[-2.639,-.484],[1.144,-.657],[2.903,.661],[1.376,1.983],[-1.842,2.654]],.043,.15)
 ];
 heights.value=bakeCity(b);
 waterfront(group,[main,fairground,west,east,reef],time,dusk,pattern,heights,liner);
 group.add(b.bake(mat));
 function animate(seconds,night=0,extra){
   festival.value=extra?.festival?1:0;
   time.value=seconds;dusk.value=night;
   for(const fn of update)fn(seconds);
 }
 animate(0,0);
 return animate;
}

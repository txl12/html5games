import * as T from './three.js';
export {pagoda,tower,channel};
import {Model,bank,hotel,lamp,blooms,palm,umbrella,linerModel,cruiser,bakeCity,grain,cityFinish} from './city.js';

const {sin,cos,PI,max,abs}=Math;
const pitch=3.46,span=80;
const paper=0xffedd0,stone=0xe7c798,white=0xfffbeb,ink=0x112d45,gold=0xffbf4c,red=0xcc3622,
 teal=0x078b87,leaf=0x82be3b,wood=0x923d26,glass=0x15597c;
const route=[[6,5],[3,5],[3,3],[-3,3],[-3,5],[-8,5],[-8,3],[-9,3],[-9,-3],[-8,-3],[-8,-5],[-6,-5]];
const points=[];
for(let i=1;i<route.length;i++){
 const [x,z]=route[i-1],[X,Z]=route[i];
 for(let j=0;j<abs(X-x)+abs(Z-z);j++)points.push([x+j*Math.sign(X-x),z+j*Math.sign(Z-z)]);
}
const lift=x=>.943+1.81*max(0,1-(x/3.28)**2);
export function riverLayout(){
 return points.concat(points.map(([x,z])=>[-x,-z])).map(([i,j])=>({
  x:i*pitch,z:j*pitch,y:lift(i),w:3.34,d:3.34,shape:'twin'
 }));
}

// The flat playing decks follow the slope of the masonry ramps. Structural
// steel below the fascia and the high cables on the far rail keep prices clear.
function crossing(b,sign){
 const z=3*pitch*sign,paint=sign===1?red:0x057a9d,cap=sign===1?gold:white;
 const arch=u=>lift(u/pitch);
 const Y=1.96;
 const back=z-Y,front=z+Y;
 for(let i=-2;i<=2;i++){
  const x=i*pitch,y=lift(i);
  b.box(x,y-.695,z,pitch+.002,.51,3.765,ink);
  b.box(x,y-.468,z,pitch+.002,.114,3.844,gold);
 }
 for(const x of [-7.846,7.846,-4.99,4.99]){
  const y=arch(x);
  for(const q of [-1,1]){
   const Z=z+q*1.421;
   b.rounded(x,.135,Z,1.19,.32,.978,.252,0x998e7b);
   b.box(x,.409*y,Z,.771,y*.767,.684,0xe1d3ae);
   b.box(x,y*.637,Z,1.19,.29,1.13,0xe4b16f);
   b.box(x,y*.661,Z,1.28,.117,1.255,ink);
  }
 }
 for(let i=-12;i<12;i++){
  const x0=i*.711,x1=x0+.711,y0=arch(x0),y1=arch(x1);
  for(const Z of [front,back]){
   b.rod([x0,y0-.612,Z],[x1,y1-.612,Z],.162,paint);
   b.rod([x0,y0-.126,Z],[x1,y1-.126,Z],.099,cap);
   b.rod([x0,y0-.537,Z],[x1,y1-.132,Z],.061,paint);
   b.rod([x0,y0-.14,Z],[x1,y1-.562,Z],.061,paint);
   b.box(x0,y0-.307,Z,.097,.588,.161,paint);
   b.oval(x0,y0+.028,Z,.084,.096,.084,0xffcd65,1.52);
  }
 }
 if(sign===1){
  // Cable-stayed crossing, enamel-red split pylons with gilded caps.
  for(const side of [-1,1]){
   const x=5.134*side;
   for(const s of [-1,1]){
    b.rod([x+s*.51,.111,back],[x+s*.16,6.361,back],.353,paint);
    b.rod([x+s*.51,.111,back+.182],[x+s*.16,6.361,back+.182],.062,gold);
    for(const j of [1,2,3,4,5]){
     const X=x+s*j*.802;
     b.rod([x+s*.19,6.11-.151*(5-j),back],[X,arch(X)-.145,back],.052,paper,.25);
    }
   }
   for(let y=2.4;y<6.5;y+=1.437)b.box(x,y,back,.975,.18,.443,paint);
   b.box(x,6.478,back,.796,.222,.576,gold,.61);
   b.box(x,6.637,back,.56,.102,.494,paper);
   b.oval(x,6.88,back,.165,.254,.163,gold,1.85);
  }
 }else{
  // Paired ribbon arches with vertical glass-light hangers.
  for(let i=0;i<30;i++){
   const X=u=>-8.633+u*.576;
   const H=u=>1.43+4.05*sin(u*PI/30);
   for(const s of [0,.46]){
    b.rod([X(i),H(i),back-s],[X(i+1),H(i+1),back-s],.216,paint);
    b.rod([X(i),H(i)+.129,back-s],[X(i+1),H(i+1)+.129,back-s],.065,white,.26);
   }
   b.box(X(i),H(i),back-.23,.078,.091,.49,gold);
   b.rod([X(i),H(i),back],[X(i),arch(X(i))-.23,back],.081,white);
   if(!(i%2))b.oval(X(i),H(i)+.14,back,.086,.086,.086,0xe6fdff,1.36);
  }
 }
}
function tree(b,x,y,z,h,pink=false){
 const foliage=pink?[0xff8b9b,0xffb3bb,0xf77497]:[0x428934,leaf,0x2bac5b];
 b.place(x,y,z,2.13*x+z,h,()=>{
  b.rod([0,0,0],[.036,.66,.03],.122,wood);
  for(let j=0;j<5;j++){
   const X=.244*cos(j*2.38),Z=.227*sin(j*2.38),Y=.64+j*.078;
   b.rod([.027,.37,0],[X,Y,Z],.045,wood);
   b.oval(X,Y,Z,.325,.345,.295,foliage[j%3],0,.123,j===1);
  }
  b.oval(.03,1.055,0,.321,.28,.34,foliage[1],0,.087);
 });
}
function pagoda(b,x,y,z,layers,a=0){
 b.place(x,y,z,a,1,()=>{
  for(let i=0;i<layers;i++){
   const r=1.05-.056*i,Y=i*1.027;
   b.box(0,Y+.366,0,r*1.82,.804,r*1.82,paper);
   b.box(0,Y+.067,0,r*2.34,.124,r*2.34,i?red:stone);
   for(let k=0;k<4;k++)b.place(0,Y,0,k*PI*.5,1,()=>{
    b.box(0,.39,.929*r,1.62*r,.52,.077,wood,.121);
    for(let p=-2;p<=2;p++){
     b.box(p*.312*r,.433,.993*r,.212*r,.353,.065,0x982d19,.37);
     b.box(p*.312*r,.458,1.021*r,.147*r,.212,.045,0xef8b22,.823);
    }
    for(let s of [-1,1]){
     b.box(s*.885*r,.434,r,.119,.866,.132,red);
     b.box(s*.889*r,.631,r,.135,.083,.166,gold);
     if(!i)b.oval(s*.782,.428,r*1.16,.126,.177,.111,0xff3419,.372);
    }
    b.box(0,.733,r,2.34*r,.155,.252,red);
    b.box(0,.674,r+.158,2.21*r,.068,.065,gold);
    const edge=j=>[(j/7-1)*1.638*r,.783+.304*Math.pow(abs(j/7-1),3),1.638*r];
    const ridge=j=>[(j/7-1)*.742*r,1.164,.742*r];
    for(let j=0;j<14;j++){
     b.face(k%2?0x175663:0x0b4556,edge(j),edge(j+1),ridge(j+1),ridge(j));
     b.rod(edge(j),ridge(j),.042,0x27798a);
     b.rod(edge(j),edge(j+1),.064,gold);
    }
    b.rod(edge(0),ridge(0),.081,gold);
    b.oval(...edge(0),.075,.121,.075,gold,.75);
   });
  }
  b.lathe(0,layers*1.027,0,[[.07,.818],[.632,.131,teal],[.686,.196,gold],[.89,.101,red],[1.14,.188,gold],[1.52,0,gold,.357]],8);
 });
}
function tower(b,x,z,floors,r,accent){
 const y=.52;
 b.place(x,y,z,-.153,1,()=>{
  for(let i=0;i<floors;i++){
   const u=i/floors,w=r*(1-.29*u),Y=i*.517;
   b.rounded(0,Y+.244,0,w,.494,.76*w,.217,i%2?glass:0x117581,.046);
   b.rounded(0,Y+.054,0,w+.115,.104,.76*w+.115,.221,i%3?white:accent);
   for(const s of [-1,1]){
    for(let j=-2;j<=2;j++)b.box(j*.148*w,Y+.262,s*.378*w,.033,.527,.055,accent,j%2?.24:.07);
    b.box(s*.497*w,Y+.316,0,.09,.537,.212,white);
   }
  }
  const h=floors*.517;
  b.rounded(0,h,0,r*.81,.146,r*.658,.215,white);
  b.rounded(0,h+.128,0,r*.592,.132,r*.445,.19,accent,.23);
  b.box(.226,h+.58,0,.061,1.06,.075,white);
  b.oval(.226,h+1.132,0,.063,.096,.063,red,1.81);
 });
}

// A small double-ended riverfront tram shuttles between the two quays.
// It follows the same centre line as the sleepers and never enters a deed.
export function tramway(scene,mat,b,side,X=19.845*side,Z=19.79*side,length=16.84){
 const end=length/2;
 b.rounded(X,.522,Z,length,.064,.962,.136,0xb88a61);
 for(let i=-Math.floor((end-.19)/.195);i*.195<end-.19;i++)b.box(X+i*.195,.553,Z,.077,.055,.641,wood);
 for(const j of [-1,1])b.box(X,.591,Z+j*.207,length-.2,.042,.052,ink);
 for(const j of [-1,1]){
  b.box(X+j*(end-.201),.679,Z,.116,.246,.699,red);
  b.box(X+j*(end-.201),.828,Z,.12,.049,.707,white);
 }
 const v=new Model(),color=side===1?red:teal;
 v.rounded(0,.189,0,2.188,.232,.66,.081,ink);
 v.rounded(0,.426,0,2.247,.407,.703,.093,color);
 v.rounded(0,.728,0,2.173,.392,.679,.059,paper);
 v.rounded(0,.929,0,2.316,.11,.794,.071,ink);
 v.rounded(0,.986,0,2.257,.088,.771,.06,0xe2b37b);
 v.rounded(0,1.053,0,1.218,.104,.448,.06,color);
 for(const j of [-1,1]){
  v.box(1.084*j,.726,0,.055,.27,.51,glass,.443);
  v.box(1.11*j,.726,0,.026,.261,.032,white);
  v.oval(1.134*j,.434,0,.065,.085,.085,gold,1.408);
  v.box(0,.36,j*.354,2.107,.065,.039,gold,.31);
  for(let i=-3;i<=3;i++){
   v.box(i*.28,.722,.344*j,.236,.278,.044,glass,(i+3)%3?.349:.664);
   v.box(i*.28,.767,.369*j,.234,.018,.021,white);
   if(i%2)v.box(i*.28,.608,.351*j,.116,.066,.039,gold);
  }
  for(const i of [-1,1])v.oval(i*.758,.125,j*.239,.144,.139,.105,ink);
  v.rod([0,1.052,0],[j*.223,1.216,0],.029,ink);
  v.rod([0,1.398,0],[j*.223,1.216,0],.03,ink);
 }
 v.box(0,1.421,0,.095,.045,.57,ink);
 const tram=v.bake(mat);scene.add(tram);
 return t=>{tram.position.set(X+(end-1.49)*Math.sin(.27*t+.781*side),.593,Z);};
}
function planters(b,x,z,east){
 b.rounded(x,.566,z,10.744,.146,1.085,.347,white);
 b.rounded(x,.643,z,10.538,.103,.952,.324,0x66a84e);
 for(let j=-5;j<=5;j++){
  const X=x+j*.876;
  if(j%2===0)tree(b,X,.69,z,.824+.094*cos(j),!east&&(j+2)%4===0);
  else{
   b.oval(X,.812,z,.433,.278,.266,0x218544);
   for(let i=0;i<5;i++)b.oval(X+i*.108-.216,.953+sin(i)*.041,z+.155*cos(i),
    .101,.113,.096,east?(j>0?red:0xffce33):0xff767d);
  }
 }
 for(const sign of [-1,1]){
  const X=x+sign*5.731;
  b.lathe(X,.502,z,[[0,.141],[.157,.129,ink],[.413,.066,ink],[1.062,.055,ink],[1.071,.151,gold],[1.449,.128,0xffe2a2,1.361],[1.549,.19,ink],[1.696,0,gold]],8);
 }
}
function cityBank(b,side,rand){
 const east=side>0;
 const outline=[[7.54,-19.1],[10.31,-21.32],[16.8,-21.8],[21.31,-22.5],[28.46,-21.6],
 [31.46,-18.33],[31.91,-14.3],[34.36,-12.5],[35.26,-6.75],[34.68,-2.15],[35.21,5.55],
 [34.5,12.47],[31.69,14.58],[31.43,19.57],[28.5,21.74],[21.65,22.51],[18.4,21.4],[14.98,22.05],
 [9.79,21.41],[7.16,18.96],[7.32,13.61],[6.26,9.31],[7.42,7.31],[7.53,4.6],[8.38,3.11],[8.47,-2.2],
 [7.22,-4.47],[7.393,-8.211],[6.83,-11.06],[7.58,-15.45]].map(([x,z])=>[x*side,z]);
 bank(b,outline,.49,east?0xe7ceae:0xf3d599);
 const sky=east?0x207e87:0x255969;
 for(let i=0;i<outline.length;i++){
  const p=outline[i],q=outline[(i+1)%outline.length],steps=Math.round(Math.hypot(p[0]-q[0],p[1]-q[1])*.9);
  const pt=(u,h)=>[p[0]+(q[0]-p[0])*u,h,p[1]+(q[1]-p[1])*u];
  b.rod(pt(0,.729),pt(1,.729),.043,ink);
  for(let j=0;j<steps;j++){
   const [x,y,z]=pt(j/steps,.615);
   b.box(x,y,z,.072,.333,.072,ink);
   b.oval(x,.821,z,.068,.083,.068,0xffd466,1);
   if(Math.abs(z)>12.7||Math.abs(z)<8)b.rock(x,.017,z,.193+rand()*.249,.107+rand()*.177,.378,rand()>.42?0x788c84:0xb0a288);
  }
 }
 for(let i=0;i<14;i++){
  const z=-15+i*2.31;
  if(abs(z)<7.3){
   const x=side*(9.953+1.28*rand());
   if(i%3===0)lamp(b,x,.5,z);else tree(b,x,.47,z,1.22+rand()*.57,!east&&i%3===1);
  }
  if(abs(z)<11.1)tree(b,side*33.46,.49,z,1.41+rand()*.43,!east&&i%2);
  if(abs(z)<7)tree(b,side*(28.12+.79*rand()),.51,z,1.47+rand()*.619,!east&&i%2);
 }
 for(const z of [-20.17,20.61]){
  for(let k=0;k<11;k++){
   const x=side*(10.48+k*1.76);
   const Z=z<0?-20.491:z;
   if(k%3===0)lamp(b,x,.52,Z);
   else{
    b.rounded(x,.584,Z,.794,.182,.687,.161,white);
    b.rounded(x,.683,Z,.699,.075,.622,.127,0x559a4d);
    if(east)palm(b,x,.656,Z,1.057+.281*rand(),rand()*5);
    else tree(b,x,.688,Z,.946+.406*rand(),k%2);
   }
  }
 }
 for(const z of [-14.63,14.61]){
  planters(b,18.174*side,z,east);
 }
 riverGarden(b,side,rand);
 for(let j=0;j<6;j++){
  const z=-5.646+j*2.211;
  hotel(b,25.815*side,.489,z,2.061,1.861+.44*(j%3),1.814,-.311*side,paper,east?0xde4528:sky,true);
  if(j%2)hotel(b,12.217*side,.493,z,1.779,1.34+j*.122,1.76,.19*side,white,east?0:sky,true);
 }
 festivalWalk(b,side);
 // Distant wooded headlands beyond the near quays.
 for(let i=0;i<13;i++){
  const x=side*(9+rand()*30.3),z=(i%2?1:-1)*(27.2+rand()*10.8),r=1.904+rand()*3.377;
  b.oval(x,-.08,z,r,r*.54,r*.759,0x7b9874,0,.14,true);
  b.oval(x,r*.281,z,r*.886,.357*r,r*.626,0x468956,0,.14,true);
  for(let j=0;j<6;j++)tree(b,x+r*(rand()-.5),r*.419,z+(rand()-.5)*r*.684,1.1+rand()*.871,false);
 }
}

// Each of these two original parks can also be fitted to its own bank
// in a generated layout, independently of the static legacy coastline.
export function riverGarden(b,side,rand,restored=false){
 const east=side>0,sky=east?0x207e87:0x255969;
 for(const q of [-1,1]){
  const x=side*18.9,z=q*7.21;
  b.layer=2;b.rounded(x,.537,z,10.96,.128,11.41,.812,0xffe9c7);b.layer=0;
  b.rounded(x,.612,z,10.56,.056,11.07,.761,0x90bb5d);
  b.rounded(x,.648,z-q*3.92,9.786,.12,2.339,.736,white);
  b.layer=6;b.rounded(x,.717,z-q*3.92,9.42,.055,2.041,.714,0x0da5bb);b.layer=0;
  for(let j=-1;j<=1;j++)b.box(x+j*.269,.817,z-q*3.92,.248,.186,2.44,stone);
  for(let j=0;j<=8;j++){
   if(j===4)continue;
   const X=x+(j-4)*1.109;
   if(j%2)tree(b,X,.627,z-q*2.34,1.01+.47*rand(),!east);
   else blooms(b,X,.657,z-q*2.41,.863);
   if(!(j%3))lamp(b,X,.653,z-q*5.35);
  }
 }
 if(east){
  tower(b,16.34,-6.1,12,2.933,gold);
  tower(b,19.53,-7.36,15,3.245,teal);
  tower(b,22.68,-6.07,9,2.471,0xff8a33);
  for(let j=0;j<4;j++){
   const X=15.31+j*2.42;
   hotel(b,X,.629,-11.116,2.14,1.492+.564*(j%2),1.763,.021,paper,j%2?(restored?0x366083:0):0xec6636,true);
   hotel(b,X,.629,11.336,2.162,1.81+.557*((j+1)%2),1.963,0,j%2?0xffdeb3:white,j===2?0:0xc94c28,true);
  }
  for(let j=0;j<3;j++)hotel(b,16.1+2.68*j,.633,7.259,2.42,3.51-j*.598,2.648,.052,paper,restored&&j!==1?0xb84126:0,true);
 }else{
  pagoda(b,-18.917,.632,-5.87,5,.093);
  for(const s of [-1,1]){
   pagoda(b,-18.87+s*3.66,.629,-7.942,2,-.162*s);
   pagoda(b,-18.92+s*2.571,.64,7.153,3,-.149*s);
  }
  for(const z of [-11.18,11.419])for(let j=0;j<4;j++)hotel(b,-15.61-j*2.345,.648,z,2.046,1.66+.26*(j%2),1.91,-.018,white,j%2?sky:0x324963,true);
 }
 if(restored)festivalWalk(b,side);
}
function festivalWalk(b,side){
 const east=side>0;
 for(let j=0;j<5;j++){
  const x=(14.971+2.173*j)*side;
  b.rounded(x,.526,0,1.899,.143,1.271,.278,0xeeb678);
  if(j%2)tree(b,x,.539,0,1.416,!east);else umbrella(b,x,.614,0,east?red:teal);
 }
}
// Emit one soft sprite for each lit cluster. This gives the hand-painted
// windows and bridge bulbs a halo without a full-screen bloom pass.
export function glows(scene,b,dusk,time){
 const points=[],intensities=[],seen=new Set();
 const positions=b.points;
 for(let i=0;i<b.lights.length;i++){
  const v=b.lights[i];if(v<.54)continue;
  const x=positions[3*i],y=positions[3*i+1],z=positions[3*i+2];
  const key=Math.round(x*1.45)+','+Math.round(y*1.45)+','+Math.round(z*1.45);
  if(seen.has(key))continue;
  seen.add(key);points.push(x,y+.124,z+.031);intensities.push(v);
 }
 const g=new T.BufferGeometry(),res=new T.Vector2();
 g.setAttribute('position',new T.Float32BufferAttribute(points,3));
 g.setAttribute('intensity',new T.Float32BufferAttribute(intensities,1));
 const pixels={value:0};
 const mat=new T.ShaderMaterial({
  transparent:true,depthWrite:false,blending:T.AdditiveBlending,
  uniforms:{dusk,time,pixels},
  vertexShader:`uniform float time,pixels;attribute float intensity;varying float level;
  void main(){
   gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
   gl_PointSize=clamp(pixels*projectionMatrix[1][1]*(.29+intensity*.366),2.,104.);
   level=intensity*(.89+.11*sin(2.814*time+position.x+position.y*3.1));
  }`,
  fragmentShader:`uniform float dusk;varying float level;
  void main(){
   vec2 q=gl_PointCoord-.5;
   float r=dot(q,q);
   vec3 light=vec3(1.,.496,.087)*exp(-16.2*r)*.46+vec3(1.,.807,.366)*exp(-185.*r);
   gl_FragColor=vec4(light,level*dusk*.781);
  }`
 });
 const lamps=new T.Points(g,mat);
 lamps.onBeforeRender=renderer=>{pixels.value=renderer.getDrawingBufferSize(res).y;};
 scene.add(lamps);
 return ()=>lamps.visible=dusk.value>.015;
}
function channel(scene,time,dusk,heights,pattern,ship,region='',center=0,harbor=null){
 const inlet=harbor?new T.Vector4(harbor.x,harbor.z,harbor.width,harbor.depth):new T.Vector4(0,0,1,1);
 const mat=new T.ShaderMaterial({
  uniforms:{time,dusk,heights,pattern,ship,inlet:{value:inlet},center:{value:center},zone:{value:({cn:1,us:2,kr:3})[region]||0}},
  vertexShader:'varying vec2 p;void main(){p=position.xy*vec2(1.,-1.);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`uniform float time,dusk,zone,center;uniform vec4 ship,inlet;uniform sampler2D heights,pattern;varying vec2 p;
   void main(){
    vec2 uv=p*.148+vec2(.061,.042)*time;
    float chop=texture2D(pattern,uv*.138).r-.5;
    float ripple=sin(p.y*13.+sin(p.x*4.+time*1.9)+time*2.4)+sin(p.y*7.6+sin(p.x*1.9-time)+time*1.2);
    ripple=.284*ripple+.313*chop;
    vec2 q=p+vec2(chop,ripple)*.474;
    float river=1.-smoothstep(6.5,12.,abs(q.x-center));
    vec2 jetty=abs((q-inlet.xy)/inlet.zw);
    float lagoon=zone>1.5?1.-smoothstep(.44,.54,max(jetty.x,jetty.y)):0.;
    if(zone>1.5)river=.11+.24*(1.-smoothstep(5.,25.,length(q)))+.57*lagoon;
    vec3 c=mix(vec3(.008,.126,.226),vec3(.008,.356,.436),river);
    c+=vec3(.013,.073,.091)*sin(p.y*1.8+cos(p.x*.55)+ripple);
    vec4 ref=vec4(0.);float shoal=0.;
    for(int j=1;j<=5;j++){
     float r=.188*float(j*j);
     vec4 h=texture2D(heights,(q-vec2(0.,r))*.0125+.5);
     float a=smoothstep(r*.74,r*1.54,h.w*6.22);
     ref=mix(ref,h,a*.57);
     float k=texture2D(heights,(q+vec2(cos(float(j)*2.4),sin(float(j)*2.4))*.977)*.0125+.5).a;
     shoal+=smoothstep(.03,.09,k)*.263;
    }
    float bank=1.-smoothstep(.13,4.34,abs(abs(q.x)-7.47));
    if(zone>.5)bank=clamp(shoal,.0,.87);
    if(zone>1.5)c*=zone>2.5?vec3(1.68,1.31,1.17):vec3(.77,.85,1.29);
    c+=lagoon*vec3(.017,.173,.212)*(1.+chop*.33);
    c+=vec3(.017,.273,.18)*bank;
    c=mix(c,ref.rgb,.424*min(ref.a*3.2,1.));
    c=mix(c,vec3(.269,.873,.761),.489*shoal);
    float glint=smoothstep(.459,.652,ripple);
    c+=glint*vec3(.667,.774,.747)*(zone>.5?.54+.36*lagoon:1.);
    c*=1.-dusk*.831;
    float edge=bank*(1.-smoothstep(18.,24.,abs(q.y)));
    float bridge=exp(-.69*abs(abs(q.y-1.4)-10.4))*(1.-smoothstep(5.,9.,abs(q.x)));
    if(zone>.5){edge=bank;bridge=ref.a;}
    float lightLine=.36+.34*sin(q.x*8.1+1.58*ripple);
    float glimmer=smoothstep(.13,.66,.2+.41*sin(p.y*5.+ripple)+ripple);
    c+=dusk*vec3(.941,.361,.052)*(edge*.641+bridge*1.216)*lightLine*glimmer;
    vec2 v=p-ship.xy;
    float stern=dot(v,-ship.zw),side=abs(dot(v,vec2(ship.w,-ship.z)));
    float foam=exp(-7.*abs(side-.211*stern-.272+.12*ripple))*smoothstep(.1,1.,stern)*(1.-smoothstep(2.,7.,stern));
    c+=vec3(.627,.88,.855)*foam;
    gl_FragColor=vec4(c,1.);
    #include <colorspace_fragment>
   }`
 });
 const geo=new T.PlaneGeometry(300,300);
 const sea=new T.Mesh(geo,mat);sea.rotation.x=-PI/2;scene.add(sea);
 const shadow=new T.Mesh(geo,new T.ShadowMaterial({opacity:.28}));
 shadow.rotation.x=-PI/2;shadow.position.y=.014;shadow.receiveShadow=true;scene.add(shadow);
}
export function createRiver(scene){
 const time={value:0},dusk={value:0},festival={value:0},heights={value:null},pattern={value:grain()},ship={value:new T.Vector4()};
 const mat=cityFinish(time,dusk,festival,pattern,heights,span);
 let seed=29678;
 const rand=()=> (seed=seed*16807%2147483647)/2147483647;
 const b=new Model();
 for(const side of [-1,1]){cityBank(b,side,rand);crossing(b,side);}
 const trams=[tramway(scene,mat,b,1),tramway(scene,mat,b,-1)];
 heights.value=bakeCity(b,span,768);scene.add(b.bake(mat));
 const lights=glows(scene,b,dusk,time);
 channel(scene,time,dusk,heights,pattern,ship);
 const ferry=linerModel(mat);scene.add(ferry);
 const cruise=[
  cruiser(scene,mat,1.18,gold,true,[[-4.37,-23.48],[-3.151,-8.1],[-4.27,6.52],[-2.426,23],[3.324,24],[4.25,1.51],[3.73,-21.35]],.0128,.147),
  cruiser(scene,mat,1.29,red,false,[[10.15,24.1],[22.671,23.93],[33.36,21.467],[32.51,24.65],[24.112,25.13]],.028,.36)
 ];
 return (t,n,extra)=>{
  time.value=t;dusk.value=n;festival.value=extra?.festival?1:0;
  lights();
  for(const tick of cruise)tick(t);
  for(const tick of trams)tick(t);
  const u=(t*.029+.19)*PI;
  const x=1.759*sin(u),z=32.41*cos(u);
  ferry.position.set(x,.054+.011*sin(t*3.4),z);ferry.rotation.y=Math.atan2(-1.759*cos(u),32.41*sin(u));
  ship.value.set(x,z,-sin(ferry.rotation.y),-cos(ferry.rotation.y));
 };
}

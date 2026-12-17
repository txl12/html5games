import * as T from './three.js';
export {liberty,ballpark,spire,hanok,tower as observationTower,america,korea};
import {Model,bank,hotel,lamp,umbrella,bakeCity,grain,cityFinish,waterfront,cruise,cruiser} from './city.js';
import {glows} from './river.js';

const {sin,cos,PI,abs}=Math;
const white=0xfffaf3,navy=0x123554,indigo=0x234281,red=0xd83033,marigold=0xffb622,
 glass=0x1a5577,teal=0x11977b,slate=0x283b4c,cedar=0x983924,peach=0xffcbb0;
const disc=(x,z,r,n=32)=>Array.from({length:n},(_,i)=>[x+cos(i*PI*2/n)*r,z+sin(i*PI*2/n)*r]);
function tree(b,x,y,z,h,pink){
 b.place(x,y,z,x*.62,h,()=>{
  b.rod([0,0,0],[0,.74,0],.094,0x583024);
  const shades=pink?[0xed72a3,0xf793ba,0xffbed5,0xffdded]:[0x136b44,0x248a3d,0x69ac43,0x9bbb37];
  for(let i=0;i<7;i++){
   const X=.287*sin(i*2.4),Z=.265*cos(i*2.4),Y=.776+i*.043;
   b.rod([0,.283,0],[X,Y,Z],.047,cedar);
   b.oval(X,Y,Z,.312,.303,.296,shades[i%4],0,.109);
  }
  b.oval(0,1.106,0,.35,.304,.35,shades[3],0,.136,true);
 });
}
function spire(b,x,z,w,levels,color,needle=false){
 b.place(x,.553,z+.994,0,1,()=>{
  b.tx[5]*=.823;
  const d=w*.84;
  for(let j=0;j<levels;j++){
   const k=needle?(j>=levels-2?.54:j>=levels-5?.793:1):1;
   const W=w*k,D=d*k,Y=j*.379;
   b.box(0,Y+.202,0,W,.404,D,color);
   b.box(0,Y+.37,0,W+.047,.061,D+.047,white);
   for(let s of [-1,1]){
    for(let i=-2;i<=2;i++){
     const lit=(j*13+i*3)%5===0?.687:.066;
     b.box(i*.182*W,Y+.196,s*.5*D,.127*W,.235,.032,glass,lit);
     b.box(s*.5*W,Y+.196,i*.182*D,.032,.235,.127*D,glass,lit);
    }
   }
  }
  const y=levels*.379;
  if(needle){
   b.lathe(0,y,0,[[0,.503],[.218,.45,white],[.712,.126,0xdfb467],[.739,.138,red],[1.487,.027,white]],12);
   b.oval(0,y+1.487,0,.069,.069,.069,red,1.37);
  }else{
   b.box(0,y+.061,0,w-.086,.08,d-.083,slate);
   for(let j=-1;j<=1;j++)b.box(w*.23*j,y+.177,.14,w*.17,.161,.358,0x9eaab3);
  }
 });
}
function liberty(b){
 const patina=0x419882,mint=0x79cbb1,shade=0x24685f,sand=0xe7ca9d;
 b.place(7.58,.476,7.173,-.176,1.17,()=>{
  for(let i=0;i<3;i++)b.box(0,.092+i*.163,0,1.91-i*.242,.186,1.75-i*.181,sand);
  b.box(0,.831,0,1.211,.817,1.16,0xbe8c5f);
  for(let i=-2;i<=2;i++)b.box(i*.227,.926,.582,.114,.365,.033,navy,.58);
  b.box(0,1.279,0,1.462,.142,1.374,sand);
  b.box(0,1.381,0,1.187,.126,1.163,0x67483c);
  b.lathe(0,1.443,0,[[0,.573],[.206,.581,shade],[1.023,.336,patina],[1.604,.474,mint],[1.744,.242,patina]],18);
  for(let j=0;j<17;j++){
   const a=2*PI*j/17;
   b.rod([.572*sin(a),1.584,.574*cos(a)],[.339*sin(a+.381),2.612,.34*cos(a+.381)],.069,j%2?mint:shade);
  }
  for(let j=0;j<4;j++)b.rod([-.301,2.513+j*.141,.206],[.332,2.191+j*.174,.265],.112,mint);
  b.oval(0,3.322,-.034,.318,.371,.303,shade,0,.028,true);
  b.oval(0,3.286,.137,.246,.281,.246,mint,0,0,true);
  for(let s of [-1,1])b.oval(s*.094,3.321,.361,.025,.023,.018,shade);
  b.lathe(0,3.483,0,[[0,.329],[.099,.358,mint],[.146,.271,patina]],16);
  for(let j=-3;j<=3;j++){
   const a=j*.51;
   b.rod([.249*sin(a),3.49+.11*cos(a),0],[.639*sin(a),3.49+.611*cos(a),0],.071,mint);
  }
  b.rod([-.298,2.94,0],[-.671,3.537,0],.289,patina);
  b.rod([-.671,3.537,0],[-.798,4.193,.014],.17,mint);
  b.lathe(-.803,4.038,0,[[0,.101],[.23,.128,shade],[.363,.243,patina],[.441,.223,marigold]],14);
  b.oval(-.804,4.629,0,.164,.283,.157,marigold,1.31,0,true);
  b.rod([-.808,4.629,0],[-.737,4.94,-.047],.116,marigold,1.31);
  b.rod([.286,2.922,0],[.489,2.311,.097],.28,patina);
  b.box(.442,2.694,.289,.441,.696,.171,shade);
  b.box(.442,2.694,.394,.401,.647,.033,mint);
  for(let j=0;j<4;j++)b.box(.442,2.799-.067*j,.417,.243,.022,.025,patina);
  b.oval(.489,2.423,.422,.144,.101,.084,mint);
 });
}
function ballpark(b){
 b.place(-6.631,.51,2.063,.102,1,()=>{
  b.lathe(0,0,0,[[0,3.053],[.314,3.09,0x9c4429],[.33,0,0x489343]],48);
  for(let i=0;i<38;i++){
   const a=(i-18.5)*.126;
   b.place(0,0,0,a,1,()=>{
    const X=2.095;
    for(let j=0;j<4;j++)b.box(0,.362+j*.111,X+.212*j,.361,.154,.214,j%2?indigo:0x416bab);
    b.box(0,.598,2.925,.437,.571,.289,0xbd5637);
    b.box(0,.902,2.917,.403,.071,.349,white);
    if(!(i%3))b.box(0,.591,3.077,.174,.29,.075,glass,.457);
    if(!(i%8)){
     b.box(0,1.266,2.922,.053,.811,.058,white);
     b.box(.152,1.61,2.922,.287,.19,.031,i%16?red:indigo);
    }
   });
  }
  b.place(0,.381,0,PI*.25,1,()=>{
   b.box(0,0,0,1.843,.064,1.843,0xce8045);
   b.box(0,.044,0,1.286,.032,1.286,0x67983c);
   for(let k of [-1,1]){
    b.box(k*.816,.052,0,.037,.025,3.441,white);
    b.box(0,.052,k*.816,3.441,.026,.042,white);
    for(let s of [-1,1])b.box(k*.791,.067,s*.791,.167,.062,.167,white);
   }
   b.oval(0,.062,0,.222,.031,.222,0xdfb373);
  });
  b.box(0,1.13,-2.72,2.122,1.372,.24,navy);
  for(let i=-3;i<=3;i++)b.box(.267*i,1.091,-2.584,.178,.37,.038,i%2?gold:teal,.68);
  b.box(0,1.851,-2.72,2.31,.124,.33,red);
 });
}
const gold=0xffcd63;
function taxi(scene,mat,k){
 const car=new Model(),yellow=k===2?0xee5434:0xffad08;
 car.rounded(0,.141,0,1.071,.216,.464,.078,yellow);
 car.rounded(0,.264,0,.651,.196,.426,.119,navy,.259);
 car.rounded(0,.399,0,.483,.062,.414,.081,yellow);
 car.box(0,.476,0,.219,.11,.093,white,.828);
 for(let s of [-1,1])for(let j of [-1,1]){
  car.oval(.342*s,.103,.224*j,.106,.101,.049,slate);
  car.box(s*.524,.17,j*.163,.045,.091,.092,white,1.024);
 }
 const model=car.bake(mat);scene.add(model);
 return t=>{
  const speed=k?1.78:2.038;
  model.position.set(((t*speed+k*4.5)%18.9-9.45)*(k?-1:1),.636,k?-2.281:-1.659);
 };
}
function america(b,scene,mat,harbor=false){
 const coast=[[-10.35,-10.35],[10.35,-10.35],[10.35,-1.114],[5.611,-1.011],[5.36,-.342],[-1.975,-.3],[-3.081,.515],[-3.706,4.934],[-8.685,5.602],[-10.35,4.584]];
 const cape=disc(7.586,7.167,2.266);
 bank(b,coast,.539,0xb2a092);bank(b,cape,.462,0x81b343);
 for(let j=0;j<10;j++){
  const x=-8.947+1.995*j,z=-8.068+.147*sin(j*2.61);
  const roof=harbor?[0x924533,0x475675,0x6b3942,0xb15738][j%4]:j%3?0:0x983625;
  hotel(b,x,.56,z,1.713,.997+.124*(j%2),1.521,0,j%2?0xc86b41:0xeac6a3,roof);
 }
 const rows=[[ -8.694,-5.8,2.11,8,0x993822],[-6.139,-5.431,2.27,12,0x2f7494],[-3.652,-5.632,1.971,11,0xfcdbc3],
  [-1.23,-5.455,2.118,15,0xd5a473,true],[1.277,-5.96,2.284,9,0x2087a6],[3.833,-5.22,2.229,12,0x928576,true],
  [6.353,-5.715,2.293,10,0xb96237],[8.865,-5.564,1.915,8,0x708e94]];
 for(const args of rows)spire(b,...args);
 for(const x of [-8.7,-3.6,6.34]){
  const y=.529+.823*(x===-8.7?3.05:x<0?4.207:3.869);
  for(const s of [-1,1])for(const j of [-1,1])b.box(x+.32*s,y+.36,-4.61+j*.32,.076,.695,.067,navy);
  b.lathe(x,y+.497,-4.61,[[0,.475],[.142,.484,red],[.336,.484,white],[.676,.484,red],[.765,.52,navy],[1.103,0,navy]],16);
 }
 b.box(0,.586,-1.963,20.53,.074,1.286,slate);
 for(let j=-11;j<=11;j++){
  b.box(j*.87,.633,-1.957,.371,.017,.047,marigold);
  if(j%3===0){if(j>=-3)lamp(b,j*.87,.566,-1.14);if(j>=-3)tree(b,j*.87+.391,.54,-1.043,.581,false);}
 }
 for(let x of [-5.163,1.433,7.547])for(let i=0;i<6;i++)b.box(x,.638,-2.431+.189*i,.444,.025,.077,white);
 ballpark(b);liberty(b);
 for(let j=0;j<18;j++){
  const a=j*.349;
  const X=7.586+1.934*cos(a),Z=7.167+1.934*sin(a);
  if(j%3)tree(b,X,.47,Z,.484+.21*cos(j),false);else lamp(b,X,.48,Z);
 }
 for(let j=0;j<4;j++){
  const X=-1.095+j*1.77;
  b.box(X,.356,.309,.975,.198,1.633,0x966143);
  for(const s of [-1,1])b.box(X+s*.411,.291,.952,.112,.621,.116,white);
  umbrella(b,X,.45,.49,j%2?red:indigo);
 }
 return {coasts:[coast,cape],ticks:[0,1,2].map(i=>taxi(scene,mat,i))};
}

function hanok(b,x,y,z,w,angle,tiles=0x325474){
 b.place(x,y,z,angle,w,()=>{
  b.box(0,.067,0,1.102,.136,.756,0xc3ada0);
  b.box(0,.303,0,.932,.399,.56,white);
  b.box(0,.497,0,1.104,.141,.687,teal);
  for(let j=-2;j<=2;j++){
   const X=.179*j;
   b.box(X,.303,.286,.146,.314,.045,cedar);
   b.box(X,.307,.319,.121,.271,.024,0xf4bc7f,.41);
   for(let s of [-1,1])b.box(X+s*.021,.305,.336,.009,.277,.013,cedar);
   b.box(X,.394,.337,.128,.014,.013,cedar);
  }
  for(let s of [-1,1]){
   b.box(s*.462,.307,.329,.046,.448,.054,cedar);
   b.oval(s*.467,.389,.383,.044,.079,.055,red,.793);
   b.box(.493*s,.423,0,.068,.06,.741,0xc8272b);
   const ridge=i=>[(i/9-1)*.439,.789+.041*((i-9)/9)**4,0];
   const eave=i=>[(i/9-1)*.66,.538+.122*((i-9)/9)**4,.424*s];
   const middle=i=>[(i/9-1)*.461,.613+.049*((i-9)/9)**4,.191*s];
   for(let i=0;i<18;i++){
    b.face(tiles,ridge(i),ridge(i+1),middle(i+1),middle(i));
    b.face(tiles,middle(i),middle(i+1),eave(i+1),eave(i));
    b.rod(ridge(i),middle(i),.013,0x618693);b.rod(middle(i),eave(i),.014,0x618693);
    b.rod(eave(i),eave(i+1),.031,navy);
    b.rod(ridge(i),ridge(i+1),.037,white);
   }
   const j=s===1?18:0;
   b.face(tiles,[.439*s,.831,0],[.66*s,.661,-.424],[.66*s,.661,.424]);
   b.rod(ridge(j),eave(j),.04,white);
   b.rod(ridge(18-j),eave(18-j),.04,white);
  }
 });
}
function tower(b){
 b.place(7.647,1.36,7.39,0,1,()=>{
  b.rounded(0,.119,0,2.145,.247,1.411,.297,0xf2d0bb);
  b.lathe(0,.241,0,[
   [0,.681],[.113,.658,white],[.231,.411,navy],[.399,.38,white],[.481,.327,white],
   [2.934,.165,white],[3.023,.336,0xc2dcf2],[3.126,.682,white],[3.193,.761,navy],
   [3.294,.757,white],[3.566,.776,glass,.49],[3.651,.811,white],[3.723,.779,red],
   [3.901,.429,white],[4.417,.126,white],[4.477,.139,red],[4.764,.084,white],
   [5.083,.074,red],[5.344,.056,white],[5.689,.052,red],[6.017,0,white]],24);
  for(let i=0;i<24;i++){
   const X=.777*sin(i*PI/12),Z=.777*cos(i*PI/12);
   b.box(X,3.691,Z,.023,.316,.027,white);
   b.oval(X,3.902,Z,.042,.024,.042,i%2?0xf11585:0x58b8ff,1.15);
  }
  b.oval(0,6.202,0,.057,.073,.057,red,1.52);
 });
}
function blossomLine(scene,mat,b){
 for(const Z of [-.129,.152])b.box(-.021,.559,.357+Z,18.43,.074,.062,slate);
 b.box(-.021,.418,.352,18.511,.191,.633,0xf4c186);
 for(let i=-8;i<=8;i++){
  b.box(i,.233,.382,.174,.438,.441,white);
  b.box(i,.532,.344,.126,.065,.486,cedar);
 }
 for(const side of [-1,1]){
  const x=8.909*side;
  b.box(x,.46,.394,1.574,.334,1.259,0xd99860);
  for(const s of [-1,1])b.box(x+s*.529,1.023,.822,.075,1.053,.081,cedar);
  b.rounded(x,1.573,.443,1.642,.107,1.116,.124,teal);
  b.box(x,1.405,.881,1.589,.189,.149,red);
  b.oval(x,1.403,.99,.126,.126,.066,marigold,1.242);
 }
 const train=new Model();
 for(let j=-1;j<=1;j++){
  const x=j*1.283;
  train.rounded(x,.307,0,1.264,.534,.548,.097,j===1?0xffbabf:j===0?0xffbc4b:0xf46e95);
  train.rounded(x,.578,0,1.267,.055,.566,.11,white);
  for(let k=-2;k<=2;k++){
   train.box(x+.211*k,.364,.27,.182,.255,.052,navy,.417);
   train.box(x+.211*k,.364,-.27,.182,.255,.052,navy,.417);
  }
  train.box(x,.137,.276,1.119,.033,.041,white);
 }
 const model=train.bake(mat);scene.add(model);
 return t=>model.position.set(-.043+6.766*sin(.226*t),.591,.357);
}
function korea(b,scene,mat){
 const headland=[[-10.29,-10.3],[10.29,-10.3],[10.29,1.937],[8.639,1.119],[6.329,-1.337],[4.034,-2.421],
  [1.986,-2.563],[-.279,-1.666],[-2.614,-2.072],[-3.967,-1.743],[-6.283,-.316],[-7.246,1.917],[-9.504,2.68],[-10.29,2.661]];
 const island=disc(7.647,7.392,2.412),garden=disc(-7.818,6.873,2.146);
 bank(b,headland,.489,0xefd6b3);bank(b,island,.459,0x93cb7b);bank(b,garden,.367,0xe2bb8d);
 b.oval(7.65,.413,7.41,2.199,1.126,2.056,0x63ab5b,0,.086,true);
 tower(b);
 hanok(b,-7.845,.375,6.965,2.046,.141,teal);
 for(let i=0;i<17;i++){
  const a=i*.37,r=i%3===0?1.619:2.011;
  tree(b,7.65+cos(a)*r,.748,7.421+sin(a)*r,1.065+.185*cos(i),i%4!==2);
  if(sin(a)<.618)tree(b,-7.803+cos(a)*1.773,.394,6.844+sin(a)*1.741,1.084+cos(i)*.263,i%3!==1);
 }
 for(let i=0;i<10;i++){
  const x=-8.191+1.815*i;
  b.oval(x,.36,-8.351,1.623,.972+.288*cos(i*4),1.433,i%2?0x498c68:0x65ae84,0,.139,true);
  for(let j=0;j<4;j++)tree(b,x+cos(j),1.097,-8.229+.412*sin(j),.758+.157*sin(j),i%3===0);
 }
 for(let i=-3;i<=3;i++)hanok(b,i*2.727,.485,-6.412,1.994,.055*cos(i),i%2?0x223655:0x306770);
 for(let i=-3;i<=3;i++){
  if(!i)continue;
  hanok(b,i*2.656,.492,-3.851-.367*sin(i),1.772+.123*cos(i*1.617),.234*sin(i),i%2?0x446b72:0x172f42);
 }
 b.box(0,.644,-4.172,2.797,.331,1.907,0xc76e58);
 hanok(b,0,.793,-4.15,2.662,0,0x0b5a61);hanok(b,0,2.14,-4.154,1.739,0,navy);
 for(let i=-10;i<11;i++){
  const x=i*.907;
  if(i%3)tree(b,x,.516,-5.127,.769+.211*cos(i),true);
  else lamp(b,x,.508,-5.079);
  const z=-2.922+.012*x*x;
  if(i%2===0)tree(b,x,.508,z,1.103+.21*cos(i*2),i%4===0);
  else lamp(b,x,.488,z+.264);
 }
 for(let j=0;j<5;j++){
  const z=-1.745+j*.582;
  b.box(-8.815,.573,z,1.853,.132,.47,0x996942);
 }
 b.box(9.396,.476,3.731,.612,.182,5.617,cedar);
 for(let j=0;j<9;j++){
  const z=1.735+j*.491;
  for(const s of [-1,1])b.box(9.396+s*.286,.683,z,.049,.366,.051,white);
 }
 for(let s of [-1,1])b.box(9.396+s*.286,.87,3.632,.054,.061,4.79,red);
 return {coasts:[headland,island,garden],ticks:[blossomLine(scene,mat,b)]};
}
export function createPort(scene,region){
 const time={value:0},dusk={value:0},festival={value:0},pattern={value:grain()},heights={value:null};
 const liner={value:new T.Vector4()},mat=cityFinish(time,dusk,festival,pattern,heights);
 const b=new Model(),korean=region==='kr';
 const {coasts,ticks}=korean?korea(b,scene,mat):america(b,scene,mat);
 heights.value=bakeCity(b);scene.add(b.bake(mat));
 waterfront(scene,coasts,time,dusk,pattern,heights,liner,region);
 const light=glows(scene,b,dusk,time);
 ticks.push(cruise(scene,mat,liner));
 ticks.push(cruiser(scene,mat,.823,korean?0xf77099:red,!korean,
  [[-.837,1.552],[2.275,1.117],[5.481,1.987],[3.47,2.971],[-1.141,3.385],[-2.149,2.39]],.034,.277));
 return (t,n,extra)=>{
  time.value=t;dusk.value=n;festival.value=extra?.festival?1:0;
  light();for(const tick of ticks)tick(t);
 };
}

import {islands,dock,neighbors,ground,resources,towers,locations} from './atlas.js';
import {buildings} from './buildings.js';
import {raceAction,raceTick} from './regatta.js';
import {decorate} from './decor.js';
const {sin,cos,atan2,hypot,PI}=Math;
export const clamp=(v,a,b)=>Math.max(a,Math.min(v,b));
export const dt=1/30;
export const distance=(a,b)=>hypot(a.x-b.x,a.z-b.z);
export const diff=(a,b)=>atan2(sin(a-b),cos(a-b));
export const bearing=(a,b)=>atan2(a.x-b.x,a.z-b.z);
export const neutral=()=>({x:0,y:0,up:0,az:0,boost:false});
export function player(i){
 return {x:i?1.6:0,y:0,z:i?.9:-2.05,face:0,land:-1,air:false,glide:false,vy:0,speed:0,work:0,fish:0,pose:0,doing:-1,tune:[],boost:0,tip:'',serial:0,fx:'click'};
}
export function create(){
 return {version:1,time:0,clock:17.25,guide:false,ship:{x:0,y:165,z:362,h:0,v:0,bank:0,docked:-1,pilot:0,auto:false,target:0},
  online:[true,false],players:[player(0),player(1)],bag:[0,0,0,0,0],grove:0,level:0,fox:false,lamps:true,
  harvest:{},chests:[],letters:[],lit:[],visits:[],finished:false,story:0,stars:0,
  events:[],serial:0,storm:0,weather:0,whale:-1,route:[],decor:0};
}
export function restore(data){
 if(data?.version!==1)return create();
 data.online=[false,false];
 for(const p of data.players){p.fish=0;p.doing=-1;p.tune=[];p.work=0;}
 return data;
}
export function worldPos(s,i){
 const p=s.players[i],b=s.ship;
 if(p.land>=0)return {x:p.x,y:p.y,z:p.z,face:p.face};
 const c=cos(b.h),u=sin(b.h);
 return {x:b.x+p.x*c+p.z*u,y:b.y+p.y,z:b.z+p.z*c-p.x*u,face:p.face+b.h};
}
export const currentGoal=s=>!s.guide?0:towers.find(k=>!s.lit.includes(k))??(s.finished?-1:3);
export function goalText(s){
 if(s.finished)return '寻找其余宝箱与漂流信笺';
 if(!s.guide)return '在风铃港找海图师阿岚';
 const k=currentGoal(s);
 return k===3?'前往穹顶神殿，唤醒天鲸':'修复'+islands[k].name+'的风塔';
}
function notify(s,i,text,fx='click'){
 if(i===-1){notify(s,0,text,fx);notify(s,1,text,fx);return;}
 const p=s.players[i];p.tip=text;p.fx=fx;p.serial++;p.work=.5;
}
export function closest(s,i){
 const p=s.players[i];
 if(p.land<0)return null;
 let best=null,range=6.6;
 for(const o of neighbors[p.land]){
  const d=distance(p,o);if(d<range){best=o;range=d;}
 }
 return best;
}
const scores={1:[0,1,2,0],4:[1,2,1,0],6:[2,2,0,1],2:[0,2,1,2]};
export const tuneFor=k=>scores[k];
export const notes=['宫','羽','商'];
export const upgrades=[['双翼推进器',[3,2,0,0,0],'极速提升至 62 米/秒'],['甲板花圃',[3,1,1,3,0],'生长星砂，点亮船尾花园'],['金羽飞翼',[4,6,1,0,2],'极速提升至 80 米/秒，充能更快']];
export const offerings={1:[1,0,0,1,0],4:[2,2,0,0,0],6:[0,2,1,0,0],2:[0,3,0,1,1]};
export const items=cost=>cost.map((q,j)=>q?resources[j]+'×'+q:'').filter(Boolean).join('　');
function pay(s,i,cost){
 const missing=cost.map((v,j)=>Math.max(v-s.bag[j],0));
 if(missing.some(Boolean)){notify(s,i,'还缺 '+items(missing),'error');return false;}
 cost.forEach((q,j)=>s.bag[j]-=q);return true;
}
function cancel(p){p.fish=0;p.doing=-1;p.tune=[];p.pose=0;}
function aboard(s,i,tip=true){
 const p=s.players[i];Object.assign(p,player(i),{x:i?1.45:-1.45,z:1,serial:p.serial});
 if(tip)notify(s,i,'已回到飞空艇','land');
}
function helm(s,i){
 const b=s.ship;
 if(s.players[i].land>=0)return;
 if(b.pilot>=0&&b.pilot!==i&&s.online[b.pilot]){
  if((b.requested??-10)<s.time-4){
   b.requested=s.time;
   notify(s,b.pilot,'搭档想接过船舵 · 选择「离舵」即可交给对方','bell');
  }
  return notify(s,i,'已向搭档请求交接船舵','click');
 }
 b.pilot=i;const p=s.players[i],other=s.players[1-i];cancel(p);
 if(other.land===-1&&Math.hypot(other.x,other.z+2.05)<.8)other.x=i?-1.45:1.45;
 Object.assign(p,{x:0,y:0,z:-2.05,face:0,speed:0,vy:0,air:false,glide:false});
 notify(s,i,'已接过船舵 · 打开航图可自动航行','sail');
}
function release(s,i){
 s.ship.pilot=-1;
 if((s.ship.requested??-10)>s.time-10&&s.online[1-i]&&s.players[1-i].land<0){
  s.ship.requested=-10;
  notify(s,i,'船舵已交给搭档','click');
  return helm(s,1-i);
 }
 if(!s.ship.auto)s.ship.v=0;
 notify(s,i,s.ship.auto?'自动航行中，可以在甲板自由活动':'已交出船舵','click');
}
function leaveShip(s,i){
 const b=s.ship,o=islands[b.docked];if(!o)return;
 if(b.pilot===i)b.pilot=-1;
 const p=s.players[i];cancel(p);
 Object.assign(p,{land:o.id,x:o.x+(i?.9:-.9),y:o.y,z:o.z+o.r+3,face:0,speed:0,vy:0,air:false,glide:false});
 notify(s,i,'踏上'+o.name+' · 可随时召回飞船','land');
}
export function arrive(s,id){
 const b=s.ship,o=islands[id];
 Object.assign(b,dock(o),{v:0,bank:0,h:0,auto:false,docked:id,target:id,depart:-1,berth:null});
 if(!s.visits.includes(id)){s.visits.push(id);s.bag[4]++;}
 notify(s,-1,'已停靠 · '+o.name+'　可下船探索','bell');
}
function navigate(s,i,k){
 const b=s.ship;
 if(!islands[k]||s.players[i].land!==-1)return;
 if(b.pilot!==i&&b.pilot!==-1&&s.online[b.pilot])return notify(s,i,'请让舵手确认航线','error');
 if(b.docked===k)return leaveShip(s,i);
 if(b.pilot!==i)helm(s,i);
 if(b.docked>=0)b.depart=b.docked;
 b.target=k;b.auto=true;b.docked=-1;b.berth=null;
 b.cruise=Math.max(b.y,dock(islands[k]).y+36,Math.min(305,115+distance(b,dock(islands[k]))*.2));
 notify(s,-1,'自动航行 · '+islands[k].name+'　移动可取消','sail');
}
function useSite(s,i,o){
 const p=s.players[i],k=o.island;
 if(o.kind==='guide'){
   if(!s.guide){
     s.guide=true;s.bag[0]+=2;s.bag[3]++;s.story++;
     notify(s,-1,'阿岚赠予飞行手册、木材和花种。四座风塔在等你。','quest');
   }else notify(s,i,'阿岚　“风塔的音阶藏在每座岛的钟声里。”','bell');
 }else if(o.kind==='gather'){
   if(s.harvest[o.id]>s.time)return notify(s,i,'生长中 · 还需 '+Math.ceil(s.harvest[o.id]-s.time)+' 秒');
   s.harvest[o.id]=s.time+65;
   const n=o.item===3?2:3;s.bag[o.item]+=n;
   notify(s,-1,resources[o.item]+' +'+n,'pickup');
 }else if(o.kind==='fish'){
   if(!p.fish){
    p.fish=s.time+2.2+Math.random()*2.6;p.pose=1;notify(s,i,'鱼漂沉入云中时收线','click');
   }else{
    const success=s.time>=p.fish&&s.time<=p.fish+1.9;
    if(success){s.bag[2]+=2;notify(s,-1,'云鲤上钩！云鱼 +2','fish');}
    else notify(s,i,'还没咬钩，再投一次吧','error');cancel(p);
   }
 }else if(o.kind==='chest'){
   if(s.chests.includes(k))return notify(s,i,'这个宝箱已经打开了');
   s.chests.push(k);s.bag[4]+=2;s.bag[1]+=2;notify(s,-1,'寻获星砂 ×2 和星晶 ×2','quest');
 }else if(o.kind==='letter'){
   if(!s.letters.includes(k)){s.letters.push(k);s.bag[4]++;s.bag[3]+=2;}
   notify(s,i,'信笺 · '+islands[k].story,'bell');
 }else if(o.kind==='shop'){
   if(s.fox)return notify(s,i,'露露　“小狐狸看起来很喜欢你们！”');
   if(pay(s,i,[0,0,2,0,0])){s.fox=true;notify(s,-1,'云尾狐加入了船队！','quest');}
 }else if(o.kind==='inn'){
   s.clock=s.clock>6&&s.clock<18?19.7:7;
   notify(s,-1,s.clock>18?'旅店 · 暮色降临':'旅店 · 清晨的钟声','bell');
 }else if(o.kind==='tower'){
   if(!s.guide)return notify(s,i,'先和风铃港的阿岚交谈','error');
   if(s.lit.includes(k))return notify(s,i,'风塔正在吟唱','bell');
   p.doing=o.id;p.tune=[];
 }else if(o.kind==='gate'){
   if(s.finished)return notify(s,i,'风起时，鲸群会再来相见。','whale');
   if(s.lit.length<4)return notify(s,i,'还需点亮 '+(4-s.lit.length)+' 座风塔','error');
   s.finished=true;s.whale=s.time;s.story++;s.bag[4]+=8;notify(s,-1,'天鲸重归群岛 · 星砂 +8','win');
 }
}
export function action(s,i,m){
 const p=s.players[i],b=s.ship;
 if(!m||!p)return;
 const o=closest(s,i);
 switch(m.a){
 case 'decorate':{
  const {text,fx}=decorate(s,i,m);
  return notify(s,fx==='error'?i:-1,text,fx);
 }
 case 'race':{
  const {text,fx}=raceAction(s,i,m);
  return notify(s,fx==='error'?i:-1,text,fx);
 }
 case 'board':if(p.land>=0)aboard(s,i);break;
 case 'route':if(Number.isInteger(m.k)&&m.k>=0&&m.k<islands.length)navigate(s,i,m.k);break;
 case 'helm':
  if(p.land>=0)return aboard(s,i);
  if(b.pilot===i)release(s,i);else helm(s,i);
  break;
 case 'use':
  if(p.land<0){
   if(b.docked>=0)return leaveShip(s,i);
   if(b.pilot!==i)return helm(s,i);
   if(b.auto){b.auto=false;b.v=0;b.berth=null;return notify(s,i,'自动航行已取消');}
   return navigate(s,i,b.target);
  }
  if(o)return useSite(s,i,o);
  if(distance(p,dock(islands[p.land]))<27)return aboard(s,i);
  notify(s,i,'走近发光的地点，或打开航图查看位置');break;
 case 'jump':
  if(b.pilot===i)return;
  if(!p.air){p.air=true;p.vy=8;p.glide=false;cancel(p);notify(s,i,'再按一次可滑翔','jump');}
  else{p.glide=!p.glide;notify(s,i,p.glide?'张开滑翔翼':'收起滑翔翼','glide');}
  break;
 case 'note':
  if(!o||p.doing!==o.id||o.kind!=='tower'||s.lit.includes(o.island)||![0,1,2].includes(m.k))return;
  if(m.k!==tuneFor(o.island)[p.tune.length]){
   p.tune=[];return notify(s,i,'音阶不符，重新敲响','error');
  }
  p.tune.push(m.k);
  if(p.tune.length===4){
   if(pay(s,i,offerings[o.island])){
    s.lit.push(o.island);s.story++;s.whale=s.time;s.bag[4]+=2;
    for(const q of s.players)if(q.doing===o.id)cancel(q);
    notify(s,-1,o.name+' · 已点亮　星砂 +2','quest');
   }else p.tune=[];
  }break;
 case 'cancel':cancel(p);break;
 case 'build':
  if(p.land>=0||s.level>=3)return;
  if(pay(s,i,upgrades[s.level][1])){
   const name=upgrades[s.level++][0];if(s.level===2)s.grove=s.time+70;
   notify(s,-1,'建成 · '+name,'build');
  }break;
 case 'cook':
  if(pay(s,i,[0,0,1,0,0])){
   for(const q of s.players)q.boost=s.time+120;
   notify(s,-1,'分享了烤云鲤 · 双人加速 120 秒','fish');
  }break;
 case 'crop':
  if(p.land>=0||s.level<2||s.grove>s.time)return;
  s.bag[4]++;s.bag[3]++;s.grove=s.time+100;notify(s,-1,'花圃收获 · 星砂 +1　花种 +1','pickup');break;
 case 'lamps':if(p.land===-1)s.lamps=!s.lamps;break;
 case 'rest':
  if(p.land<0&&i!==b.pilot){p.pose=p.pose?0:2;notify(s,i,p.pose?'坐下欣赏云海':'起身');}
  break;
 }
}
export function prompt(s,i){
 const b=s.ship,p=s.players[i];
 if(p.land===-1){
  if(b.docked>=0)return '登上'+islands[b.docked].name;
  if(b.pilot!==i)return b.pilot<0||!s.online[b.pilot]?'接过船舵':'申请掌舵';
  return b.auto?'取消自动航行':'自动驶向'+islands[b.target].name;
 }
 const o=closest(s,i);
 if(!o)return distance(p,dock(islands[p.land]))<27?'回到甲板':'探索附近';
 if(o.kind==='fish')return !p.fish?'开始垂钓':s.time<p.fish?'等待咬钩':'现在收线！';
 if(o.kind==='shop'&&!s.fox)return '领养云尾狐 · 云鱼 ×2';
 if(o.kind==='inn')return '休息至'+(s.clock>6&&s.clock<18?'傍晚':'清晨');
 return o.name;
}
function fly(s,k){
 const b=s.ship,control=Math.abs(k.x)+Math.abs(k.y)+Math.abs(k.up);
 if(control>.13){if(b.docked>=0)b.depart=b.docked;b.auto=false;b.docked=-1;b.berth=null;}
 if(b.docked>=0)return;
 const target=dock(islands[b.target]),d=distance(b,target);
 const max=[46,62,67,80][s.level];
 let speed=0,turn=0,rise=0;
 if(b.auto){
  // Ease to the pier while aligning with the gangway, including approaches
  // from behind the island. Manual controls break out of this manoeuvre.
  if(d<28&&!b.berth)b.berth={x:b.x,y:b.y,z:b.z,h:b.h,v:b.v,t:0,
   duration:Math.max(2.3,Math.abs(diff(0,b.h))/1.05,Math.abs(b.y-target.y)/23)};
  if(b.berth){
   const a=b.berth,t=Math.min(1,(a.t+=dt)/a.duration);
   const smooth=t*t*(3-2*t),ease=t*(2-t);
   b.x=a.x+(target.x-a.x)*ease;b.z=a.z+(target.z-a.z)*ease;
   b.y=a.y+(target.y-a.y)*smooth;b.h=a.h+diff(0,a.h)*smooth;
   b.bank*=.89;b.v=a.v*(1-t);
   if(t===1)arrive(s,b.target);
   return;
  }
  const a=diff(bearing(b,target),b.h);
  turn=clamp(a*2.1,-1.5,1.5);
  const cruise=b.cruise??Math.max(target.y+65,244);
  const y=target.y+Math.min(1,d/185)*(cruise-target.y);
  rise=clamp((y-b.y)*1.45,-34,36);
  speed=Math.min(max,d*.56+4)*Math.max(0,cos(a));
 }else{
  speed=k.y*max*(k.boost?1:.68);turn=-k.x*1.28;rise=25*k.up;
 }
 b.h=diff(b.h+turn*dt,0);b.bank+=(turn*.085-b.bank)*.09;
 b.v+=(speed-b.v)*.085;b.x-=sin(b.h)*b.v*dt;b.z-=cos(b.h)*b.v*dt;
 b.x=clamp(b.x,-2000,2000);b.z=clamp(b.z,-2000,2000);b.y=clamp(b.y+rise*dt,34,475);
 if(b.depart>=0&&distance(b,dock(islands[b.depart]))>54)b.depart=-1;
 for(const o of islands){
  const delta=distance(o,b)-o.r;
  if(delta<480){
   const dPier=distance(b,dock(o));
   const floor=Math.min(o.y+(o.biome==='frost'?64:52)-Math.max(0,delta-12)*.85,
     o.y+Math.max(0,dPier-1)*1.5);
   if(b.y<floor)b.y=floor;
   if(!b.auto&&b.depart!==o.id&&dPier<12&&Math.abs(b.y-o.y)<32)return arrive(s,o.id);
  }
 }
}
function walk(s,i,k){
 const p=s.players[i],ship=s.ship;
 p.work=Math.max(0,p.work-dt);
 if(ship.pilot===i)return;
 const r=clamp(hypot(k.x,k.y),0,1),deck=p.land<0;
 p.speed=r*(deck?4.1:p.glide?14:k.boost?10:6.3)*(p.boost>s.time?1.3:1);
 if(r>.02){
  const h=k.az-atan2(k.x,k.y)-(deck?ship.h:0);
  p.face=h;
  p.x-=sin(h)*p.speed*dt;p.z-=cos(h)*p.speed*dt;
  if(p.pose)cancel(p);
 }
 let floor=0;
 if(deck){
  p.x=clamp(p.x,-2.9,2.9);p.z=clamp(p.z,Math.abs(p.x)<1&&ship.docked>=0?-10:-7,7);
  if(p.z< -9.2&&ship.docked>=0)return leaveShip(s,i);
 }else{
  const o=islands[p.land];
  for(const b of buildings(o)){
   const x=p.x-o.x-b.x,z=p.z-o.z-b.z,d=hypot(x,z);
   if(d<b.r+.38){p.x+=x*(b.r+.38-d)/(d||1);p.z+=z*(b.r+.38-d)/(d||1);}
  }
  const d=distance(p,o);
  if(Math.abs(p.x-o.x)<3.15&&p.z>o.z+o.r-9){
   if(p.z>o.z+o.r+7&&ship.docked===o.id)return aboard(s,i);
   p.z=Math.min(o.z+o.r+7,p.z);
  }else if(d>o.r*.963){
   p.x=o.x+(p.x-o.x)*o.r*.963/d;p.z=o.z+(p.z-o.z)*o.r*.963/d;
  }
  floor=ground(o,p.x-o.x,p.z-o.z);
 }
 if(p.air){
  p.vy=Math.max(p.glide?-1.4:-22,p.vy-18*dt);p.y+=p.vy*dt;
  if(p.y<=floor&&p.vy<=0){p.y=floor;p.air=false;p.glide=false;p.vy=0;}
 }else p.y=floor;
 if(p.fish&&s.time>p.fish+1.9){cancel(p);notify(s,i,'鱼儿跑了，再试一次吧','error');}
 if(p.doing>=0&&distance(p,locations[p.doing])>7)cancel(p);
}
const still=neutral();
export function tick(s,inputs){
 s.time+=dt;s.clock=(s.clock+dt/40)%24;
 const b=s.ship;
 fly(s,b.pilot>=0&&s.online[b.pilot]?inputs[b.pilot]||still:still);
 const event=raceTick(s);
 if(event)notify(s,-1,event.text,event.fx);
 for(let i=0;i<2;i++)if(s.online[i])walk(s,i,inputs[i]||still);
 const weatherCycle=Math.floor(s.time/128)%8;
 s.weather=distance(b,islands[7])<370?3:[0,1,0,2,0,1,3,0][weatherCycle];
 if(s.time>100&&Math.floor(s.time/dt)%4500===0)s.whale=s.time;
}

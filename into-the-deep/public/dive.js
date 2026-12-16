// Seconds and world pixels. The same fixed step runs in Node and couch co-op.
export const stations=[
  {x:1660,y:574,name:'琥珀号残骸',sample:'失踪的航海日志'},
  {x:3500,y:258,name:'白烟海岭',sample:'鲸群迁徙坐标'},
  {x:5480,y:559,name:'月石遗迹',sample:'最后一段鲸歌'},
  {x:480,y:398,name:'回收舱',sample:'鲸歌档案'}
];
export const clamp=(x,l,r)=>Math.max(l,Math.min(r,x));
export const floor=x=>764+41*Math.cos(x/233)+26*Math.sin(x/97)-268*Math.exp(-(((x-3380)/415)**2))-210*Math.exp(-(((x-4600)/200)**2));
export function jelly(x,t){
  const i=x/190;
  return 427+146*Math.sin(t*.68+i)+(x>2900&&x<3800?-117:0);
}
export const hazards=[1050,2140,2810,3890,4560,4970];
export const radius=144;
export const lockTime=2.4;
export function make(){
  return {x:480,y:395,vx:0,vy:0,dir:1,t:0,stage:0,energy:100,echo:-20,
    surge:-20,hit:-20,found:false,work:0,shocks:0,won:false,keys:[0,0]};
}
export function view(s){return {...s,keys:s.keys.slice()};}
export function clear(s,i){s.keys[i]=0;}
export function input(s,i,m){
  if(s.won||!Number.isInteger(m)||m<0||m>(i?7:31))return false;
  const press=m&~s.keys[i];
  s.keys[i]=m;
  if(i===1){
    if((press&1)&&s.t-s.echo>=4&&s.energy>=14){
      s.energy-=14;
      s.echo=s.t;
      if(status(s).distance<=390)s.found=true;
    }
    if((press&4)&&s.t-s.surge>=5&&s.energy>=28){
      s.energy-=28;s.surge=s.t;
    }
  }
  return false;
}
export function status(s){
  const goal=stations[Math.min(3,s.stage)];
  const distance=Math.hypot(goal.x-s.x,goal.y-s.y);
  const speed=Math.hypot(s.vx,s.vy);
  return {goal,distance,speed,inZone:distance<=radius,steady:speed<=70,
    pulse:s.t-s.echo,boost:s.t-s.surge<2.75,shock:s.t-s.hit<.62};
}
export function tick(s){
  if(s.won)return;
  const dt=1/60;s.t+=dt;
  const [pilot,eng]=s.keys;
  const brake=pilot&16;
  const dx=Number(!!(pilot&2))-(pilot&1),dy=Number(!!(pilot&8))-Number(!!(pilot&4));
  const {boost,shock,pulse,distance,inZone,steady}=status(s);
  const arm=(eng&2)&&s.found&&inZone&&steady&&!shock&&s.energy>.01;
  const thrust=(boost?420:246)/Math.max(1,Math.hypot(dx,dy));
  if(dx&&!brake)s.dir=dx;
  if(!shock){
    // Deeper vents push the hull upward. Station keeping cancels the drift.
    const current=36*Math.sin(s.x*.008+s.t*.82)-Math.max(0,1-Math.abs(s.x-3360)/370)*63;
    s.vx+=((brake?0:dx*thrust)-s.vx)*(brake?.34:.107);
    s.vy+=((brake?0:dy*thrust*.83+current)-s.vy)*(brake?.34:.12);
  }
  s.x=clamp(s.x+s.vx*dt,134,5880);
  s.y=clamp(s.y+s.vy*dt,148,floor(s.x)-67);
  if(pulse<4&&distance<=390)s.found=true;
  for(const x of hazards){
    if(s.t-s.hit<2.8||pulse<2||boost)continue;
    const y=jelly(x,s.t);
    if(Math.hypot(x-s.x,y-s.y)<105){
      s.hit=s.t;s.shocks++;s.energy=Math.max(0,s.energy-21);
      s.vx=(s.x<x?-1:1)*122;s.vy=(s.y<y?-1:1)*89;
    }
  }
  s.energy=clamp(s.energy+dt*(arm?-6:boost?1:9),0,100);
  s.work=clamp(s.work+dt*(arm?1:-.48),0,lockTime);
  if(s.work>=lockTime){
    s.stage++;s.won=s.stage===4;
    s.work=0;s.found=false;s.echo=-20;
  }
}

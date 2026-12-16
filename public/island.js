// Simulation runs on both the local client and the authoritative room host.
export const sites = [
  [-2,-1,'营地'], [1.4,0.6,'火塘'], [1.3,8.6,'船坞'],
  [-8,-1.4,'钓点'], [8.5,1,'钓点'],
  [-5,3.2,0], [5,-2,0], [-3,-6,0], [6,4,0],
  [-5.8,-3.4,1],[3,-5.3,1],[-2.5,6,1],
  [-5.3,.1,2],[4.2,2,2],[.4,-6.8,2]
];
export const names=['木材','石块','棕叶','鲜鱼'];
export const tasks=['搭好帐篷','点燃篝火','烤鱼备粮','组装木筏','双人启航'];
export const need=[[4,0,2,0],[2,4,0,0],[0,0,0,2],[6,2,4,0],[0,0,0,0]];
export const station=[0,1,1,2,2];
export function radius(theta){
  return 9.65+.53*Math.cos(theta*3)+.48*Math.sin(theta*5)+.34*Math.cos(theta*7);
}
export function make(){
  return {time:0,stage:0,bag:[0,0,0,0],cool:sites.map(()=>0),won:false,
    people:[-1,1].map(x=>({x,z:3,keys:0,job:-1,done:0,notice:'',until:0,ready:false}))};
}
export function saved(s){
  const {time,stage,cool,bag}=s;
  return {time,stage,cool,bag,at:s.people.map(p=>[p.x,p.z])};
}
export function restore(v){
  const s=make(),valid=(xs,len,max)=>Array.isArray(xs)&&xs.length===len&&xs.every(n=>Number.isFinite(n)&&n>=0&&n<=max);
  if(!v||!valid(v.cool,sites.length,1e9)||!valid(v.bag,4,999)||!v.bag.every(Number.isInteger)||
     !valid([v.time],1,1e9)||!Number.isInteger(v.stage)||!need[v.stage]||!Array.isArray(v.at)||v.at.length!==2)return null;
  for(const [i,row] of v.at.entries()){
    if(!Array.isArray(row)||row.length!==2||!row.every(Number.isFinite)||Math.hypot(...row)>11)return null;
    [s.people[i].x,s.people[i].z]=row;
  }
  for(const key of ['time','stage','bag','cool'])s[key]=v[key];
  return s;
}
export const distance=(p,i)=>Math.hypot(p.x-sites[i][0],p.z-sites[i][1]);
export function near(s,p){
  let best=2.1,id=-1;
  sites.forEach((_,i)=>{
    if(i<3&&i!==station[s.stage]||s.cool[i]>s.time)return;
    const d=distance(p,i);
    if(d<best){best=d;id=i;}
  });
  return id;
}
export function missing(s){
  return need[s.stage].map((n,i)=>n>s.bag[i]?names[i]+' ×'+(n-s.bag[i]):'').filter(Boolean);
}
export const isFish=i=>i===3||i===4;
export function label(s,i){
  return i<0?'靠近目标':i<3?tasks[s.stage]:isFish(i)?'抛竿':'采集'+names[sites[i][2]];
}
function note(s,p,text){
  p.notice=text;p.until=s.time+1.65;
}
function finish(s,p){
  const i=p.job;
  p.job=-1;
  if(i<3){
    if(station[s.stage]!==i||missing(s).length)return;
    if(s.stage===4){
      p.ready=true;
      if(s.people.every(q=>q.ready))s.won=true;
      return;
    }
    need[s.stage].forEach((n,j)=>s.bag[j]-=n);
    note(s,p,tasks[s.stage]+' ✓');
    s.stage++;
  }else{
    const k=isFish(i)?3:sites[i][2],n=k===3?1:2;
    s.bag[k]=Math.min(999,s.bag[k]+n);
    s.cool[i]=s.time+(k===3?2.5:26);
    note(s,p,names[k]+' +'+n);
  }
}
function act(s,p){
  if(p.job>=0){
    if(isFish(p.job)&&s.time>=p.done)finish(s,p);
    return;
  }
  const id=near(s,p);
  if(id===-1)return note(s,p,'靠近发光的物件');
  if(id<3&&missing(s).length)return note(s,p,'还缺 '+missing(s).join(' '));
  if(s.stage!==4&&s.people.some(q=>q.job===id)||id>=3&&s.people.some(q=>q.job===id))return note(s,p,'搭档正在忙');
  p.notice='';p.job=id;
  p.done=s.time+(id<3?(s.stage===4?.25:1.5):isFish(id)?1.65+Math.sin(s.time*13)*.55:.85);
}
export function input(s,i,v){
  if(s.won)return;
  if(v==='use')act(s,s.people[i]);
  if(Number.isInteger(v)&&v>=0&&v<16)s.people[i].keys=v;
}
export function clear(s,i){s.people[i].keys=0;}
export function tick(s){
  if(s.won)return;
  s.time+=1/60;
  for(const p of s.people){
    const k=p.keys,dx=((k>>1)&1)-(k&1),dz=((k>>3)&1)-((k>>2)&1);
    if(dx||dz){
      const d=.075/Math.hypot(dx,dz);
      p.x+=dx*d;p.z+=dz*d;
      const fraction=Math.min(1,(radius(Math.atan2(p.z,p.x))-.48)/Math.hypot(p.x,p.z));
      p.x*=fraction;p.z*=fraction;
      if(p.ready&&distance(p,2)>2.1)p.ready=false;
    }
    if(p.job<0)continue;
    if(distance(p,p.job)>2.25){p.job=-1;note(s,p,'已离开');}
    else if(isFish(p.job)){
      if(s.time-p.done>1.65){p.job=-1;note(s,p,'鱼跑了，再试一次');}
    }else if(s.time>=p.done)finish(s,p);
  }
}

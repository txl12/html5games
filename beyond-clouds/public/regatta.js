// All coordinates are in the archipelago's world space (metres).
function course(id,name,island,description,radius,reward,color,points){
  const gates=points.map(([x,y,z],j)=>{
    const prev=points[j-1]||points[j],next=points[j+1]||points[j];
    const dx=next[0]-prev[0],dz=next[2]-prev[2],d=Math.hypot(dx,dz);
    return {x,y,z,nx:dx/d,nz:dz/d};
  });
  return {id,name,island,description,radius,reward,color,gates};
}

export const courses=[
  course(0,'风铃回旋',0,'沿风铃港外海绕行，熟悉升降与转向。',42,1,0xffab31,[
    [116,152,246],[279,161,128],[318,186,-87],[192,216,-272],
    [-32,223,-339],[-234,197,-225],[-306,171,4],[-195,157,211],[-16,152,307],
  ]),
  course(1,'琥珀信风',9,'从云帆工坊向东穿越金沙，再沿海风折返。',38,2,0xff7954,[
    [550,192,1002],[734,213,943],[846,226,758],[868,198,538],
    [977,169,298],[1198,183,207],[1391,217,320],[1445,243,570],
    [1353,259,811],[1141,230,964],[906,200,1034],[688,176,1105],
  ]),
  course(2,'鲸歌极光',2,'掠过白鲸脊，沿极昼礁的冰川挑战连续弯道。',34,3,0x65f3eb,[
    [232,286,-912],[7,302,-960],[-203,334,-1115],[-446,360,-1198],
    [-657,331,-1304],[-822,306,-1492],[-799,342,-1736],[-616,379,-1884],
    [-390,382,-1823],[-220,349,-1652],[3,331,-1534],[257,353,-1492],
    [499,377,-1455],[630,351,-1240],[558,324,-987],[392,299,-880],
  ]),
];

const message=(text,fx='click')=>({text,fx});
const fail=text=>message(text,'error');
const seconds=t=>t.toFixed(2)+' 秒';
export const assistBonus=13;

export function raceAction(s,i,m){
  const b=s.ship,r=s.race;
  if(!s.online[i]||!s.players[i]||s.players[i].land!==-1)return fail('回到船上再参加试炼');
  if(m?.op==='assist'){
    if(!r||b.pilot<0||!s.online[b.pilot])return fail('请先让搭档掌舵试飞');
    if(b.pilot===i)return fail('请让甲板上的搭档引导气流');
    if(r.wide||s.time<r.cool)return fail('正在收集下一阵风');
    r.wide=true;r.cool=s.time+12;
    return message('领航顺风 · 当前光环扩大 13 米','glide');
  }
  if(b.pilot!==i)return fail('请先掌舵，再选择试炼');
  if(m?.op==='cancel'){
    if(!r)return fail('当前没有进行中的试炼');
    s.race=null;
    return message('已结束试炼 · 保留历史纪录');
  }
  const c=Number.isInteger(m?.id)&&courses[m.id];
  if(m?.op!=='start'||!c)return fail('请选择一条航线');
  b.auto=false;b.berth=null;
  s.race={id:c.id,next:0,start:null,wide:false,cool:0};
  return message(c.name+' · 手动穿过首环开始计时','sail');
}

// A shallow cylinder allows a forgiving crossing in either direction. It
// stays far thinner than a gate radius, so flying around the rim won't count.
export function raceTick(s){
  const r=s.race,b=s.ship;
  if(!r)return;
  if(b.auto){
    s.race=null;
    return message('启用自动航行，已退出手动试炼');
  }
  if(b.pilot<0||!s.online[b.pilot]||b.docked>=0)return;
  const c=courses[r.id],g=c.gates[r.next];
  const dx=b.x-g.x,dz=b.z-g.z;
  if(Math.abs(dx*g.nx+dz*g.nz)>6||
    Math.hypot(dx*g.nz-dz*g.nx,b.y-g.y)>c.radius+(r.wide?assistBonus:0))return;
  r.next++;
  r.wide=false;
  if(r.next===1){
    r.start=s.time;
    return message('计时开始 · 依次穿过金色光环','bell');
  }
  if(r.next<c.gates.length)
    return message('穿环 '+r.next+' / '+c.gates.length+'　·　'+seconds(s.time-r.start),'pickup');
  const elapsed=Math.max(.01,Math.round((s.time-r.start)*100)/100);
  const best=s.raceBest??={},previous=best[c.id];
  let result='';
  if(!previous){
    s.bag[4]+=c.reward;
    result='首次完成　星砂 +'+c.reward;
  }else result=elapsed<previous?'新纪录！快了 '+seconds(previous-elapsed):'最佳 '+seconds(previous);
  best[c.id]=Math.min(elapsed,previous||Infinity);
  s.race=null;
  return message(c.name+'　'+seconds(elapsed)+'　·　'+result,'win');
}

export function raceHud(s,i){
  const r=s.race;
  if(!r)return null;
  const c=courses[r.id],g=c.gates[r.next];
  const dy=Math.round(g.y-s.ship.y);
  const elevation=Math.abs(dy)<10?'保持高度':(dy>0?'升高':'下降')+Math.abs(dy)+' m';
  const timer=r.start==null?'穿首环计时':seconds(Math.max(0,s.time-r.start));
  const remaining=Math.ceil(r.cool-s.time);
  const assist=i===s.ship.pilot||s.players[i]?.land!==-1?'':r.wide?'顺风生效':remaining>0?'顺风 '+remaining+'s':'引导顺风';
  return {
    target:{x:g.x,y:g.y,z:g.z},
    label:c.name+'　'+(r.next+1)+' / '+c.gates.length+'　·　'+elevation,
    status:timer+(r.wide?'　顺风':''),
    assist
  };
}

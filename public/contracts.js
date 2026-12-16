import {islands,locations,neighbors,resources} from './atlas.js';

// The book only sends an index and an operation. Targets, costs, quantities
// and payouts all come from this immutable catalogue on the authority.
function stage(k,kind,label,rule='visit',item){
  const o=neighbors[k].find(p=>p.kind===kind&&(item===undefined||p.item===item));
  if(!o)throw Error('Unknown location '+k+' / '+kind);
  return {island:k,site:o.id,rule,label};
}
const harvest=(k,item)=>stage(k,'gather','采集标记的'+['松木','星晶','','风铃草'][item],'harvest',item);
const letter=k=>stage(k,'letter','阅读漂流的信笺','letter');
const chest=k=>stage(k,'chest','打开失落的行李','chest');
const contract=(title,author,genre,text,reply,steps,reward,cost=null)=>({title,author,genre,text,reply,steps,reward,cost});
export const contracts=[
  contract('柜台下的秘密','杂货商 · 露露','贸易',
    '狐狸总把尾巴扫进颜料盘。我想在柜台底下钉一张小床，等它睡着，再把那撮蓝毛洗干净。请带三块松木来。',
    '床归了狐狸，颜料盘也归了狐狸。随信附上一块没被它染蓝的星晶。',
    [harvest(0,0),stage(0,'shop','把松木送到露露的杂货铺')],[1,1],[0,3]),
  contract('没有门牌的包裹','邮差 · 麦冬','邮路',
    '风铃旅店寄来一件毛衣。收件人只写了「雾里最高的那盏灯」。到旅店接件，再把它送往雾灯屿的旧信箱吧。',
    '灯塔上的老头穿上了毛衣，才发现两只袖口都绣着他小时候的小名。',
    [stage(0,'inn','到风铃旅店接取邮包'),stage(8,'letter','到信笺旁投递毛衣')],[3,1]),
  contract('樱花盐烤鱼','厨娘 · 桃子','垂钓',
    '春风吹过千樱台，连鱼鳞都带着花香。替我钓两尾云鲤，今晚风铃旅店给迟归的水手添一道菜。',
    '最后一份留给了打烊才进门的邮差。他一声不吭，连鱼骨头都摆成了一朵花。',
    [stage(1,'fish','成功钓起一对云鲤','fish'),stage(0,'inn','把云鲤送到风铃旅店')],[4,1],[2,2]),
  contract('一段没人走过的风','试飞员 · 约书亚','试飞',
    '新翼帆总在顺风时发抖。先关掉自动航行，亲手掌舵飞满三百六十米。再到工坊的旧信箱，把你们的航迹留给我。',
    '我看了你们的曲线，问题在我缝反的那一针。新的翼帆上，我画了你们的航迹。',
    [{island:9,site:-1,rule:'fly',label:'手动驾驶 360 米'},stage(9,'letter','到信笺旁交付航迹')],[1,2]),
  contract('半张藏宝图','寻宝人 · 小满','寻宝',
    '我把地图放在箱子里，又把箱子的位置画在地图上。幸好妹妹还记得，我们最后玩过的地方是琥珀沙洲和金羽岛。',
    '两半拼起来，红叉画在我们家门口。原来生日那天，爸爸把宝物埋在了鞋垫下。',
    [chest(5),chest(13)],[4,1]),
  contract('暴风中的三短一长','报务员 · 金线','急件',
    '风暴眼的信号断了，最后一封电报留在旧船坞。把它抄在航海日志里，带去白鲸脊的霜雪塔，让远方的家人听到。',
    '三短一长，原来是「平安」。冰层下的鲸也回了我们三短一长。',
    [letter(7),stage(2,'tower','到霜雪塔转交电报')],[0,2]),
  contract('给古树换一根弦','制琴师 · 荻','采集',
    '绿弦岛的古树一到傍晚就会唱歌，前几天却只剩一声叹息。去苔光林剪一把风铃草，再去老树下拣些松木给我。',
    '新弦一响，整片林子都在合奏。那声叹息，原来是一段很长的前奏。',
    [harvest(4,3),harvest(14,0)],[1,1],[3,1]),
  contract('灯火有约','守夜人 · 七禾','夜行',
    '今晚，星菇谷的小生灵第一次学认星星。请在夜里点亮船灯，把船停在星菇谷，再走到星灯塔旁。天色还早的话，去风铃旅店歇到傍晚。',
    '这群孩子非说船灯是颗会靠岸的星星。我想了很久，觉得它们说得对。',
    [{island:6,site:-1,rule:'light',label:'夜间开船灯停靠星菇谷'},stage(6,'tower','走到星灯塔旁')],[3,2]),
  contract('落日后的观测','观星学徒 · 阿纱','观星',
    '落日庭有人看到一颗倒着飞的流星。找来那张目击记录，等到夜色降临，在观星台旧信箱旁重新校准方向。',
    '那根发亮的线其实是回航的风筝。谢谢你们帮我找到今天最喜欢的星座。',
    [letter(10),stage(11,'letter','夜间到信笺旁观星','night')],[1,1]),
  contract('一小袋不化的雪','矿工 · 青砾','贸易',
    '极昼礁结出的星晶，握在手里像雪，却一点也不冷。带两颗到琥珀沙洲的信箱旁，让沙海里的孩子也摸一摸冬天。',
    '他们把星晶放在窗前。第一缕阳光照进来，屋里就下起了雪。',
    [harvest(12,1),stage(5,'letter','在信笺旁交付两颗星晶')],[3,2],[1,2]),
  contract('两枚不同的脚印','远足家 · 北贝','考察',
    '听说白鲸脊和千樱台各有一只旧行李箱，上面落着形状相同的脚印。你们去看看，说不定是一种会越冬的小兽。',
    '雪上的爪印、花瓣里的爪印都少了一个趾头。原来是露露那只蓝尾巴狐狸！',
    [chest(2),chest(1)],[0,2]),
  contract('归航的最后一页','海图师 · 阿岚','终章',
    '我的海图还空着一角。等四座风塔都亮起、天穹之门再次传来鲸歌，请回来告诉我，云的那一边是什么模样。',
    '我把纸折成了一艘船。留白的这一角，就是你们下一段旅程的起点。',
    [stage(3,'gate','在天穹之门唤醒天鲸','final'),stage(0,'guide','回到海图师阿岚身边')],[4,2])
];

export const amount=pair=>resources[pair[0]]+' ×'+pair[1];
const meter=r=>Math.min(360,Math.floor(r.meters||0));
export function objective(c,r){
  const step=c.steps[r?.step||0];
  if(!step)return {label:'打开委托簿结算',site:-1,island:-1};
  const label=step.rule==='fly'?'手动飞行 '+meter(r)+' / 360 米':step.label;
  return {...step,label};
}

function anchor(s,r){
  const b=s.ship;
  r.last={t:s.time,x:b.x,z:b.z,manual:b.pilot>=0&&!!s.online[b.pilot]&&!b.auto&&b.docked<0,
    fish:s.bag[2],bites:s.players.map(p=>p.fish)};
}
function begin(s,c,r){
  delete r.last;
  const step=c.steps[r.step];
  if(step?.rule==='harvest')r.since=s.harvest[step.site]||0;
  if(step?.rule==='fish'||step?.rule==='fly')anchor(s,r);
}
function reached(s,step,r){
  const {site,island,rule}=step,loc=locations[site],b=s.ship;
  const night=s.clock>=18||s.clock<6;
  const near=(p,i)=>s.online[i]&&p.land===island&&Math.hypot(p.x-loc.x,p.z-loc.z)<=6.6;
  switch(rule){
    case 'chest':return s.chests.includes(island);
    case 'letter':return s.letters.includes(island);
    case 'harvest':return (s.harvest[site]||0)>r.since;
    case 'light':return night&&s.lamps&&b.docked===island;
    case 'night':return night&&s.players.some(near);
    case 'final':return s.finished;
    case 'fish':{
      const last=r.last;anchor(s,r);
      // Catch notifications go to *both* people. Only the angler who reeled
      // in has a live bite transition from a timestamp to zero.
      return s.bag[2]>=last.fish+2&&s.players.some((p,i)=>near(p,i)&&p.fx==='fish'&&
        last.bites[i]>0&&s.time>=last.bites[i]&&s.time<=last.bites[i]+1.9&&!p.fish);
    }
    case 'fly':{
      const last=r.last;anchor(s,r);
      if(last.manual&&r.last.manual){
        const delta=Math.hypot(b.x-last.x,b.z-last.z);
        const dt=Math.max(0,s.time-last.t);
        r.meters=(r.meters||0)+Math.min(delta,dt*80);
      }
      return r.meters>=360;
    }
    default:return s.players.some(near);
  }
}

export function observeJobs(s){
  const jobs=s.jobs??={pin:-1,records:{}};
  for(const [id,r] of Object.entries(jobs.records)){
    const c=contracts[id];
    if(r.done||r.step>=c.steps.length)continue;
    if(reached(s,c.steps[r.step],r)){
      r.step++;
      begin(s,c,r);
    }
  }
}
export function tracked(s){
  if(!s.jobs)return null;
  const {pin,records}=s.jobs;
  const c=contracts[pin],r=records[pin];
  if(!c||!r||r.done)return null;
  if(r.step===c.steps.length){
    return {...c.steps.at(-1),label:'结算 · '+c.title};
  }
  const obj=objective(c,r);
  return {label:obj.label,island:obj.island,site:obj.site};
}
export function jobAction(s,i,m){
  if(!s.online[i]||!Number.isInteger(i)||!Number.isInteger(m?.id)||m.id<0||m.id>=contracts.length)return '委托不存在';
  observeJobs(s);
  const {id,op}=m,c=contracts[id],jobs=s.jobs,r=jobs.records[id];
  if(op==='take'){
    if(r)return '队伍已经接过这份委托';
    const active=jobs.records[id]={step:0,owner:i,done:false};
    begin(s,c,active);
    jobs.pin=id;
    observeJobs(s);
    return '已接取 · '+c.title;
  }
  if(!r||r.done)return '委托不在进行中';
  if(op==='track'){
    jobs.pin=jobs.pin===id?-1:id;
    return jobs.pin<0?'已取消追踪':'正在追踪 · '+c.title;
  }
  if(op!=='claim'||r.step!==c.steps.length)return '请先完成所有步骤';
  if(c.cost){
    const [item,count]=c.cost;
    if(s.bag[item]<count)return '交付需要 '+amount(c.cost);
    s.bag[item]-=count;
  }
  r.done=true;
  s.bag[c.reward[0]]+=c.reward[1];
  if(jobs.pin===id)jobs.pin=contracts.findIndex((_,j)=>jobs.records[j]&&!jobs.records[j].done);
  return '收到回信 · '+amount(c.reward);
}

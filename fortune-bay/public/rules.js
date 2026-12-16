// Fortune Bay. Serializable, deterministic game state shared by offline and online play.
import {hydrateMarket,stockValue,marketChoices,tradeStock,spinWheel,closeMarket,marketBot,companies} from './market.js';
export {companies,prizes,stockValue,tradeQty} from './market.js';
export const items=[
  {name:'引航灯',desc:'本回合两枚骰子都掷出 3，前进 6 格。'},
  {name:'防潮堤',desc:'抵消下一笔租金或税费，直至使用。'},
  {name:'包工队',desc:'下一次翻修只需付一半费用。'},
  {name:'揽客券',desc:'立即获得 100，另加每级地产 45 的分红。'}
];

const districts=[
  ['渔人湾','#159f99',['鱼市','帆巷','海螺街','渔灯埠','白鹭堤']],
  ['珊瑚岸','#ee6753',['贝壳滩','灯塔街','礁湖','星沙湾','琉璃滩']],
  ['柠檬园','#d6a126',['果园','花田','蜜糖坊','香橙里','绿茵坡']],
  ['蓝帆港','#4585d0',['船坞','帆港','水晶桥','风帆塔','铁锚栈']],
  ['蔷薇里','#da639a',['香水坊','玫瑰巷','花市','绸缎街','月桂庭']],
  ['橄榄岭','#64a447',['酒庄','风车坊','橄榄林','葡萄园','山泉谷']],
  ['紫罗庭','#8568c7',['剧院','艺廊','歌舞厅','画师街','雕塑园']],
  ['日冕湾','#ed802d',['钟楼','金穹顶','云宫','钻石街','王冠岛']]
];
const specials={
  0:['start','起航','#178f87','经过时领 1 张抽奖券和航运收入，460 加每级地产 35。'],
  8:['fair','市集','#ed9a42','收获一件随机道具和 70 集市收入。'],
  16:['bank','银行','#3372aa','获得 180 利息和每级地产 25 的红利。'],
  24:['festival','庆典','#d3556c','游行带来 240 收入和一件随机道具。'],
  3:['event','邮局','#7389b5','抽一封港湾来信，立即执行。'],
  6:['gift','宝箱','#b57bce','打开宝箱，领取随机道具。'],
  11:['event','来信','#7389b5','抽一封港湾来信，立即执行。'],
  14:['tax','关税','#c76055','缴纳关税 140，可用防潮堤抵消。'],
  19:['event','邮局','#7389b5','抽一封港湾来信，立即执行。'],
  22:['gift','宝箱','#b57bce','打开宝箱，领取随机道具。'],
  27:['event','来信','#7389b5','抽一封港湾来信，立即执行。'],
  30:['tax','港费','#c76055','缴纳港费 200，可用防潮堤抵消。']
};
const grandSpecials={
  0:specials[0],4:specials[3],
  7:['exchange','证交所','#218665','随机获赠一家公司的 2 股股票。'],
  10:specials[6],14:specials[8],18:specials[11],
  21:['expo','博览会','#c88e28','参展收入 120，每个已进驻的街区另加 45。'],
  24:specials[14],
  28:['bank','银行','#3372aa','经过时补给 320 加每级地产 20 和 1 张抽奖券。停留另领 180 加每级 25。'],
  32:specials[19],
  35:['raffle','券亭','#ce5965','获赠 2 张嘉年华抽奖券。'],
  38:specials[22],42:specials[24],46:specials[27],
  49:['works','工坊','#9369b2','免费翻修净值最高的未满级地产。没有合适地产时领取 160 补贴。'],
  52:specials[30]
};
function makeBoard(size,stops,positions){
 const length=size/4;
 return Array.from({length:size},(_,id)=>{
  if(stops[id]){
    const [kind,name,color,desc]=stops[id];
    return {id,kind,name,color,price:0,group:'',desc};
  }
  const side=positions.findIndex(row=>row.includes(id%length));
  const district=2*Math.floor(id/length)+side;
  const [group,color,names]=districts[district],j=positions[side].indexOf(id%length);
  const price=200+district*40+j*(size===56?10:20);
  return {id,kind:'land',name:names[j],color,price,group,desc:group+' · 集齐 '+positions[side].length+' 处可获得额外租金加成'};
 });
}
export const tiles=makeBoard(32,specials,[[1,2],[4,5,7]]);
export const grandTiles=makeBoard(56,grandSpecials,[[1,2,3,5,6],[8,9,11,12,13]]);
export const tilesFor=s=>s?.lots?.length===56?grandTiles:tiles;
const indexGroups=board=>board.map(t=>board.filter(b=>b.kind==='land'&&b.group===t.group).map(b=>b.id));
const blocks={32:indexGroups(tiles),56:indexGroups(grandTiles)};
const groupLots=(s,id)=>blocks[s.lots.length][id];
export function hydrate(s){
  if(!s)return s;
  // A saved board's geometry is defined by its deeds, independent of menu defaults.
  s.timed??=false;
  if(s.timed)s.remainingMs??=1200000;
  for(const p of s.players){p.restarts??=0;p.penalty??=0;}
  return hydrateMarket(s,tilesFor(s));
}
const zero=()=>({owner:-1,level:0});
const sum=(s,i,f)=>s.lots.reduce((v,l,id)=>l.owner===i?v+f(l,id):v,0);
const levels=(s,i)=>Math.min(s.timed?12:Infinity,sum(s,i,l=>l.level));
const building=(s,id,level)=>Math.round(tilesFor(s)[id].price*(level===1?.55:.8)/10)*10;
export function value(s,id){
  const l=s.lots[id];
  return l.level?tilesFor(s)[id].price+(l.level>=2?building(s,id,1):0)+(l.level>=3?building(s,id,2):0):0;
}
export const sellPrice=(s,id)=>Math.floor(value(s,id)*.7);
export const upgradeCost=(s,id)=>{
  const {owner,level}=s.lots[id];
  return owner<0||level>=3?0:building(s,id,level)*(s.players[owner].coupon?.5:1);
};
export const worth=(s,i)=>s.players[i].cash+sum(s,i,(_,id)=>value(s,id))+stockValue(s,i)-(s.players[i].penalty||0);
const count=(s,id,i)=>groupLots(s,id).reduce((n,k)=>n+Number(s.lots[k].owner===i),0);
export function rent(s,id){
  const {owner,level}=s.lots[id];
  const n=owner<0?1:count(s,id,owner);
  const factor=1+(n-1)*.25+(n===groupLots(s,id).length?.2:0);
  return Math.round(tilesFor(s)[id].price*[.24,.24,.53,.91][level]*factor);
}
const priceFor=(s,id)=>Math.ceil(value(s,id)*[1.25,1.35,1.45,1.55,1.65][count(s,id,s.turn)]/5)*5;
function random(s,n){
  let x=s._rng;
  x^=x<<13;x^=x>>>17;x^=x<<5;
  s._rng=x>>>0;
  return Math.floor(n*s._rng/4294967296);
}
function log(s,m){s.log.push(m);if(s.log.length>28)s.log.shift();}
function say(s,phase,title,message){Object.assign(s,{phase,title,message});}
function prepare(s){
  s.used={item:false,upgrade:false,offer:false,stock:false,spin:false};
  s.card=null;
  say(s,'roll','扬帆出发','掷出两枚骰子，沿海湾前进。掷骰前可使用道具或经营地产。');
}
export function create(players,{rounds=20,difficulty='normal',seed,mapSize=32,timed=false}={}){
  if(!Array.isArray(players)||players.length<1||players.length>6)throw RangeError('需要 1 至 6 位玩家');
  if(![12,20,32].includes(rounds))rounds=20;
  if(!['friendly','normal','expert'].includes(difficulty))difficulty='normal';
  const targets={friendly:[5000,9350,17700],normal:[6050,12200,25000],expert:[7100,15000,32000]};
  const timedTargets={friendly:32000,normal:55000,expert:85000};
  const board=mapSize===56?grandTiles:tiles;
  timed=timed===true;
  const goal=timed?timedTargets[difficulty]:targets[difficulty][[12,20,32].indexOf(rounds)];
  const s={_rng:((seed??Math.random()*4294967296)>>>0)||0x109b7a3,_deck:[],difficulty,inquiries:{},
    timed,
    turn:0,round:1,rounds,dice:[1,1],move:null,offer:null,debt:null,log:[],winner:-1,ranking:[],history:[players.map(()=>1800)],
    goal:players.length===1?goal:0,
    players:players.map(({name,bot},i)=>({name:String(name||'商人'+(i+1)).slice(0,16),bot:!!bot,pos:0,cash:1800,
      out:false,items:[0,2],shield:false,compass:false,coupon:false})),
    lots:board.map(zero)};
  log(s,s.goal?'独自远航 · 目标净值 '+s.goal:'金湾商会开市 · 每人本金 1800');
  prepare(s);return hydrate(s);
}
export const actor=s=>s.phase==='over'?-1:s.phase==='trade'?s.offer.to:s.turn;

// Choices are rebuilt on the authority. Fees and effects never come from a client.
export function choices(s){
  const tiles=tilesFor(s);
  const i=s.turn,p=s.players[i],id=p.pos,a=[];
  const add=(action,label,desc='',k)=>a.push(k===undefined?{a:action,label,desc}:{a:action,label,desc,k});
  if(s.phase==='roll'){
    add('roll',p.compass?'前进 6 格':'掷骰子',p.compass?'引航灯生效，两骰均为 3':'两枚骰子点数相加');
    if(!s.used.item)for(const k of new Set(p.items)){
      if((k===0&&p.compass)||(k===1&&p.shield)||(k===2&&p.coupon))continue;
      add('item',items[k].name,items[k].desc,k);
    }
    s.lots.forEach(({owner,level},k)=>{
      if(owner===i&&level<3&&!s.used.upgrade&&upgradeCost(s,k)<=p.cash)
        add('upgrade','翻修'+tiles[k].name,'升至 '+(level+1)+' 级 · 花费 '+upgradeCost(s,k),k);
      if(owner>=0&&owner!==i&&!s.used.offer&&priceFor(s,k)<=p.cash)
        add('offer','收购'+tiles[k].name,'向'+s.players[owner].name+'出价 '+priceFor(s,k),k);
    });
  }
  if(s.phase==='roll'||s.phase==='debt'){
    marketChoices(s,add);
    s.lots.forEach(({owner},k)=>{
      if(owner===i)add('sell','出售'+tiles[k].name,'收回 '+sellPrice(s,k)+' · 归还商会',k);
    });
    if(!a.length){
      if(s.timed)add('bankrupt','重整再出发','清偿剩余现金，补充周转金 600，累计净值扣减 600');
      else add('bankrupt','确认破产','清偿剩余现金并离场');
    }
  }
  if(s.phase==='trade'){
    add('accept','接受报价','转让地产，获得 '+s.offer.price);
    add('reject','保留地产','谢绝本次出价');
  }
  if(s.phase==='buy'){
    if(tiles[id].price<=p.cash)add('buy','买下地产','支付 '+tiles[id].price);
    add('skip','放弃购买','保留现金');
  }
  if(s.phase==='end')add('end','结束回合',s.goal?'游客收入 +'+levels(s,i)*20:'交给下一位商人');
  return a;
}
const lastRound=s=>s.timed?s.remainingMs<=0:s.round>=s.rounds;
function settle(s){
  closeMarket(s,tilesFor(s),random,log);
  s.history?.push(s.players.map((_,i)=>worth(s,i)));
}
function finish(s){
  settle(s);
  s.ranking=s.players.map((_,i)=>i).sort((a,b)=>Number(s.players[a].out)-Number(s.players[b].out)||
    worth(s,b)-worth(s,a)||s.players[b].cash-s.players[a].cash||a-b);
  const best=s.ranking[0],won=!s.players[best].out&&(!s.goal||worth(s,best)>=s.goal);
  s.winner=won?best:-1;
  say(s,'over',s.goal?(won?'挑战成功':'挑战结束'):'商会结算',
    s.goal?'最终净值 '+worth(s,0)+' / '+s.goal:s.players[best].name+' 以净值 '+worth(s,best)+' 荣登榜首');
  log(s,s.message);
}
function advance(s){
  if(s.goal&&!s.players[0].out){
    const reward=20*levels(s,0);
    s.players[0].cash+=reward;if(reward)log(s,'游客收入 +'+reward);
  }
  const n=s.players.length,active=s.players.filter(p=>!p.out).length;
  if(!active||(!s.timed&&n>1&&active===1))return finish(s);
  let k=s.turn;
  do{
    if(++k===n){
      if(lastRound(s))return finish(s);
      settle(s);
      s.round++;k=0;
    }
  }while(s.players[k].out);
  s.turn=k;prepare(s);
}
function gift(s){
  const p=s.players[s.turn];
  if(p.items.length>=5){p.cash+=120;return '道具已满，折现 120';}
  const k=random(s,items.length);p.items.push(k);return '获得'+items[k].name;
}
function end(s,title,message){
  say(s,'end',title,message);log(s,s.players[s.turn].name+' · '+title+' · '+message);
}
function pay(s,to,amount,reason){
  const p=s.players[s.turn];
  if(p.shield&&reason!=='暴雨抢修'){
    p.shield=false;return end(s,'防潮堤生效','免付'+reason+' '+amount);
  }
  if(p.cash<amount){
    s.debt={to,amount,reason};
    return say(s,'debt','资金缺口 '+(amount-p.cash),reason+' '+amount+'，卖出股票或地产偿付，无法清偿时'+(s.timed?'可重整。':'破产。'));
  }
  p.cash-=amount;if(to>=0)s.players[to].cash+=amount;
  s.debt=null;
  end(s,reason,(to<0?'缴纳 ':'向'+s.players[to].name+'支付 ')+amount);
}
function event(s){
  const i=s.turn,p=s.players[i];
  if(!s._deck.length)s._deck=Array.from({length:8},(_,k)=>k);
  const k=s._deck.splice(random(s,s._deck.length),1)[0];
  const gains=[260,90+45*levels(s,i),0,0,180,0,0,330];
  const names=['捕捞丰年','酒店旺季','旅人赠礼','暴雨抢修','古董拍卖','船厂招待','收藏家','邮轮靠岸'];
  let text='收入 +'+gains[k];
  if(k===2||k===6)text=gift(s);
  if(k===5){p.coupon=true;text='下一次翻修半价';}
  if(k===3)text='抢修码头，支付 160';
  s.card={name:names[k],text};
  if(k===3)return pay(s,-1,160,names[k]);
  p.cash+=gains[k];end(s,names[k],text);
}
function roll(s){
  const tiles=tilesFor(s);
  const i=s.turn,p=s.players[i],from=p.pos;
  const dice=s.dice=p.compass?[3,3]:[1+random(s,6),1+random(s,6)];
  p.compass=false;
  const steps=dice[0]+dice[1],to=p.pos=(from+steps)%tiles.length;
  s.move={id:(s.move?.id||0)+1,i,from,to,steps,dice};
  const tile=tiles[to],lot=s.lots[to];
  log(s,p.name+' 掷出 '+dice.join(' + ')+' → '+tile.name);
  if(to<from){
    const income=460+levels(s,i)*35;
    p.cash+=income;p.tickets++;
    log(s,p.name+' 航运收入 +'+income+' · 抽奖券 +1');
    if(!to)return end(s,'抵达起航港','航运收入 +'+income+' · 抽奖券 +1');
  }
  if(tiles===grandTiles&&from<28&&to>=28){
    const supply=320+levels(s,i)*20;
    p.cash+=supply;p.tickets++;
    log(s,p.name+' 半程补给 +'+supply+' · 抽奖券 +1');
  }
  switch(tile.kind){
    case 'exchange':{
      const j=random(s,companies.length);
      p.stocks[j].qty+=2;
      return end(s,'证交所赠股',companies[j].name+' +2 股');
    }
    case 'expo':{
      const groups=new Set(tiles.filter(t=>s.lots[t.id].owner===i).map(t=>t.group));
      const revenue=120+groups.size*45;
      p.cash+=revenue;
      return end(s,'博览会','进驻 '+groups.size+' 个街区，参展收入 +'+revenue);
    }
    case 'raffle':
      p.tickets+=2;return end(s,'海滨券亭','抽奖券 +2');
    case 'works':{
      const best=tiles.filter(t=>s.lots[t.id].owner===i&&s.lots[t.id].level<3)
        .sort((a,b)=>value(s,b.id)-value(s,a.id))[0];
      if(!best){p.cash+=160;return end(s,'工坊补贴','没有可翻修的地产，补贴 +160');}
      const upgraded=s.lots[best.id];
      upgraded.level++;
      return end(s,'工坊翻修',best.name+' 免费升至 '+upgraded.level+' 级');
    }
    case 'event':return event(s);
    case 'gift':return end(s,'打开宝箱',gift(s));
    case 'tax':return pay(s,-1,tile.name==='关税'?140:200,tile.name);
    case 'fair':p.cash+=70;return end(s,'市集开张','收入 +70，'+gift(s));
    case 'festival':p.cash+=240;return end(s,'花车巡游','收入 +240，'+gift(s));
    case 'bank':{
      const interest=180+levels(s,i)*25;
      p.cash+=interest;return end(s,'银行分红','利息与分红 +'+interest);
    }
    case 'land':
      if(lot.owner<0){
        if(p.cash<tile.price)return end(s,tile.name,'售价 '+tile.price+'，现金不足，暂未购入。');
        return say(s,'buy',tile.name,'售价 '+tile.price+' · 基础租金 '+rent(s,to)+' · '+tile.group);
      }
      if(lot.owner===i){
        const income=rent(s,to);
        p.cash+=income;return end(s,'巡视'+tile.name,'收取营业额 +'+income);
      }
      return pay(s,lot.owner,rent(s,to),tile.name+'租金');
  }
}
export function apply(s,i,m){
  if(!m||actor(s)!==i||i<0||!choices(s).some(c=>c.a===m.a&&c.k===m.k))return false;
  const tiles=tilesFor(s);
  const {a,k}=m,p=s.players[i],lot=s.lots[k];
  switch(a){
    case 'spin':
      s.message=spinWheel(s,random);
      log(s,p.name+' 嘉年华 · '+s.message);
      break;
    case 'invest':case 'divest':
      s.message=tradeStock(s,a,k);
      log(s,p.name+' · '+s.message);
      if(s.debt){const {to,amount,reason}=s.debt;pay(s,to,amount,reason);}
      break;
    case 'roll':roll(s);break;
    case 'buy':
      p.cash-=tiles[p.pos].price;s.lots[p.pos]={owner:i,level:1};
      log(s,p.name+' 买下'+tiles[p.pos].name+' −'+tiles[p.pos].price);advance(s);break;
    case 'skip':case 'end':advance(s);break;
    case 'item':
      p.items.splice(p.items.indexOf(k),1);s.used.item=true;
      if(k===0)p.compass=true;
      if(k===1)p.shield=true;
      if(k===2)p.coupon=true;
      if(k===3)p.cash+=100+45*levels(s,i);
      s.message=k===3?'分红 +'+(100+45*levels(s,i)):items[k].desc;
      log(s,p.name+' 使用'+items[k].name+' · '+s.message);break;
    case 'upgrade':
      p.cash-=upgradeCost(s,k);lot.level++;p.coupon=false;s.used.upgrade=true;
      s.message=tiles[k].name+' 升至 '+lot.level+' 级，租金 '+rent(s,k);
      log(s,p.name+' · '+s.message);break;
    case 'sell':{
      const price=sellPrice(s,k);p.cash+=price;s.lots[k]=zero();
      s.message='出售'+tiles[k].name+' +'+price;log(s,p.name+' · '+s.message);
      if(s.debt){const {to,amount,reason}=s.debt;pay(s,to,amount,reason);}
      break;
    }
    case 'offer':{
      const price=priceFor(s,k);
      s.inquiries[i+'-'+k]=s.round;
      s.offer={from:i,to:lot.owner,id:k,price};s.used.offer=true;
      say(s,'trade','收购提议',p.name+' 出价 '+price+' 收购你的'+tiles[k].name+'，净值 '+value(s,k)+'。');
      log(s,s.message);break;
    }
    case 'accept':case 'reject':{
      const {from,id,price}=s.offer;
      if(a==='accept'){
        s.players[from].cash-=price;p.cash+=price;s.lots[id].owner=from;
      }
      s.offer=null;
      say(s,'roll','继续经营',p.name+(a==='accept'?' 同意转让':' 拒绝出售')+tiles[id].name+'。');
      log(s,s.message);break;
    }
    case 'bankrupt':
      if(s.debt.to>=0)s.players[s.debt.to].cash+=p.cash;
      p.cash=0;s.debt=null;
      if(s.timed){
        // Only the debtor's remaining cash goes to the creditor. The restart
        // allowance is entirely offset in net worth, even after another reset.
        p.restarts++;p.cash=600;p.penalty+=600;
        log(s,p.name+' 重整再出发 · 周转金 +600，净值扣减 600');
      }else{
        p.out=true;
        log(s,p.name+' 破产离场');
      }
      advance(s);break;
  }
  return true;
}

// Each AI decision consumes at most one action. No retries, no hidden dice access.
export function botMove(s){
  const i=actor(s);if(i<0)return null;
  const tiles=tilesFor(s);
  const opts=choices(s),find=(a,k)=>opts.find(c=>c.a===a&&(k===undefined||c.k===k));
  const p=s.players[i],easy=s.difficulty==='friendly',hard=s.difficulty==='expert';
  const reserve=s.goal?90:easy?440:hard?200:280;
  const final=lastRound(s),late=s.timed?s.remainingMs<=90000:s.round>=s.rounds-5;
  if(s.phase==='trade'){
    const {id,price,from}=s.offer;
    const single=count(s,id,i)===1;
    const premium=price>=value(s,id)*1.45&&count(s,id,from)<groupLots(s,id).length-1;
    return p.cash<220||final||single&&(!hard||late||premium)?find('accept'):find('reject');
  }
  if(s.phase==='buy'){
    return find('buy')&&(p.cash-tiles[p.pos].price>=reserve||hard&&count(s,p.pos,i)>0||s.goal)?find('buy'):find('skip');
  }
  if(s.phase==='debt'){
    return marketBot(s,opts,reserve)||opts.sort((a,b)=>rent(s,a.k)-rent(s,b.k))[0];
  }
  if(s.phase==='roll'){
    if(find('spin'))return find('spin');
    if(find('item',3))return find('item',3);
    if(find('item',1))return find('item',1);
    const dest=(p.pos+6)%tiles.length,d=s.lots[dest];
    if(find('item',0)&&(d.owner===i||['bank','festival','works','expo','exchange','raffle'].includes(tiles[dest].kind)||hard&&d.owner<0&&count(s,dest,i)>0))
      return find('item',0);
    if(find('item',2)&&levels(s,i))return find('item',2);
    const best=opts.filter(c=>c.a==='upgrade'&&(p.cash-upgradeCost(s,c.k)>=reserve||s.goal))
      .sort((a,b)=>count(s,b.k,i)-count(s,a.k,i)||rent(s,b.k)-rent(s,a.k))[0];
    const extended=s.timed&&s.players.length>1;
    const buildNow=extended?(hard?(s.round+i)%3!==0:(s.round+i)%(easy?3:2)===0):!easy||s.round%2===0;
    if(best&&buildNow)return best;
    if(!easy&&!final&&(s.timed?s.remainingMs>45000:s.round<s.rounds-2)&&(s.round+i)%(s.timed?6:3)===0){
      const candidates=opts.filter(c=>c.a==='offer'&&count(s,c.k,i)>=Math.min(2,groupLots(s,c.k).length-1)&&p.cash-priceFor(s,c.k)>reserve&&
        (!s.timed||count(s,c.k,s.lots[c.k].owner)===1||s.players[s.lots[c.k].owner].cash<220)&&
        (!s.inquiries[i+'-'+c.k]||s.round-s.inquiries[i+'-'+c.k]>=(s.timed?18:9)));
      const deal=candidates.sort((a,b)=>count(s,b.k,i)-count(s,a.k,i)||rent(s,b.k)-rent(s,a.k))[0];
      if(deal)return deal;
    }
    return marketBot(s,opts,reserve)||find('roll');
  }
  return opts[0];
}

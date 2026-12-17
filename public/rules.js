// Fortune Bay. Serializable, deterministic game state shared by offline and online play.
import {hydrateMarket,stockValue,marketChoices,tradeStock,spinWheel,closeMarket,marketBot,companiesFor,validOrder} from './market.js';
import {buildAtlas} from './atlas.js';
import {actionCards,targets,playTarget,previewMove,planCard} from './maneuvers.js';
export {previewMove};
import {currentRevision,opening,limits,coins,target,robberyMin,robberyMax,jailed} from './economy.js';
export {companies,companiesFor,prizes,stockValue,tradeQty,orderKey,orderCompany,validOrder} from './market.js';
export const items=[
  {name:'引航灯',price:1000,desc:'本回合两枚骰子都掷出 3，前进 6 格。'},
  {name:'防潮堤',price:2000,desc:'抵消下一笔租金或税费，直至使用。'},
  {name:'包工队',price:1600,desc:'下一次翻修只需付一半费用。'},
  {name:'揽客券',price:2000,rewardOnly:true,desc:'立即获得 100，另加每级地产 45 的分红。'},
  {name:'保镖卡',price:2200,protects:'robbery',desc:'自动挡住一次打劫或抢夺，打劫时也无需住院。'},
  {name:'保释卡',price:1800,protects:'jail',desc:'停在监狱时自动消耗一张，免于监禁，照常收取收益。'},
  ...actionCards
];
export const itemResale=k=>items[k].price/2;
export const ticketResale=500;

export const itemDetails=(s,k)=>k===6&&s.players.length===1?'在前方 1～12 格设置路障，自己经过时停下并触发落点。':k===3&&s.revision===currentRevision?'立即获得 1,000，另加每级地产 450 的分红。':items[k].desc;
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
export const tilesFor=s=>s?.map??(s?.lots?.length===56?grandTiles:tiles);
// Each generated map is immutable during play. A restored game gets a fresh
// index for its own board, without putting derived data in the save file.
const districtsByBoard=new WeakMap();
function groupLots(s,id){
  const board=tilesFor(s);
  let index=districtsByBoard.get(board);
  if(!index){
    index=new Map();
    for(const t of board)if(t.kind==='land'){
      if(!index.has(t.group))index.set(t.group,[]);
      index.get(t.group).push(t.id);
    }
    districtsByBoard.set(board,index);
  }
  return index.get(board[id].group)??[];
}
const canSpend=(s,p,cost)=>p.cash>=cost&&(s.edition!==3||p.cash-cost>s.floor);

export function hydrate(s){
  if(!s)return s;
  // A saved board's geometry is defined by its deeds, independent of menu defaults.
  s.timed??=false;
  if(s.timed)s.remainingMs??=1200000;
  if(s.charter)s.blocks??=[];
  for(const p of s.players){p.restarts??=0;p.penalty??=0;}
  return hydrateMarket(s,tilesFor(s));
}
const zero=()=>({owner:-1,level:0});
const sum=(s,i,f)=>s.lots.reduce((v,l,id)=>l.owner===i?v+f(l,id):v,0);
const levels=(s,i)=>Math.min(s.timed||s.survival?12:Infinity,sum(s,i,l=>l.level));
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
export function rent(s,id,previewLevel){
  const {owner,level}=s.lots[id];
  if(previewLevel==null&&jailed(s,s.players[owner]))return 0;
  const n=owner<0?1:count(s,id,owner);
  const factor=1+(n-1)*.25+(n===groupLots(s,id).length?.2:0);
  return Math.round(tilesFor(s)[id].price*[.24,.24,.53,.91][previewLevel??level]*factor);
}
const priceFor=(s,id)=>Math.ceil(value(s,id)*(125+10*count(s,id,s.turn))/500)*5;
// Scramble nearby seeds before the first draw. A fixed movement item may
// make a robbery the first random result of the entire session.
function turnSeed(x){
  x=Math.imul(x^(x>>>16),0x7feb352d);
  x=Math.imul(x^(x>>>15),0x846ca68b);
  return (x^(x>>>16))>>>0;
}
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
export function create(players,{rounds=20,difficulty='normal',seed,mapSize,timed=false,edition,revision,floor,ceiling,survival}={}){
  if(!Array.isArray(players)||players.length<1||players.length>6)throw RangeError('需要 1 至 6 位玩家');
  if(![12,20,32].includes(rounds))rounds=20;
  if(!['friendly','normal','expert'].includes(difficulty))difficulty='normal';
  const targets={friendly:[5000,9350,17700],normal:[6050,12200,25000],expert:[7100,15000,32000]};
  const timedTargets={friendly:32000,normal:55000,expert:85000};
  const rng=((seed??Math.random()*4294967296)>>>0)||0x109b7a3;
  const settings=limits({revision:edition===3?revision:undefined,floor,ceiling});
  const initial=settings.revision===currentRevision?opening:1800;
  const board=edition===3?buildAtlas([32,56,64].includes(mapSize)?mapSize:64,rng,settings.revision):mapSize===56?grandTiles:tiles;
  survival=edition===3&&survival===true;
  timed=!survival&&timed===true;
  const goal=survival?settings.ceiling:target(settings,timed?timedTargets[difficulty]:targets[difficulty][[12,20,32].indexOf(rounds)]);
  const s={_rng:settings.revision===currentRevision?turnSeed(rng):rng,_deck:[],difficulty,inquiries:{},
    timed,
    turn:0,round:1,rounds,dice:[1,1],move:null,offer:null,debt:null,log:[],winner:-1,ranking:[],history:[players.map(()=>initial)],
    goal:players.length===1?goal:0,
    players:players.map(({name,bot},i)=>({name:String(name||'商人'+(i+1)).slice(0,16),bot:!!bot,pos:0,cash:initial,
      out:false,items:[0,2],shield:false,compass:false,coupon:false})),
    lots:board.map(zero)};
  if(edition===3){
    Object.assign(s,{edition,map:board,survival,...settings});
    // Keep the rules and history units of already-started revision 4 saves.
    if(settings.revision===currentRevision)Object.assign(s,{droppedGold:0,charter:true});
    s.players.forEach((p,i)=>Object.assign(p,{
      model:[0,1,2,3,4,5].includes(players[i].model)?players[i].model:i,direction:1,skip:0,status:'',interestPaid:0,lastPort:-1
    }));
  }
  log(s,s.goal?'独自远航 · '+(s.charter&&!survival?'目标现金 ':'目标净值 ')+s.goal:'金湾商会开市 · 每人本金 '+initial);
  prepare(s);return hydrate(s);
}
export const actor=s=>s.phase==='over'?-1:s.phase==='trade'?s.offer.to:s.turn;

// Choices are rebuilt on the authority. Fees and effects never come from a client.
export function choices(s){
  const tiles=tilesFor(s);
  const i=s.turn,p=s.players[i],id=p.pos,a=[];
  const add=(action,label,desc='',k)=>a.push(k===undefined?{a:action,label,desc}:{a:action,label,desc,k});
  if(s.phase==='roll'){
    const locked=p.remote||Number(p.compass)*6;
    const trip=locked?previewMove(s,i,locked):null;
    add('roll',p.remote?'遥控 '+p.remote+' 点':p.compass?'前进 6 格':'掷骰子',trip?'前进 '+trip.steps+' 格'+(trip.barrier?' · 遇路障停下':''):'两枚骰子点数相加');
    if(s.charter){
      for(const k of new Set(p.items))
        add('sellItem','卖出'+items[k].name,'按标价的一半卖出一件，收回 '+itemResale(k)+' 金币。',k);
      if(!s.used.shop&&p.items.length<5)items.forEach((card,k)=>{
        if(!card.rewardOnly&&(!card.duel||s.players.length>1)&&canSpend(s,p,card.price))
          add('buyItem','购买'+card.name,'支付 '+card.price+' 金币。'+itemDetails(s,k),k);
      });
    }
    if(!s.used.item)for(const k of new Set(p.items)){
      if(k>=6){
        if(s.charter)a.push(...targets(s,i,k));
        continue;
      }
      if(items[k].protects||(k===0&&locked)||(k===1&&p.shield)||(k===2&&p.coupon))continue;
      add('item',items[k].name,itemDetails(s,k),k);
    }
    s.lots.forEach(({owner,level},k)=>{
      if(owner===i&&level<3&&!s.used.upgrade&&canSpend(s,p,upgradeCost(s,k)))
        add('upgrade','翻修'+tiles[k].name,'升至 '+(level+1)+' 级 · 花费 '+upgradeCost(s,k),k);
      if(owner>=0&&owner!==i&&!jailed(s,s.players[owner])&&!s.used.offer&&canSpend(s,p,priceFor(s,k)))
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
    const {from,id,price}=s.offer;
    if(s.edition!==3||(!s.players[from].out&&s.lots[id].owner===s.offer.to&&!jailed(s,s.players[s.offer.to])&&price===priceFor(s,id)&&canSpend(s,s.players[from],price)))
      add('accept','接受报价','转让地产，获得 '+price);
    add('reject','保留地产','谢绝本次出价');
  }
  if(s.phase==='buy'){
    if(canSpend(s,p,tiles[id].price))add('buy','买下地产','支付 '+tiles[id].price);
    add('skip','放弃购买','保留现金');
  }
  if(s.phase==='end')add('end','结束回合',jailed(s,p)?'服刑期间暂停收益':s.goal?'游客收入 +'+coins(s,levels(s,i)*20):'交给下一位商人');
  return a;
}
const lastRound=s=>!s.survival&&(s.timed?s.remainingMs<=0:s.round>=s.rounds);
function checkBalance(s,i){
  const p=s.players[i];
  if(p.out||p.cash>s.floor)return;
  p.out=true;
  p.status='破产';p.skip=0;
  if(s.charter){s.blocks=s.blocks.filter(b=>b.owner!==i);delete p.remote;}
  // The bank takes the collateral. Keep the actual closing balance visible.
  s.lots.forEach((l,id)=>{if(l.owner===i)s.lots[id]=zero();});
  for(const h of p.stocks){h.qty=0;h.cost=0;}
  p.items=[];p.tickets=0;p.shield=p.coupon=p.compass=false;
  log(s,p.name+' 余额 '+p.cash+'，触及破产线 '+s.floor+'，资产清盘离场');
}
export const score=(s,i)=>s.charter?s.players[i].cash:worth(s,i);
export const rankOrder=s=>s.players.map((_,i)=>i).sort((a,b)=>
  Number(s.players[a].out)-Number(s.players[b].out)||score(s,b)-score(s,a)||
  s.players[b].cash-s.players[a].cash||a-b);
const record=s=>s.history?.push(s.players.map((_,i)=>score(s,i)));
function settle(s){
  closeMarket(s,tilesFor(s),random,log);
  if(s.edition===3)s.players.forEach((p,i)=>{
    if(p.out||p.cash>=0)return;
    const fee=Math.ceil(-p.cash*3/100);
    p.interestPaid+=fee;p.cash-=fee;
    log(s,p.name+' 透支利息 −'+fee+' · 余额 '+p.cash);
    checkBalance(s,i);
  });
  record(s);
}
// Price every holding at the same instant, then release the deeds. Closing
// prices already include any dividend adjustment for this completed round.
function liquidate(s){
  s.liquidation=s.players.map((p,i)=>{
    const cash=p.cash,land=sum(s,i,(_,id)=>sellPrice(s,id)),stock=stockValue(s,i);
    const goods=p.items.reduce((total,k)=>total+itemResale(k),0),tickets=p.tickets*ticketResale;
    const total=cash+land+stock+goods+tickets;
    p.realized+=stock-p.stocks.reduce((v,h)=>v+h.cost,0);
    for(const h of p.stocks){h.qty=0;h.cost=0;}
    p.cash=total;p.items=[];p.tickets=0;
    p.shield=p.coupon=p.compass=false;
    return {cash,land,stock,goods,tickets,total};
  });
  s.lots=s.lots.map(zero);s.blocks=[];
  if(s.history?.length)s.history[s.history.length-1]=s.players.map(p=>p.cash);
  log(s,'终局变现 · 股票按收盘价，地产按市值七折，道具按半价，余券每张 '+ticketResale);
}
function finish(s){
  if(s.phase==='over')return;
  if(s.charter&&!s.survival)liquidate(s);
  s.ranking=rankOrder(s);
  // In survival a wealth target is an independent victory condition.
  // Cash order still determines the leaderboard and breaks simultaneous ties.
  const reached=s.charter&&s.survival?s.ranking.find(i=>!s.players[i].out&&worth(s,i)>=s.ceiling):undefined;
  const best=reached??s.ranking[0],byCash=s.charter&&!s.survival;
  const amount=byCash?s.players[best].cash:worth(s,best),unit=byCash?'现金':'净值';
  const won=!s.players[best].out&&(!s.goal||amount>=s.goal);
  s.winner=won?best:-1;
  const victory=s.survival&&s.charter?
    s.players[best].name+(reached===undefined?' 成为最后的幸存者':' 以净值 '+amount+' 达到获胜线'):
    s.players[best].name+' 以'+unit+' '+amount+' 荣登榜首';
  say(s,'over',s.goal?(won?'挑战成功':'挑战结束'):'商会结算',
    s.goal?'最终'+unit+' '+amount+' / '+s.goal:won?victory:'所有商人均已破产，本局无人获胜');
  log(s,s.message);
}
// A mid-turn victory freezes the winning valuation. Closing the exchange here
// would charge an incomplete round of interest and could undo a winning move.
function decided(s,closed=false){
  if(s.edition!==3)return false;
  const active=s.players.filter(p=>!p.out).length;
  if(active>(s.players.length>1?1:0)&&
    !(s.survival&&s.players.some((p,i)=>!p.out&&worth(s,i)>=s.ceiling)))return false;
  if(!closed)record(s);
  finish(s);
  return true;
}
function advance(s){
  if(s.goal&&!s.players[0].out&&!jailed(s,s.players[0])){
    const reward=coins(s,20*levels(s,0));
    s.players[0].cash+=reward;if(reward)log(s,'游客收入 +'+reward);
  }
  if(decided(s))return;
  const n=s.players.length,active=s.players.filter(p=>!p.out).length;
  if(!active||(!s.timed&&n>1&&active===1)){settle(s);return finish(s);}
  let k=s.turn;
  // Every skip is consumed on its owner's scheduled turn. A full round of
  // absences still closes the market and accrues interest exactly once.
  for(;;){
    if(++k===n){
      settle(s);
      if(lastRound(s))return finish(s);
      if(decided(s,true))return;
      s.round++;k=0;
    }
    const p=s.players[k];
    if(p.out)continue;
    if(p.skip>0){
      log(s,p.name+' '+p.status+'，跳过第 '+s.round+' 轮行动');
      if(!--p.skip&&!jailed(s,p))p.status='';
      continue;
    }
    if(jailed(s,p)){p.status='';log(s,p.name+' 刑满释放，恢复收益');}
    s.turn=k;prepare(s);return;
  }
}
function gift(s){
  const p=s.players[s.turn];
  if(p.items.length>=5){p.cash+=coins(s,120);return '道具已满，折现 '+coins(s,120);}
  const deck=s.charter?items.map((_,k)=>k).filter(k=>s.players.length>1||!items[k].duel):[0,1,2,3];
  const k=deck[random(s,deck.length)];p.items.push(k);return '获得'+items[k].name;
}
function end(s,title,message){
  say(s,'end',title,message);log(s,s.players[s.turn].name+' · '+title+' · '+message);
}
function pay(s,to,amount,reason){
  const p=s.players[s.turn];
  if(p.shield&&reason!=='暴雨抢修'&&reason!=='遭遇扒手'){
    p.shield=false;return end(s,'防潮堤生效','免付'+reason+' '+amount);
  }
  if(s.edition!==3&&p.cash<amount){
    s.debt={to,amount,reason};
    return say(s,'debt','资金缺口 '+(amount-p.cash),reason+' '+amount+'，卖出股票或地产偿付，无法清偿时'+(s.timed?'可重整。':'破产。'));
  }
  p.cash-=amount;if(to>=0)s.players[to].cash+=amount;
  s.debt=null;
  end(s,reason,(to<0?'缴纳 ':'向'+s.players[to].name+'支付 ')+amount);
  if(s.edition===3)checkBalance(s,s.turn);
}
function event(s){
  const i=s.turn,p=s.players[i];
  if(!s._deck.length)s._deck=Array.from({length:8},(_,k)=>k);
  const k=s._deck.splice(random(s,s._deck.length),1)[0];
  const gains=[260,90+45*levels(s,i),0,0,180,0,0,330].map(n=>coins(s,n));
  const names=['捕捞丰年','酒店旺季','旅人赠礼','暴雨抢修','古董拍卖','船厂招待','收藏家','邮轮靠岸'];
  let text='收入 +'+gains[k];
  if(k===2||k===6)text=gift(s);
  if(k===5){p.coupon=true;text='下一次翻修半价';}
  if(k===3)text='抢修码头，支付 '+coins(s,160);
  s.card={name:names[k],text};
  if(k===3)return pay(s,-1,coins(s,160),names[k]);
  p.cash+=gains[k];end(s,names[k],text);
}
// A robbery ends on a second square. This is a transfer, not another roll:
// it neither crosses the ports nor triggers the hospital's regular one-turn stay.
function robbery(s,i){
  const p=s.players[i],t=s.map[p.pos];
  const loss=robberyMin+100*random(s,1+(robberyMax-robberyMin)/100);
  s.move.loss=loss;
  s.droppedGold+=loss;
  p.cash-=loss;
  checkBalance(s,i);
  if(p.out)return end(s,'遭遇打劫','掉落 '+loss+' 金币，余额触及破产线。');
  const distance=h=>(h.xy[0]-t.xy[0])**2+(h.xy[1]-t.xy[1])**2;
  const hospital=s.map.filter(h=>h.kind==='hospital').sort((a,b)=>distance(a)-distance(b)||a.id-b.id)[0];
  p.pos=hospital.id;p.status='住院';p.skip=1+random(s,3);
  Object.assign(s.move,{hospital:p.pos,stay:p.skip});
  end(s,'遭遇打劫','掉落 '+loss+' 金币，送到第 '+(p.pos+1)+' 格医院，住院 '+p.skip+' 回合。');
}
function collectDrop(s,p,from,direction,steps){
  if(!s.droppedGold)return;
  const at=s.map.findIndex(t=>t.kind==='robbery');
  const distance=((at-from)*direction+s.map.length)%s.map.length;
  if(distance>0&&distance<steps){
    p.cash+=s.droppedGold;s.move.pickedUp=s.droppedGold;
    log(s,p.name+' 途经打劫格，捡回散落的 '+s.droppedGold+' 金币');
    s.droppedGold=0;
  }
}
function roll(s){
  const tiles=tilesFor(s);
  const i=s.turn,p=s.players[i],from=p.pos;
  const remote=p.remote;
  const dice=s.dice=remote?[Math.floor(remote/2),Math.ceil(remote/2)]:
    p.compass?[3,3]:[1+random(s,6),1+random(s,6)];
  p.compass=false;delete p.remote;
  const direction=p.direction===-1?-1:1;
  const trip=previewMove(s,i,dice[0]+dice[1]),{steps,to,barrier}=trip;
  p.pos=to;
  s.move={id:(s.move?.id||0)+1,i,from,dice,...trip};
  if(remote)s.move.remote=remote;
  if(barrier)s.blocks=s.blocks.filter(b=>b.id!==to);
  if(s.edition===3)s.move.direction=direction;
  const tile=tiles[to],lot=s.lots[to];
  log(s,p.name+(remote?' 遥控 ':' 掷出 ')+dice.join(' + ')+
    (barrier?' · 被'+s.players[barrier.owner].name+'的路障拦下，走 '+steps+' 格':'')+' → '+tile.name);
  // Do not count the departure space. Reversing and recrossing a port
  // cannot earn a second grant until the opposite port has been visited.
  const passed=id=>{
    const distance=((id-from)*direction+tiles.length)%tiles.length;
    return distance>0&&distance<=steps&&p.lastPort!==id;
  };
  collectDrop(s,p,from,direction,steps);
  if(passed(0)){
    if(s.edition===3)p.lastPort=0;
    const income=coins(s,460+levels(s,i)*35);
    p.cash+=income;p.tickets++;
    log(s,p.name+' 航运收入 +'+income+' · 抽奖券 +1');
    if(!to)return end(s,'抵达起航港','航运收入 +'+income+' · 抽奖券 +1');
  }
  if((tiles===grandTiles||s.edition===3)&&passed(tiles.length/2)){
    if(s.edition===3)p.lastPort=tiles.length/2;
    const supply=coins(s,320+levels(s,i)*20);
    p.cash+=supply;p.tickets++;
    log(s,p.name+' 半程补给 +'+supply+' · 抽奖券 +1');
  }
  if(s.charter){
    const index=p.items.findIndex(k=>items[k].protects===tile.kind);
    if(index>=0){
      const [k]=p.items.splice(index,1),guard=tile.kind==='robbery';
      s.move.blocked=guard?'guard':'bail';
      return end(s,items[k].name+'生效',guard?'成功阻止打劫，金币安全，无需住院。':'已获保释，免于监禁，收益照常。');
    }
  }
  switch(tile.kind){
    case 'start':return end(s,'返回起航港','已领过航运收入，经过银行后可再次领取。');
    case 'robbery':return robbery(s,i);
    case 'theft':return pay(s,-1,coins(s,220),'遭遇扒手');
    case 'hospital':case 'jail':
      p.skip=tile.kind==='hospital'?1:2;
      p.status=p.skip===1?'住院':'监禁';
      return end(s,p.status,'暂停接下来的 '+p.skip+' 个回合。'+(jailed(s,p)?'服刑期间停收租金和股息，贷款照常计息。':''));
    case 'reverse':
      p.direction=-direction;
      return end(s,'航向掉转',p.direction<0?'从下一回合起沿反向航行。':'从下一回合起恢复正向航行。');
    case 'exchange':{
      const companies=companiesFor(s);
      const j=random(s,companies.length);
      const shares=s.revision===currentRevision?20:2;
      p.stocks[j].qty+=shares;
      return end(s,'证交所赠股',companies[j].name+' +'+shares+' 股');
    }
    case 'expo':{
      const groups=new Set(tiles.filter(t=>s.lots[t.id].owner===i).map(t=>t.group));
      const revenue=coins(s,120+groups.size*45);
      p.cash+=revenue;
      return end(s,'博览会','进驻 '+groups.size+' 个街区，参展收入 +'+revenue);
    }
    case 'raffle':
      p.tickets+=2;return end(s,'海滨券亭','抽奖券 +2');
    case 'works':{
      const best=tiles.filter(t=>s.lots[t.id].owner===i&&s.lots[t.id].level<3)
        .sort((a,b)=>value(s,b.id)-value(s,a.id))[0];
      if(!best){p.cash+=coins(s,160);return end(s,'工坊补贴','没有可翻修的地产，补贴 +'+coins(s,160));}
      const upgraded=s.lots[best.id];
      upgraded.level++;
      return end(s,'工坊翻修',best.name+' 免费升至 '+upgraded.level+' 级');
    }
    case 'event':return event(s);
    case 'gift':return end(s,'打开宝箱',gift(s));
    case 'tax':return pay(s,-1,coins(s,tile.name==='关税'?140:200),tile.name);
    case 'fair':p.cash+=coins(s,70);return end(s,'市集开张','收入 +'+coins(s,70)+'，'+gift(s));
    case 'festival':p.cash+=coins(s,240);return end(s,'花车巡游','收入 +'+coins(s,240)+'，'+gift(s));
    case 'bank':{
      const interest=coins(s,180+levels(s,i)*25);
      p.cash+=interest;return end(s,'银行分红','利息与分红 +'+interest);
    }
    case 'land':
      if(lot.owner<0){
        if(!canSpend(s,p,tile.price))return end(s,tile.name,'售价 '+tile.price+(p.cash<tile.price?'，现金不足，暂未购入。':'，购入将触及破产线，暂未购入。'));
        return say(s,'buy',tile.name,'售价 '+tile.price+' · 基础租金 '+rent(s,to)+' · '+tile.group);
      }
      if(lot.owner===i){
        const income=rent(s,to);
        p.cash+=income;return end(s,'巡视'+tile.name,'收取营业额 +'+income);
      }
      if(jailed(s,s.players[lot.owner]))
        return end(s,'免付租金',s.players[lot.owner].name+' 正在服刑，本次免交'+tile.name+'租金。');
      return pay(s,lot.owner,rent(s,to),tile.name+'租金');
  }
}
export function apply(s,i,m){
  if(!m||actor(s)!==i||i<0)return false;
  const order=s.edition===3&&(m.a==='invest'||m.a==='divest');
  if(order?!validOrder(s,m.a,m.k):!choices(s).some(c=>c.a===m.a&&c.k===m.k&&c.target===m.target))return false;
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
    case 'buyItem':
      p.cash-=items[k].price;p.items.push(k);s.used.shop=true;
      s.message='买入'+items[k].name+' −'+items[k].price;
      log(s,p.name+' · '+s.message);break;
    case 'sellItem':
      p.items.splice(p.items.indexOf(k),1);p.cash+=itemResale(k);s.used.resale=true;
      s.message='半价卖出'+items[k].name+' +'+itemResale(k);
      log(s,p.name+' · '+s.message);break;
    case 'item':
      p.items.splice(p.items.indexOf(k),1);s.used.item=true;
      if(k>=6){
        s.message=playTarget(s,i,k,m.target);
        log(s,p.name+' 使用'+items[k].name+' · '+s.message);
        if(k===8)checkBalance(s,m.target);
        break;
      }
      if(k===0)p.compass=true;
      if(k===1)p.shield=true;
      if(k===2)p.coupon=true;
      if(k===3)p.cash+=coins(s,100+45*levels(s,i));
      s.message=k===3?'分红 +'+coins(s,100+45*levels(s,i)):items[k].desc;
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
  if(s.phase!=='over'&&!decided(s)&&s.players[s.turn].out)advance(s);
  return true;
}

// Each AI decision consumes at most one action. No retries, no hidden dice access.
export function botMove(s){
  const i=actor(s);if(i<0)return null;
  const tiles=tilesFor(s);
  const opts=choices(s),find=(a,k)=>opts.find(c=>c.a===a&&(k===undefined||c.k===k));
  const p=s.players[i],easy=s.difficulty==='friendly',hard=s.difficulty==='expert';
  const cushion=coins(s,220);
  const reserve=Math.max(s.edition===3?s.floor+cushion:0,coins(s,s.goal?90:easy?440:hard?200:280));
  const final=lastRound(s),late=!s.survival&&(s.timed?s.remainingMs<=90000:s.round>=s.rounds-5);
  if(s.phase==='trade'){
    const {id,price,from}=s.offer;
    const single=count(s,id,i)===1;
    const premium=price>=value(s,id)*1.45&&count(s,id,from)<groupLots(s,id).length-1;
    return (p.cash<cushion||final||single&&(!hard||late||premium))&&find('accept')||find('reject');
  }
  if(s.phase==='buy'){
    if(s.charter&&final)return find('skip');
    return find('buy')&&(p.cash-tiles[p.pos].price>=reserve||hard&&count(s,p.pos,i)>0||s.goal)?find('buy'):find('skip');
  }
  if(s.phase==='debt'){
    return marketBot(s,opts,reserve)||opts.sort((a,b)=>rent(s,a.k)-rent(s,b.k))[0];
  }
  if(s.phase==='roll'){
    if(find('spin'))return find('spin');
    if(find('item',3))return find('item',3);
    if(s.charter){
      const card=planCard(s,opts,reserve,rent,final);
      if(card)return card;
      if(final)return find('roll');
      if(p.cash<0&&find('sellItem'))return find('sellItem');
      if(!easy&&!late&&!p.compass&&p.cash>reserve+6500){
        for(const k of [4,5]){
          const id=tiles.findIndex(t=>t.kind===items[k].protects);
          const steps=((id-p.pos)*p.direction+tiles.length)%tiles.length;
          if(id>=0&&steps>=5&&steps<=9&&!p.items.includes(k)&&find('buyItem',k))return find('buyItem',k);
        }
      }
    }
    if(find('item',1))return find('item',1);
    const dest=previewMove(s,i,6).to,d=s.lots[dest];
    if(find('item',0)&&(d.owner===i||['bank','festival','works','expo','exchange','raffle'].includes(tiles[dest].kind)||hard&&d.owner<0&&count(s,dest,i)>0))
      return find('item',0);
    if(find('item',2)&&levels(s,i))return find('item',2);
    const best=opts.filter(c=>c.a==='upgrade'&&(p.cash-upgradeCost(s,c.k)>=reserve||s.goal))
      .sort((a,b)=>count(s,b.k,i)-count(s,a.k,i)||rent(s,b.k)-rent(s,a.k))[0];
    const extended=(s.timed||s.survival)&&s.players.length>1;
    const buildNow=extended?(hard?(s.round+i)%3!==0:(s.round+i)%(easy?3:2)===0):!easy||s.round%2===0;
    if(best&&buildNow)return best;
    if(!easy&&!final&&(s.survival||(s.timed?s.remainingMs>45000:s.round<s.rounds-2))&&(s.round+i)%(s.timed||s.survival?6:3)===0){
      const candidates=opts.filter(c=>c.a==='offer'&&count(s,c.k,i)>=Math.min(2,groupLots(s,c.k).length-1)&&p.cash-priceFor(s,c.k)>reserve&&
        ((!s.timed&&!s.survival)||count(s,c.k,s.lots[c.k].owner)===1||s.players[s.lots[c.k].owner].cash<cushion)&&
        (!s.inquiries[i+'-'+c.k]||s.round-s.inquiries[i+'-'+c.k]>=(s.timed||s.survival?18:9)));
      const deal=candidates.sort((a,b)=>count(s,b.k,i)-count(s,a.k,i)||rent(s,b.k)-rent(s,a.k))[0];
      if(deal)return deal;
    }
    const trade=marketBot(s,opts,reserve);
    if(trade)return trade;
    // Sell weaker deeds first when the overdraft threatens the seat.
    if(s.edition===3&&p.cash<0&&(p.cash<=-coins(s,400)||p.cash-s.floor<=cushion)){
      const yieldOf=id=>rent(s,id)*count(s,id,i)/sellPrice(s,id);
      const deeds=opts.filter(c=>c.a==='sell').sort((a,b)=>yieldOf(a.k)-yieldOf(b.k));
      if(deeds.length)return deeds[0];
    }
    return find('roll');
  }
  return opts[0];
}

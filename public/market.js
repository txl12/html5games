// The exchange and carnival use the match RNG provided by rules.js.
// None of these systems use wall-clock time or independent random sources.
import {jailed} from './economy.js';
export const companies=[
  {id:0,code:'SAIL',name:'蓝帆航运',color:'#377ecd',base:56,payout:1,groups:['渔人湾','蓝帆港'],
   desc:'经营渔船和货轮，港口扩建能带动运量。',volatility:6,yieldBase:2},
  {id:1,code:'REEF',name:'珊瑚旅业',color:'#d55946',base:76,payout:2,groups:['珊瑚岸','紫罗庭'],
   desc:'经营剧场与海滩酒店，客流旺季和淡季落差大。',volatility:10,yieldBase:2},
  {id:2,code:'ZEST',name:'柠檬果社',color:'#5f9c48',base:42,payout:3,groups:['柠檬园','橄榄岭'],
   desc:'收购果园和酒庄的作物，日常波动较小。',volatility:4,yieldBase:2},
  {id:3,code:'DOME',name:'金穹实业',color:'#ac69a0',base:94,payout:4,groups:['蔷薇里','日冕湾'],
   desc:'承包香水坊和宫殿工程，街区越繁荣，股息越丰厚。',volatility:8,yieldBase:3}
];

// Legacy deeds belong to the original four issuers. Keep their indexes and
// quote histories intact when opening a save on the expanded exchange.
const listings=[
  {...companies[0],groups:['蓝帆港'],desc:'承运港区货轮，船坞扩建能带动运量。'},
  {...companies[1],groups:['珊瑚岸'],desc:'经营海滨酒店，旺季和淡季客流落差大。'},
  {...companies[2],groups:['柠檬园'],desc:'收购果园和花田的作物，日常波动较小。'},
  {...companies[3],groups:['日冕湾'],desc:'承包钟楼和宫殿工程，街区越繁荣，股息越丰厚。'},
  {id:4,code:'TIDE',name:'潮汐渔业',color:'#129f99',base:29,payout:5,groups:['渔人湾'],
   desc:'供应海港鲜鱼，渔获量随海况起伏。',volatility:7,yieldBase:1},
  {id:5,code:'ARIA',name:'紫罗演艺',color:'#8b64c8',base:65,payout:6,groups:['紫罗庭'],
   desc:'巡演与剧场经营，票房变化带来较大波动。',volatility:11,yieldBase:3},
  {id:6,code:'VINE',name:'青藤酒庄',color:'#679a37',base:48,payout:7,groups:['橄榄岭'],
   desc:'山谷酿坊以陈年佳酿著称，股价通常较平稳。',volatility:5,yieldBase:2},
  {id:7,code:'ROSE',name:'蔷薇香坊',color:'#d86396',base:83,payout:8,groups:['蔷薇里'],
   desc:'花市和香水作坊联营，出口订单影响收益。',volatility:9,yieldBase:3}
];
export const companiesFor=s=>s.edition===3?listings:companies;

// Prices, percentage moves and dividends are per share. Larger balances
// buy more shares, so only lump sums and grants scale with the new economy.
const largeEconomy=s=>s.edition===3&&s.revision===4;

const dispatches=[
  ['新航线首航','船坞接下造船大单','远洋商队满载而归','浓雾封港','码头设备停机检修','航道清淤延误船期'],
  ['戏剧节门票售罄','游艇展吸引大批旅客','海滩入选度假指南','雨季提前到来','露天剧场暂停演出','海滨栈道临时封闭'],
  ['柠檬丰收','橄榄油斩获金奖','果汁订单翻番','霜冻影响果树开花','大风吹落果实','酒窖维修延迟发货'],
  ['钟楼修缮落成','玫瑰香水畅销海外','承接新宫殿设计','进口石料涨价','玻璃穹顶工程延期','香水工坊遭遇缺货'],
  ['渔获创下新高','冷链船队扩编','鲜鱼批发订单大增','风浪影响出海','鱼群迁往深海','冰库维护停产'],
  ['新剧场场爆满','乐团巡演加场','画廊展览获奖','雨季取消露天演出','剧院装修停演','巡演车队故障'],
  ['新酒斩获金奖','葡萄提前丰收','陈酿拍卖创纪录','冰雹影响收成','木桶供货延迟','酒窖维修滞销'],
  ['香氛成为畅销礼物','调香师大赛夺冠','海外商行追加订单','玻璃瓶供货短缺','春雨影响花期','包装车间停工']
];
const reports=[
  dispatches[0],
  ['海滨音乐节开幕','游艇展吸引大批旅客','海滩入选度假指南','雨季提前到来','酒店泳池翻修','海滨栈道临时封闭'],
  ['柠檬丰收','果酱获得金奖','果汁订单翻番','霜冻影响果树开花','大风吹落果实','糖厂延迟发货'],
  ['钟楼修缮落成','观景台迎来客流高峰','承接新宫殿设计','进口石料涨价','玻璃穹顶工程延期','施工遭遇木材缺货']
];

export const prizes=[
  {name:'金袋',desc:'领取 100 枚金币',color:'#eea846',cash:100},
  {name:'引航灯',desc:'获得引航灯 1 盏',color:'#448fc1',item:0},
  {name:'航运股',desc:'蓝帆航运赠股 2 股',color:'#d15554',stock:0,qty:2},
  {name:'防潮堤',desc:'获得防潮堤 1 份',color:'#239e91',item:1},
  {name:'庆典金',desc:'领取 160 枚金币',color:'#ed8d35',cash:160},
  {name:'包工队',desc:'获得包工队 1 支',color:'#8762b3',item:2},
  {name:'果社股',desc:'柠檬果社赠股 2 股',color:'#76a33d',stock:2,qty:2},
  {name:'揽客券',desc:'获得揽客券 1 张',color:'#ce5579',item:3}
];
const scaledPrizes=prizes.map(p=>{
  if(p.cash)return {...p,cash:p.cash*10,desc:'领取 '+p.cash*10+' 枚金币'};
  if(p.qty)return {...p,qty:p.qty*10,desc:listings[p.stock].name+'赠股 '+p.qty*10+' 股'};
  return p;
});
export const prizesFor=s=>largeEconomy(s)?scaledPrizes:prizes;

function districtLevels(s,tiles,c){
  let total=0;
  for(const t of tiles)if(c.groups.includes(t.group))total+=s.lots[t.id].level;
  return total;
}

// Opening a pre-exchange match must not simulate or pay out past rounds.
export function hydrateMarket(s,tiles){
  if(!s)return s;
  s.used??={};
  s.used.stock??=false;
  s.used.spin??=false;
  s.spin??=null;
  s.market??={};
  const m=s.market,listed=companiesFor(s);
  m.round??=s.phase==='over'?s.round:s.round-1;
  m.opened??=m.round;
  m.headline??='金湾交易所开市';
  m.detail??=(s.edition===3?'八':'四')+'家公司轮流派息，街区建设和港口新闻将影响每轮收盘价。';
  m.quotes??=[];
  for(const c of listed){
    const q=m.quotes[c.id]??={};
    q.price??=c.base;
    q.prev??=q.price;
    q.history??=[q.price];
    q.levels??=districtLevels(s,tiles,c);
    q.dividend??=0;
    q.reason??='首日挂牌';
  }
  for(const p of s.players){
    p.tickets??=p.out||s.phase==='over'?0:1;
    p.stocks??=[];
    for(const c of listed){
      const h=p.stocks[c.id]??={};
      h.qty??=0;h.cost??=0;
    }
    p.realized??=0;
    p.dividends??=0;
  }
  return s;
}

export function stockValue(s,i){
  if(!s.market||!s.players[i]?.stocks)return 0;
  return s.players[i].stocks.reduce((v,h,j)=>v+h.qty*s.market.quotes[j].price,0);
}

export function spinWheel(s,random){
  const pool=prizesFor(s);
  const i=s.turn,p=s.players[i],index=random(s,pool.length),prize=pool[index];
  s.used.spin=true;p.tickets--;
  let text=prize.desc;
  if(prize.cash)p.cash+=prize.cash;
  else if(prize.stock!==undefined)p.stocks[prize.stock].qty+=prize.qty;
  else if(p.items.length>=5){
    const cash=largeEconomy(s)?1200:120;
    p.cash+=cash;text=prize.name+' · 道具已满，折现 '+cash;
  }
  else p.items.push(prize.item);
  s.spin={id:(s.spin?.id??0)+1,i,index,text};
  return text;
}

// Keep compact 10 * company + tier presets for AI and existing saves.
// Exact amounts use a disjoint range, so even a huge holding never causes
// choices() to allocate one action per share.
export function orderKey(j,qty){
  if(!Number.isInteger(j)||j<0||j>=listings.length||!Number.isSafeInteger(qty)||qty<1)return -1;
  const k=100+10*(qty-1)+j;
  return Number.isSafeInteger(k)?k:-1;
}
export const orderCompany=k=>k<100?Math.floor(k/10):k%10;
export function tradeLimit(s,a,j){
  if(!Number.isInteger(j)||j<0||j>=companiesFor(s).length||!['invest','divest'].includes(a))return 0;
  const modern=s.edition===3;
  const emergency=!modern&&s.phase==='debt'&&a==='divest';
  if(!emergency&&(s.phase!=='roll'||s.used.stock))return 0;
  const p=s.players[s.turn],h=p.stocks[j];
  if(p.out)return 0;
  if(a==='divest')return h.qty;
  const funds=modern?Math.min(p.cash,p.cash-(s.floor??-1500)-1):p.cash;
  const available=Math.floor(Math.max(0,funds)/s.market.quotes[j].price);
  return !modern&&s.timed?Math.min(available,Math.max(0,50-h.qty)):available;
}
export function tradeQty(s,a,k){
  if(!Number.isSafeInteger(k)||k<0||k>=100&&s.edition!==3)return 0;
  const cap=tradeLimit(s,a,orderCompany(k));
  if(!cap)return 0;
  const qty=k>=100?Math.floor((k-100)/10)+1:[1,3,5,cap][k%10];
  return qty>0&&qty<=cap?qty:0;
}
export const validOrder=(s,a,k)=>tradeQty(s,a,k)>0;

export function marketChoices(s,add){
  if(s.phase==='roll'){
    if(!s.used.spin&&s.players[s.turn].tickets>0)add('spin','庆典抽奖','使用 1 张免费抽奖券');
    if(s.used.stock)return;
  }
  for(const c of companiesFor(s)){
    for(const a of ['invest','divest']){
      const buy=a==='invest';
      if(buy&&s.phase==='debt')continue;
      for(let tier=0;tier<4;tier++){
        const k=c.id*10+tier,qty=tradeQty(s,a,k);
        if(!qty)continue;
        const total=qty*s.market.quotes[c.id].price;
        add(a,(buy?'买入':'卖出')+c.name+' '+qty+'股',
          (tier===3?'全部 · ':'')+(buy?'支付 ':'获得 ')+total,k);
      }
    }
  }
}

export function tradeStock(s,a,k){
  const qty=tradeQty(s,a,k);
  if(!qty)return false;
  const p=s.players[s.turn],j=orderCompany(k),h=p.stocks[j],c=companiesFor(s)[j];
  const price=s.market.quotes[j].price,total=qty*price;
  s.used.stock=true;
  if(a==='invest'){
    p.cash-=total;h.qty+=qty;h.cost+=total;
    return '买入'+c.name+' '+qty+'股，支付 '+total;
  }
  // Retain the remainder of the average cost on the remaining shares.
  const basis=Math.round(h.cost*qty/h.qty),gain=total-basis;
  h.qty-=qty;h.cost-=basis;p.cash+=total;p.realized+=gain;
  return '卖出'+c.name+' '+qty+'股，收回 '+total+'，盈亏 '+signed(gain);
}

const signed=n=>n>0?'+'+n:String(n);
const finalRound=s=>s.timed?s.remainingMs<=0:!s.survival&&s.round>=s.rounds;
// Each new issuer tracks a single district. Normalize the extra deeds on
// the larger boards to keep dividends comparable with the compact map.
const exposure=s=>s.edition===3?(s.lots.length===64?.8:s.lots.length===56?1:2):s.lots.length===56?.5:1;

export function closeMarket(s,tiles,random,log){
  const m=s.market;
  if(m.round>=s.round)return;
  const listed=companiesFor(s);
  const spotlight=random(s,listed.length),news=random(s,6),shock=(news<3?1:-1)*(8+random(s,5));
  const headline=(s.edition===3&&reports[spotlight]||dispatches[spotlight])[news],payer=listed[(s.round-1)%listed.length];
  const festival=s.round%5===0&&!finalRound(s);
  m.round=s.round;
  for(const c of listed){
    const q=m.quotes[c.id],levels=districtLevels(s,tiles,c),growth=levels-q.levels;
    const related=c.id===spotlight;
    // Opening new businesses affects demand immediately. Sustained street
    // development also supports a higher long-term price and larger dividends.
    const development=Math.max(-12,Math.min(12,growth*4));
    const demand=random(s,c.volatility*2+1)-c.volatility;
    const scale=exposure(s);
    const fair=c.base*(1+levels*scale*.035);
    const correction=(fair-q.price)*.14;
    const move=development+demand+(related?shock:0);
    q.prev=q.price;q.levels=levels;
    q.dividend=c===payer?c.yieldBase+Math.floor(levels*scale/(c.id===3?3:5)):0;
    // Ex-dividend pricing prevents obtaining guaranteed profit by buying just
    // before a payout. Integer floors keep shares affordable and nonzero.
    const adjusted=q.prev*(1+move/100)+correction-q.dividend;
    const lower=Math.ceil(c.base*.48),upper=c.base*2;
    q.price=Math.max(lower,Math.min(upper,Math.round(adjusted)));
    q.history.push(q.price);
    q.reason=[related?headline:'',growth?'街区 '+signed(growth)+' 级':'',
      demand?'客流 '+signed(demand)+'%':'',q.dividend?'每股派息 '+q.dividend:''].filter(Boolean).join(' · ')||'交易平稳';
  }
  const div=m.quotes[payer.id].dividend;
  const focus=listed[spotlight];
  m.headline=focus.name+' · '+headline;
  m.detail='消息影响 '+signed(shock)+'% · '+payer.name+'每股派息 '+div+(festival?' · '+(s.players.some(p=>jailed(s,p))?'未服刑者':'全员')+'获赠 1 张抽奖券':'');
  log(s,'收盘 · '+m.headline+' · '+m.detail);
  for(const p of s.players){
    if(p.out||jailed(s,p))continue;
    if(festival)p.tickets++;
    const income=div*p.stocks[payer.id].qty;
    if(income){
      p.dividends+=income;p.realized+=income;p.cash+=income;
      log(s,p.name+' 收到'+payer.name+'股息 +'+income);
    }
  }
}

// In the larger economy place an exact order using the same share-count
// key as the human order form. Keep the old preset actions for replays.
function botOrder(s,a,j,coins){
  const price=s.market.quotes[j].price,buy=a==='invest';
  const wanted=buy?Math.floor(coins/price):Math.ceil(coins/price);
  const qty=Math.min(wanted,tradeLimit(s,a,j));
  if(qty<=0)return;
  return {a,k:orderKey(j,qty),label:(buy?'买入':'卖出')+companiesFor(s)[j].name+' '+qty+'股',
    desc:(buy?'支付 ':'获得 ')+price*qty};
}

export function marketBot(s,opts,reserve){
  const i=s.turn,p=s.players[i];
  const sell=opts.filter(o=>o.a==='divest');
  const proceeds=o=>tradeQty(s,o.a,o.k)*s.market.quotes[orderCompany(o.k)].price;
  if(s.phase==='debt'){
    if(s.edition===3)return;
    const gap=s.debt.amount-p.cash;
    // Use liquid holdings before selling real estate at a discount.
    sell.sort((a,b)=>proceeds(a)-proceeds(b));
    return sell.find(o=>proceeds(o)>=gap)||sell.at(-1);
  }
  if(s.used.stock)return;
  const easy=s.difficulty==='friendly',hard=s.difficulty==='expert',scale=largeEconomy(s)?10:1;
  if(p.cash<reserve+90*scale&&sell.length){
    sell.sort((a,b)=>proceeds(a)-proceeds(b));
    const shortfall=reserve+300*scale-p.cash;
    const offer=sell.find(o=>proceeds(o)>=shortfall)||sell.at(-1);
    return scale===1?offer:botOrder(s,'divest',orderCompany(offer.k),shortfall);
  }
  if(finalRound(s)||(s.round+i-1)%(easy?5:hard?3:4))return;
  const listed=companiesFor(s);
  const holdings=stockValue(s,i);
  const liquid=p.cash+holdings;
  const budget=Math.min(p.cash-reserve-400*scale,liquid*(easy?.14:hard?.32:.23)-holdings);
  if(budget<=0)return;
  const score=c=>{
    if(easy)return c.id===2?1:0;
    const q=s.market.quotes[c.id];
    const discount=(c.base*(1+q.levels*exposure(s)*.035)-q.price)/q.price;
    const diversity=1/(p.stocks[c.id].qty/scale+1);
    const payout=(s.round-1)%listed.length===c.id?.06:0;
    return diversity*.12+payout+(hard?discount:discount*.5)+q.levels*.012;
  };
  const order=[...listed].sort((a,b)=>score(b)-score(a));
  for(const c of order){
    if(scale>1){
      // Aim for the allocation over multiple turns, retaining cash for land.
      const offer=botOrder(s,'invest',c.id,Math.min(budget,liquid*(easy?.07:hard?.16:.115)));
      if(offer)return offer;
      continue;
    }
    for(const tier of [2,1,0]){
      const k=c.id*10+tier;
      const offer=opts.find(o=>o.a==='invest'&&o.k===k);
      if(offer&&proceeds(offer)<=budget)return offer;
    }
  }
}

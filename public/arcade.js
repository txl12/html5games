import {companies,stockValue,tradeQty,choices,actor,prizes} from './rules.js';

const $=k=>document.getElementById(k);
const cash=v=>v.toLocaleString('zh-CN');
const sign=v=>v>0?'+'+cash(v):cash(v);
const change=q=>(q.price-q.prev)*100/q.prev;
const pct=q=>change(q)===0?'持平':(q.price>q.prev?'＋':'−')+Math.abs(change(q)).toFixed(1)+'%';
const mark=q=>q.price===q.prev?'even':q.price>q.prev?'up':'down';
export const art=n=>'<i class="illustration" aria-hidden="true" style="--ix:'+n%4*100/3+'%;--iy:'+Math.floor(n/4)*100/3+'%"></i>';
const logos=[0,11,1,2],prizeArts=[7,0,8,2,7,11,1,14];
function line(q,m){
 // Keep chart markers readable in a long match. Full prices remain in the ledger.
 const a=q.history.slice(-33),start=m.opened+q.history.length-a.length,lo=Math.min(...a),hi=Math.max(...a),span=Math.max(hi-lo,5);
 const floor=lo-Math.ceil(span*.16),ceiling=hi+Math.ceil(span*.16);
 const X=k=>41+(a.length>1?410*k/(a.length-1):205),Y=v=>14+108*(ceiling-v)/(ceiling-floor);
 const points=a.map((price,k)=>X(k)+','+Y(price)).join(' ');
 const color=q.price>=q.prev?'#ffc464':'#59e0c6';
 const guides=[ceiling,Math.round((floor+ceiling)*.5),floor].map(v=>
 '<text x="0" y="'+(Y(v)+4)+'">'+v+'</text><path stroke-dasharray="3 6" stroke="#aed6d64f" d="M36 '+Y(v)+'H459"/>').join('');
 return '<svg id="priceChart" viewBox="0 0 470 151" fill="#bed7d6" font-size="12" role="img" aria-label="收盘价格 '+a.join('、')+'">'+
  '<defs><linearGradient id="area" x1="0%" x2="0%" y1="0%" y2="100%"><stop stop-color="'+color+'" stop-opacity=".38"/><stop offset="1" stop-color="'+color+'" stop-opacity=".01"/></linearGradient></defs>'+
  guides+(a.length===1?'<path d="M40 68H450" stroke="'+color+'" stroke-dasharray="4 5"/><text x="244" y="48" text-anchor="middle" fill="#fff6de">首轮结束后公布收盘价</text>':
  '<polygon points="41,124 '+points+' 451,124" fill="url(#area)"/><polyline fill="none" points="'+points+'" stroke-width="3.2" stroke-linejoin="round" stroke="'+color+'"/>')+
  a.map((v,k)=>'<circle cx="'+X(k)+'" cy="'+Y(v)+'" r="'+(k===a.length-1?5:2.8)+'" fill="'+color+'"><title>'+((k+start)?'第 '+(k+start)+' 轮':'挂牌')+' · '+v+'</title></circle>').join('')+
  '<text x="41" y="145">'+(start?'第 '+start+' 轮':'挂牌')+'</text><text x="451" y="145" text-anchor="end">'+(m.round?'第 '+m.round+' 轮':'今日开市')+'</text></svg>';
}
function wheelGraphic(){
 const palette=['#bd4729','#156978','#8750aa','#1679a7','#d48015','#ad3862','#33875c','#2e4c98'];
 let g='<svg class="wedges" viewBox="-210 -210 420 420">';
 for(let i=0;i<8;i++){
  g+='<g transform="rotate('+i*45+')"><path d="M0 0L-80.36 -194A210 210 0 0 1 80.36 -194Z" fill="'+palette[i]+'" stroke="#ffd780" stroke-width="3"/>'+
   '<path d="M0 -32L-68 -183Q0 -207 68 -183Z" stroke="#ffe19d6e" stroke-width="1.8" fill="none"/>'+
   '<text x="0" y="-151" fill="#fff2ce" text-anchor="middle" font-size="26" font-weight="850">'+prizes[i].name+'</text></g>';
 }
 g+='</svg>';
 for(let j=0;j<8;j++)g+='<span class="sectors" style="transform:rotate('+j*45+'deg)">'+art(prizeArts[j])+'</span>';
 const bulbs=Array.from({length:40},(_,j)=>'<i style="--a:'+j*9+'deg;--d:-'+(j%4)*.23+'s"></i>').join('');
 return '<div class="carousel"><div class="lamps">'+bulbs+'</div><div id="disc">'+g+'</div><div class="capstan">✦</div><div class="needle"></div></div>';
}
export function createArcade({state,player,mode,panel,close,mine,act,play,toast}){
 let selected=0,side='invest',qty=0,pending=false,running=false,spinId=0;
 function toolbar(s){
  const quotes=s.market.quotes;
  $('quotes').innerHTML=companies.map((c,j)=>{
   const q=quotes[j];
   return '<button data-listing="'+j+'" class="'+mark(q)+'" title="'+c.name+' · '+q.reason+'"><span>'+c.name+'</span><b>'+q.price+'</b><em>'+pct(q)+'</em></button>';
  }).join('');
  $('quotes').querySelectorAll('button').forEach(b=>b.onclick=()=>market(+b.dataset.listing));
  $('bulletin').innerHTML='<b>港湾快讯</b><span>'+s.market.headline+'</span><i>›</i>';
  $('bulletin').onclick=()=>market(Math.max(0,companies.findIndex(c=>s.market.headline.includes(c.name))));
  const p=s.players[player()];
  $('wheel').dataset.tickets=p?.tickets||0;
  $('wheel').classList.toggle('available',!!p?.tickets&&mine()&&!s.used.spin&&s.phase==='roll');
  $('bag').dataset.count=p?.items.length||0;
 }
 function market(j=selected){
  const s=state(),i=player();
  const sell=s.phase==='debt'&&actor(s)===i;
  selected=sell&&!s.players[i].stocks[j]?.qty?Math.max(0,s.players[i].stocks.findIndex(h=>h.qty)):j;
  side=sell?'divest':'invest';qty=0;
  panel('exchange','金湾交易所','<div id="exchange"></div>',[],'FORTUNE BAY　 /　 EXCHANGE');
  drawMarket();
 }
 function drawMarket(){
  if(mode()!=='exchange'||!state())return;
  const s=state(),i=player(),p=s.players[i],m=s.market,q=m.quotes[selected],c=companies[selected],h=p.stocks[selected];
  const can=mine()&&actor(s)===i;
  const emergency=s.phase==='debt'&&can;
  const open=can&&((s.phase==='roll'&&!s.used.stock)||emergency);
  if(emergency)side='divest';
  const sell=side==='divest';
  const deals=open?choices(s).filter(v=>v.a===side&&Math.floor(v.k/10)===selected):[];
  const k=selected*10+qty,deal=deals.find(v=>v.k===k);
  const amount=deal?tradeQty(s,side,k):0;
  const total=amount*q.price,delta=h.qty*q.price-h.cost;
  const reason=emergency?'资金缺口 '+cash(Math.max(0,s.debt.amount-p.cash))+'，可分笔卖出持股。':!can?'请在自己行动时交易。':s.phase!=='roll'?'仅在掷骰前或需要偿债时交易。':s.used.stock?'本回合已交易，下回合可再次买卖。':!deal?(sell?'可卖股数不足。':s.timed&&h.qty>=50?'已达 50 股限购。':'可用现金或可买股数不足。'):'成交后剩余现金 '+cash(p.cash+(sell?total:-total));
  const tabs=companies.map((v,j)=>{
   const f=m.quotes[j];return '<button class="symbol '+mark(f)+'" data-company="'+j+'" aria-pressed="'+(j===selected)+'">'+art(logos[j])+'<strong>'+v.name+'</strong><span>'+f.price+' <em>'+pct(f)+'</em></span></button>';
  }).join('');
  const count=[1,3,5,'全部'].map((v,t)=>'<button data-qty="'+t+'" aria-pressed="'+(qty===t)+'" '+(deals.some(x=>x.k===10*selected+t)?'':'disabled')+'>'+v+(t<3?' 股':'')+'</button>').join('');
  const avg=h.qty?(h.cost/h.qty).toFixed(1):'—';
  const due=companies[(s.round-1)%4];
  $('exchange').innerHTML='<div class="marketNews"><b>'+m.headline+'</b><span>'+m.detail+'</span></div><div class="symbols">'+tabs+'</div>'+
    '<div class="tradeBody"><section class="plot"><div class="stockName '+mark(q)+'"><b>'+c.name+' <small>'+c.code+'</small></b><strong>'+q.price+' <em>'+pct(q)+'</em></strong></div>'+
     line(q,m)+'<div class="companyNote"><b>'+q.reason+'</b><p>'+c.desc+'</p><p>关联 '+c.groups.join('、')+'　·　本轮派息 '+due.name+'</p></div></section>'+
    '<section class="order"><div class="wealth"><span>现金<b>'+cash(p.cash)+'</b></span><span>总持仓市值<b>'+cash(stockValue(s,i))+'</b></span><span>累计股息<b>'+cash(p.dividends)+'</b></span></div>'+
    '<div class="position"><span>持有 '+h.qty+' 股　均价 '+avg+'</span><b class="'+(delta<0?'down':delta?'up':'even')+'">浮动盈亏 '+sign(delta)+'</b></div>'+
    '<div class="sides"><button id="sideBuy" aria-pressed="'+(!sell)+'" '+(emergency?'disabled':'')+'>买入</button><button id="sideSell" aria-pressed="'+sell+'">卖出</button></div>'+
    '<div class="sizes">'+count+'</div><button id="order" class="gold" '+(deal?'':'disabled')+'>'+(sell?'卖出':'买入')+(deal?' '+amount+' 股　·　'+cash(total)+' 金币':'')+'</button>'+
    '<p class="orderHint">'+reason+'</p></section></div><div class="exchangeFoot"><span>掷骰前限一笔，'+(s.timed?'每家公司最多买到 50 股。':'持仓按收盘价计入净值。')+'仅使用局内金币。</span><button id="returnBoard">返回棋盘</button></div>';
  $('exchange').querySelectorAll('[data-company]').forEach(b=>b.onclick=()=>{selected=+b.dataset.company;qty=0;drawMarket();});
  $('exchange').querySelectorAll('[data-qty]').forEach(b=>b.onclick=()=>{qty=+b.dataset.qty;drawMarket();});
  $('sideSell').onclick=()=>{side='divest';qty=0;drawMarket();};
  $('sideBuy').onclick=()=>{side='invest';qty=0;drawMarket();};
  $('returnBoard').onclick=close;
  $('order').onclick=()=>{
   if(!deal||state()!==s||!mine())return;
   $('order').disabled=true;act(deal);
  };
 }

 function carnival(){
  if(!state())return;
  pending=false;running=false;spinId++;
  panel('carnival','海港嘉年华','<div class="fairBody">'+wheelGraphic()+
   '<section class="ticketBooth"><div class="ticketCount"></div><div id="prizeText" aria-live="polite"></div><button id="spin" class="gold"></button>'+
   '<p>开局、经过起航港和每 5 轮庆典各得一张券。'+(state().lots.length===56?'半程补给送 1 张，券亭送 2 张。':'')+'掷骰前每轮可抽一次。</p>'+
   '<details><summary>八种奖品 · 每种概率 12.5%</summary>'+prizes.map(p=>'<p>'+p.name+'　'+p.desc+'</p>').join('')+'</details>'+
   '<button id="carnivalExit">返回棋盘</button></section></div>',[],'FORTUNE BAY　 /　 CARNIVAL');
  $('spin').onclick=()=>{
   const deal=mine()&&choices(state()).find(v=>v.a==='spin');
   if(running||pending||!deal)return;
   pending=true;$('spin').disabled=true;act(deal);
   const seq=spinId;
   setTimeout(()=>{if(seq===spinId&&pending){pending=false;drawFair();}},4500);
  };
  $('carnivalExit').onclick=close;
  drawFair();
 }
 function drawFair(result){
  if(mode()!=='carnival'||running||!state())return;
  const s=state(),p=s.players[player()];
  const can=mine()&&s.phase==='roll'&&!s.used.spin&&p.tickets>0;
  const ticket=document.querySelector('.ticketCount');
  if(!ticket)return;
  ticket.innerHTML=art(14)+'<span>我的抽奖券</span><b>× '+p.tickets+'</b>';
  $('prizeText').innerHTML=result?'<div class="winner">'+art(prizeArts[result.index])+'<b>'+result.text+'</b></div>':'<b>转出今天的好运</b><small>每次使用一张免费抽奖券</small>';
  $('spin').disabled=!can||pending;
  $('spin').textContent=can?'转动幸运轮':!mine()?'请等待自己的回合':s.phase!=='roll'?'请在掷骰前抽奖':s.used.spin?'本轮已抽奖':'暂无抽奖券';
 }
 function animate(result){
  if(!result||mode()!=='carnival')return;
  pending=false;running=true;
  const seq=++spinId,disc=$('disc'),needle=document.querySelector('.needle');
  const duration=matchMedia('(prefers-reduced-motion:reduce)').matches?90:2960;
  const start=performance.now(),angle=360*5-result.index*45;
  let last=0;
  $('prizeText').innerHTML='<b>海风正好，祝你好运！</b>';
  $('spin').disabled=true;$('spin').textContent='转动中…';
  function frame(t){
   if(seq!==spinId)return;
   if(mode()!=='carnival'){running=false;return;}
   const f=Math.max(0,Math.min(1,(t-start)/duration)),a=angle*(1-(1-f)**3.3);
   disc.style.transform='rotate('+a+'deg)';
   const step=Math.floor((a+22.5)/45);
   if(step>last){
    play('tick');last=step;needle.animate?.([{transform:'rotate(-14deg)'},{transform:'rotate(0)'}],90);
   }
   if(f<1)return requestAnimationFrame(frame);
   running=false;play('prize');drawFair(result);
  }
  requestAnimationFrame(frame);
 }
 function refresh(s,action){
  if(mode()==='exchange'){
   if(['invest','divest'].includes(action?.a)&&action.i===player()){
    toast(s.log.at(-1));qty=0;
   }
   drawMarket();
  }
  if(mode()==='carnival'){
   if(action?.a==='spin'&&pending&&s.spin?.i===player())animate(s.spin);
   else drawFair();
  }
  if(action?.a==='spin'&&!running&&s.spin)toast(s.players[s.spin.i].name+' 抽中 · '+s.spin.text,1760);
 }
 $('market').onclick=()=>market();$('wheel').onclick=carnival;
 return {toolbar,market,carnival,refresh};
}

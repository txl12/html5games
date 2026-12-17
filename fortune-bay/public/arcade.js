import {stockValue,tradeQty,choices,actor,prizes} from './rules.js';
import {companiesFor,orderKey,tradeLimit,prizesFor} from './market.js';

const $=k=>document.getElementById(k);
const cash=v=>v.toLocaleString('zh-CN');
const sign=v=>v>0?'+'+cash(v):cash(v);
const change=q=>(q.price-q.prev)*100/q.prev;
const pct=q=>change(q)===0?'持平':(q.price>q.prev?'＋':'−')+Math.abs(change(q)).toFixed(1)+'%';
const mark=q=>q.price===q.prev?'even':q.price>q.prev?'up':'down';
export const art=n=>'<i class="illustration" aria-hidden="true" style="--ix:'+n%4*100/3+'%;--iy:'+Math.floor(n/4)*100/3+'%"></i>';
const logos=[0,11,1,2,8,3,10,14],prizeArts=[7,0,8,2,7,11,1,14];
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
  const quotes=s.market.quotes,companies=companiesFor(s);
  // Four places on the board ticker. The full exchange stays in listing order.
  const tickers=companies.length===4?companies:companies.slice().sort((a,b)=>
   Math.abs(change(quotes[b.id]))-Math.abs(change(quotes[a.id]))).slice(0,4);
  $('quotes').innerHTML=tickers.map(c=>{
   const j=c.id,q=quotes[j];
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
  if(!s.market.quotes[j])j=0;
  const sell=(s.edition===3?s.players[i].cash<=0:s.phase==='debt')&&actor(s)===i;
  selected=sell&&!s.players[i].stocks[j]?.qty?Math.max(0,s.players[i].stocks.findIndex(h=>h.qty)):j;
  side=sell?'divest':'invest';qty=0;
  panel('exchange','金湾交易所','<div id="exchange"></div>',[],'FORTUNE BAY　 /　 EXCHANGE');
  drawMarket();
 }
 function drawMarket(){
  if(mode()!=='exchange'||!state())return;
  const s=state(),companies=companiesFor(s),modern=s.edition===3;
  $('exchange').classList.toggle('expanded',modern);
  const i=player(),p=s.players[i],m=s.market,q=m.quotes[selected],c=companies[selected],h=p.stocks[selected];
  const can=mine()&&actor(s)===i;
  const emergency=!modern&&s.phase==='debt'&&can;
  if(emergency)side='divest';
  const sell=side==='divest',delta=h.qty*q.price-h.cost;
  const tabs=companies.map((v,j)=>{
   const f=m.quotes[j],own=modern&&p.stocks[j].qty;
   return '<button class="symbol '+mark(f)+'" data-company="'+j+'" aria-pressed="'+(j===selected)+'">'+art(logos[j])+
    '<strong>'+v.name+'</strong><span>'+f.price+' <em>'+pct(f)+'</em></span>'+(own?'<small title="持有 '+own+' 股">'+own+' 股</small>':'')+'</button>';
  }).join('');
  const avg=h.qty?(h.cost/h.qty).toFixed(1):'—';
  const due=companies[(s.round-1)%companies.length];
  const controls=modern?
   '<div class="quantity"><button id="orderMinus" aria-label="减少一股">−1</button>'+
   '<input id="orderQty" inputmode="numeric" pattern="[0-9]*" autocomplete="off" aria-label="股数" aria-describedby="lotLimit" maxlength="16" placeholder="股数">'+
   [1,3,5].map((n,t)=>'<button data-qty="'+t+'">+'+n+'</button>').join('')+
   '<button data-qty="3">最大</button></div>'+
   '<div class="lotRange"><input id="orderSlider" type="range" aria-label="选择股数" min="0" step="1"><b id="lotLimit"></b></div>'+
   '<div class="preview"><span id="orderCost"></span><span id="orderBalance"></span></div>':'<div class="sizes"></div>';
  const terms=modern?'掷骰前限一笔，买入只用现金。负债后可在下回合卖股还款。':
   '掷骰前限一笔，'+(s.timed?'每家公司最多买到 50 股。':'持仓按收盘价计入净值。')+'仅使用局内金币。';
  $('exchange').innerHTML='<div class="marketNews"><b>'+m.headline+'</b><span>'+m.detail+'</span></div><div class="symbols">'+tabs+'</div>'+
    '<div class="tradeBody"><section class="plot"><div class="stockName '+mark(q)+'"><b>'+c.name+' <small>'+c.code+'</small></b><strong>'+q.price+' <em>'+pct(q)+'</em></strong></div>'+
     line(q,m)+'<div class="companyNote"><b>'+q.reason+'</b><p>'+c.desc+'</p><p>关联 '+c.groups.join('、')+'　·　本轮派息 '+due.name+'</p></div></section>'+
    '<section class="order"><div class="wealth"><span>现金<b>'+cash(p.cash)+'</b></span><span>总持仓市值<b>'+cash(stockValue(s,i))+'</b></span><span>累计股息<b>'+cash(p.dividends)+'</b></span></div>'+
    '<div class="position"><span>持有 '+cash(h.qty)+' 股　均价 '+avg+'</span><b class="'+(delta<0?'down':delta?'up':'even')+'">浮动盈亏 '+sign(delta)+'</b></div>'+
    '<div class="sides"><button id="sideBuy" aria-pressed="'+(!sell)+'" '+(emergency?'disabled':'')+'>买入</button><button id="sideSell" aria-pressed="'+sell+'">卖出</button></div>'+
    controls+'<button id="order" class="gold" disabled></button><p class="orderHint" aria-live="polite"></p>'+
    '</section></div><div class="exchangeFoot"><span>'+terms+'</span><button id="returnBoard">返回棋盘</button></div>';
  $('exchange').querySelectorAll('[data-company]').forEach(b=>b.onclick=()=>{selected=+b.dataset.company;qty=0;drawMarket();});
  $('sideSell').onclick=()=>{side='divest';qty=0;drawMarket();};
  $('sideBuy').onclick=()=>{side='invest';qty=0;drawMarket();};
  $('returnBoard').onclick=close;
  if(modern)bindOrder(s,p,q,can);
  else bindPresetOrder(s,p,q,can,emergency);
 }

 function bindPresetOrder(s,p,q,can,emergency){
  const open=can&&((s.phase==='roll'&&!s.used.stock)||emergency);
  const deals=open?choices(s).filter(v=>v.a===side&&Math.floor(v.k/10)===selected):[];
  const sell=side==='divest',k=selected*10+qty,deal=deals.find(v=>v.k===k);
  const amount=deal?tradeQty(s,side,k):0,total=amount*q.price;
  const reason=emergency?'资金缺口 '+cash(Math.max(0,s.debt.amount-p.cash))+'，可分笔卖出持股。':
   !can?'请在自己行动时交易。':s.phase!=='roll'?'仅在掷骰前或需要偿债时交易。':
   s.used.stock?'本回合已交易，下回合可再次买卖。':!deal?(sell?'可卖股数不足。':
    s.timed&&p.stocks[selected].qty>=50?'已达 50 股限购。':'可用现金或可买股数不足。'):
   '成交后剩余现金 '+cash(p.cash+(sell?total:-total));
  document.querySelector('#exchange .orderHint').textContent=reason;
  document.querySelector('#exchange .sizes').innerHTML=[1,3,5,'全部'].map((v,t)=>
   '<button data-qty="'+t+'" aria-pressed="'+(qty===t)+'" '+(deals.some(x=>x.k===10*selected+t)?'':'disabled')+'>'+v+(t<3?' 股':'')+'</button>').join('');
  $('order').disabled=!deal;
  $('order').textContent=(sell?'卖出':'买入')+(deal?' '+amount+' 股　·　'+cash(total)+' 金币':'');
  $('exchange').querySelectorAll('[data-qty]').forEach(b=>b.onclick=()=>{qty=+b.dataset.qty;drawMarket();});
  $('order').onclick=()=>{
   if(!deal||state()!==s||!mine())return;
   $('order').disabled=true;act(deal);
  };
 }

 function bindOrder(s,p,q,can){
  const sell=side==='divest',verb=sell?'卖出':'买入',limit=can?tradeLimit(s,side,selected):0;
  const input=$('orderQty'),range=$('orderSlider'),minus=$('orderMinus'),submit=$('order');
  const steps=document.querySelectorAll('#exchange [data-qty]'),hint=document.querySelector('#exchange .orderHint');
  const reason=!can?'请在自己的回合交易。':s.phase!=='roll'?'请在下回合掷骰前交易。':
   s.used.stock?'本回合已交易，下回合可再次买卖。':limit?'':sell?'尚未持有这只股票。':
   p.cash<q.price?'现金不足，买股不能透支。':'买入后余额须高于破产线 '+cash(s.floor)+'。';
  input.disabled=range.disabled=!limit;
  range.max=limit;
  $('lotLimit').textContent=(sell?'可卖 ':'可买 ')+cash(limit)+' 股';
  function sync(raw,editing=false){
   const valid=/^[0-9]+$/.test(String(raw))&&Number.isSafeInteger(+raw);
   const error=raw!==''&&!valid?'请输入整数股数。':+raw>limit?'最多可'+verb+' '+cash(limit)+' 股。':'';
   qty=valid&&!error?+raw:0;
   if(!editing)input.value=qty||'';
   input.setAttribute('aria-invalid',String(!!error));
   range.value=qty;
   range.style.setProperty('--at',(limit?100*qty/limit:0)+'%');
   minus.disabled=!qty;
   steps.forEach(b=>b.disabled=qty===limit);
   const total=qty*q.price,after=p.cash+(sell?total:-total);
   $('orderCost').textContent=(sell?'收入 ':'支出 ')+cash(total);
   $('orderBalance').textContent='成交后余额 '+cash(after);
   $('orderBalance').classList.toggle('borrowed',after<0);
   submit.disabled=!qty;
   submit.textContent=verb+(qty?' '+cash(qty)+' 股　·　'+cash(total)+' 金币':'');
   hint.textContent=reason||error||(qty?'成交后持有 '+cash(p.stocks[selected].qty+(sell?-qty:qty))+' 股':
    '输入股数、点按加减或拖动滑杆');
  }
  input.oninput=()=>sync(input.value,true);
  range.oninput=()=>sync(range.value);
  minus.onclick=()=>sync(Math.max(0,qty-1));
  steps.forEach((b,t)=>b.onclick=()=>sync(Math.min(limit,qty+[1,3,5,limit][t])));
  submit.onclick=()=>{
   const current=state(),k=orderKey(selected,qty);
   if(!qty||submit.disabled||!current||!mine()||actor(current)!==player()||
      current.market.quotes[selected].price!==q.price||tradeQty(current,side,k)!==qty)return;
   submit.disabled=true;
   act({a:side,k});
  };
  sync(Math.min(limit,qty));
 }

 function carnival(){
  if(!state())return;
  pending=false;running=false;spinId++;
  panel('carnival','海港嘉年华','<div class="fairBody">'+wheelGraphic()+
   '<section class="ticketBooth"><div class="ticketCount"></div><div id="prizeText" aria-live="polite"></div><button id="spin" class="gold"></button>'+
   '<p>开局、经过起航港和每 5 轮庆典各得一张券。'+(state().edition===3||state().lots.length===56?'半程补给送 1 张，券亭送 2 张。':'')+'掷骰前每轮可抽一次。</p>'+
   '<details><summary>八种奖品 · 每种概率 12.5%</summary>'+prizesFor(state()).map(p=>'<p>'+p.name+'　'+p.desc+'</p>').join('')+'</details>'+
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

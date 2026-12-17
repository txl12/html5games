import {items,itemDetails,itemResale,rent,previewMove} from './rules.js';
import {colors} from './table.js';

// Small enamel emblems stay legible when a card is used in the landing banner.
const designs=[
 ['#3072ab','#0c335a','<circle r="14"/><path fill="#fa8560" d="M6-14 4 2-5 14-4-2Z"/><path d="m6-14-10 12 9 4Z" fill="#fff6d6"/><circle r="2" fill="#542f29"/>'],
 ['#30afaa','#084960','<path d="M-14 11V-12h6v5h5v-5h6v5h5v-5h6v23Z" fill="#d9f6e4"/><path d="M-17 7q5-4 9 0t8 0 8 0 9 0v6q-5-4-9 0t-8 0-8 0-9 0Z" fill="#28a7c1"/>'],
 ['#da8046','#842c32','<path d="m-13 10 18-18 4 4-18 18Z" fill="#ffbd57"/><path d="m-6-10 5-5 14 14-5 5-4-4-3 3-7-7 4-3Z" fill="#fff2c0"/><path d="M6 11h9m-5-5v10"/>'],
 ['#c65c84','#742652','<g transform="rotate(-23)"><path d="M-15-10h30v7a3 3 0 0 0 0 6v7h-30V3a3 3 0 0 0 0-6Z" fill="#f79889"/><path d="M8-9V9" stroke-dasharray="2 4"/><path fill="#ffe979" d="m-4-6 2 4h5L-1 1l1 5-4-3-4 3 1-5-4-3h5Z"/></g>'],
 ['#229d83','#0c4659','<path d="M0-16q6 5 14 5 1 21-14 27-15-6-14-27 8 0 14-5Z" fill="#46c592"/><path d="M0-11q5 4 10 4 0 12-10 19Z" fill="#157478" stroke="none"/><path d="m-6 0 4 4L7-5" stroke="#fff5b8" stroke-width="4"/>'],
 ['#8969cc','#382b64','<g transform="rotate(44)"><path d="M-3 0h6v8h6v4H3v4h-6Z" fill="#ffca5b"/><circle cy="-7" r="8" fill="#ffca5b"/><circle cy="-7" r="4" fill="#604092"/></g><path d="M-14-11h8m-4-4v8"/>'],
 ['#ec8b44','#833429','<path d="m-10-8-3 23M10-8l3 23M-16 15h6m20 0h6" stroke-width="3"/><rect x="-17" y="-8" width="34" height="12" rx="2" fill="#fff1cb"/><path fill="#ec4b33" stroke="none" d="M-16 3v-5l4-5h6l-7 10zM-8 3l7-10h6L-2 3zM3 3l7-10h6L9 3z"/><path d="M-9-8v-3M9-8v-3"/><circle cx="-9" cy="-14" r="3" fill="#ffcf4e"/><circle cx="9" cy="-14" r="3" fill="#ffcf4e"/>'],
 ['#3489cd','#373574','<path d="M-17 3v-5q0-10 10-10h10v-5l10 8-10 7v-5H-7q-5 0-5 5v5Z" fill="#83f4e8" stroke="#d1fff7" stroke-width="1.4"/><path d="M17-3v5q0 10-10 10H-3v5l-10-8 10-7v5H7q5 0 5-5v-5Z" fill="#ffbb43" stroke-width="1.4"/>'],
 ['#d74b69','#682043','<path d="M-17-7h7m-8 6h6m-4 6h4M8-17v6m-3-3h6"/><g transform="rotate(16)"><path d="M-3-8-8-15l7 2 5-3 6 2-6 6M-4-7q-10 8-8 15t13 7q14 0 13-9T6-7Z" fill="#ea8a22"/><path d="M-7-7H7M-5-4h11" stroke="#60352c"/><circle cx="1" cy="5" r="6" fill="#ffe888"/><path d="M1 2 4 5l-3 3-3-3Z" stroke="#b66b21" fill="#b66b21"/></g>'],
 ['#4ba28d','#0f3f63','<g transform="rotate(-12)"><rect x="-13" y="-9" width="24" height="24" rx="5" fill="#ffedbf"/><path d="M-12 10q0 4 4 4H7q4 0 4-4" stroke="#d68c42"/><g fill="#225069" stroke="none"><circle cx="-7" cy="-3" r="2.4"/><circle cx="5" cy="-3" r="2.4"/><circle cx="-1" cy="3" r="2.4" fill="#f05d37"/><circle cx="-7" cy="9" r="2.4"/><circle cx="5" cy="9" r="2.4"/></g></g><path d="M5-13q6-1 8 5M4-18q11-1 15 9" stroke="#8dfae0" stroke-width="2.7"/>']
];
export function token(k){
 const [a,b,shape]=designs[k];
 return '<i class="enamel" style="--lit:'+a+';--dark:'+b+'"><svg aria-hidden="true" viewBox="-23 -23 46 46" fill="none" stroke="#ffe7a1" stroke-linejoin="round" stroke-linecap="round" stroke-width="2">'+shape+'</svg></i>';
}
const money=n=>n.toLocaleString('zh-CN');
const esc=t=>String(t??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const direction=p=>p.direction===-1?'逆向':'正向';
const types={start:'起点',bank:'半程补给',theft:'失窃',jail:'监禁',hospital:'住院',robbery:'打劫',
 reverse:'掉转方向',event:'随机事件',tax:'缴费',fair:'市集补给',gift:'随机道具',works:'免费翻修',
 raffle:'领取抽奖券',exchange:'获赠股票',expo:'街区奖励',festival:'庆典'};
function place(s,id,i){
 const t=s.map[id],lot=s.lots[id];
 if(t.kind!=='land')return {tag:types[t.kind]||'特殊地格',detail:t.desc};
 const who=s.players[lot.owner],kind=t.grade||t.group||'地产';
 if(!who)return {tag:kind+' · 未售',detail:'待售'+kind+'　地价 '+money(t.price)};
 const name=lot.owner===i?'自己':who.name;
 const fee=who.status==='监禁'?'服刑免租':'租金 '+money(rent(s,id));
 return {tag:kind+' · '+name,detail:name+'的'+kind+'　'+lot.level+' 级　'+fee};
}
function rival(s,i,k,j,allowed){
 const q=s.players[j],me=s.players[i],m=q.model??j;
 const shield=k===8&&q.items.includes(4),amount=Math.min(3000,Math.ceil(q.cash/10));
 const status=q.out?'已出局':q.status?q.status+(q.skip?' '+q.skip+' 轮':''):q.skip?'暂停 '+q.skip+' 轮':direction(q);
 const outcome=!allowed?(q.out||q.skip||q.status?'不可选':k===7&&q.pos===me.pos?'同一格':q.cash<=0?'无现金':'不可选'):
  k===7?'换至 '+s.map[q.pos].name:shield?'保镖抵挡':'可得 '+money(amount);
 const avatar='<span class="face" style="--c:'+colors[j]+';--x:'+m%3*50+'%;--y:'+Math.floor(m/3)*100+'%"></span>';
 const info=avatar+'<span class="rivalInfo"><strong>'+esc(q.name)+'</strong><small>现金 '+money(q.cash)+' · '+esc(status)+'</small></span>'+
  '<span class="rivalResult'+(shield?' guarded':'')+'">'+esc(outcome)+'</span>';
 return {info};
}
function destination(s,i,k,c){
 const p=s.players[i],count=s.map.length;
 const {steps,to,barrier}=k===9?previewMove(s,i,c.target):
  {steps:((c.target-p.pos)*(p.direction||1)+count)%count,to:c.target};
 const t=s.map[to],site=place(s,to,i);
 const marker=k===9?c.target+' 点':'+'+steps;
 const tag=barrier?'路障 · 走 '+steps+' 格':site.tag;
 const info='<span class="step">'+marker+'</span><strong>'+esc(t.name)+'</strong><small>'+esc(tag)+'</small>';
 const headline=(barrier?'路障拦停 · ':k===6?'放置在 · ':'落点 · ')+'第 '+(to+1)+' 格 '+t.name;
 const detail=barrier?'前行 '+steps+' 格。'+site.detail:site.detail;
 return {info,headline,detail,barrier};
}
function choose(s,i,k,options,panel,confirm,back){
 const p=s.players[i],opponent=k===7||k===8;
 const legal=new Map(options.map(c=>[c.target,c]));
 const ids=opponent?s.players.map((_,j)=>j).filter(j=>j!==i):[...legal.keys()];
 const rows=new Map(),ownBlock=s.blocks?.find(b=>b.owner===i);
 const choices=ids.map(id=>{
  const c=legal.get(id);
  const row=opponent?rival(s,i,k,id,!!c):destination(s,i,k,c);
  rows.set(id,row);
  return '<button class="targetOption'+(row.barrier?' intercepted':'')+'" data-target="'+id+
   '" aria-pressed="false" '+(c?'':'disabled')+'>'+row.info+'</button>';
 }).join('');
 const hint=k===6?(s.players.length===1?'单人局会拦停自己。':'首位经过的对手会停下并结算。')+
  (ownBlock?'原路障将从'+s.map[ownBlock.id].name+'撤下。':'路障触发一次后消失。'):
  k===7?'交换位置后保留各自方向，不触发沿途和落点事件。':
  k===8?'夺取对方 10% 现金，最多 3,000。保镖卡会自动抵挡。':'指定两枚骰子的总点数。遇到路障时提前停下。';
 const from='当前位置　'+s.map[p.pos].name+' · '+direction(p);
 const prompt=opponent?'选择对手':k===6?'选择前方 1～12 格':'选择总点数';
 panel('bag',items[k].name,
  '<section class="cardPicker" data-item="'+k+'"><div class="targetHead">'+token(k)+
  '<div><strong>'+prompt+'</strong><small>持有 × '+p.items.filter(v=>v===k).length+'</small><p>'+esc(hint)+'</p></div></div>'+
  '<div class="travelFrom">'+esc(from)+'</div>'+
  '<div class="targetGrid '+(opponent?'rivals':'stops')+'" role="group" aria-label="'+prompt+'">'+choices+'</div>'+
  '<div class="targetReadout" aria-live="polite"></div>'+
  '<div class="targetActions"><button id="backToBag">返回背包</button><button class="gold" id="chooseTarget"></button></div></section>',
  [],'MERCHANT SUPPLIES');
 const root=document.querySelector('.cardPicker'),submit=root.querySelector('#chooseTarget');
 const buttons=root.querySelectorAll('[data-target]');
 let selected;
 function select(id){
  const c=legal.get(id);
  if(!c)return;
  selected=c;
  for(const b of buttons)b.setAttribute('aria-pressed',String(+b.dataset.target===id));
  const row=rows.get(id);
  const title=opponent?c.label:row.headline,desc=opponent?c.desc:row.detail;
  root.querySelector('.targetReadout').innerHTML='<strong>'+esc(title)+'</strong><small>'+esc(desc)+'</small>';
  submit.textContent=k===9?'选定 '+id+' 点':k===6?'在此放置':'选定对手';
 }
 for(const b of buttons)b.onclick=()=>select(+b.dataset.target);
 root.querySelector('#backToBag').onclick=back;
 submit.onclick=()=>{if(selected)confirm(selected);};
 select(options[0].target);
}
const offers=[
 '本回合固定前进 6 格。','抵消一次租金或税费。','下次翻修只付半价。','',
 '抵挡打劫或抢夺一次。','自动免除一次监禁。',
 '在前方 1～12 格设路障。','与对手换位，不触发地格。','夺取对方现金，上限 3,000。','指定两骰总点数 2～12。'
];
function inactive(s,p,k){
 if(s.used.item)return '本回合已用';
 if(items[k].duel&&s.players.length===1)return '仅限多人';
 if(k===7||k===8)return '暂无目标';
 if(k===6)return '暂无空位';
 if(k===9&&p.remote)return '已指定';
 return '已生效';
}
export function inventory(s,i,list,panel,confirm,shop=false){
 const p=s.players[i],modern=s.charter,n=p.items.length;
 shop=!!shop&&modern;
 const ready=list.some(m=>m.a==='roll');
 const block=s.blocks?.find(b=>b.owner===i);
 const effects=[p.compass?'本回合前进 6 格':'',p.coupon?'下次翻修半价':'',p.shield?'防潮堤保护中':'',
  p.remote?'已指定 '+p.remote+' 点':'',block?'路障在'+esc(s.map[block.id].name):''].filter(Boolean);
 const cards=shop?[6,7,8,9,4,5,0,1,2].filter(k=>items[k]&&!items[k].rewardOnly):Array.from(new Set(p.items));
 const buttons=[];
 const action=(a,k,label)=>{
  const options=list.filter(m=>m.a===a&&m.k===k),c=options[0];
  const targeted=a==='item'&&k>=6&&modern;
  const back=()=>inventory(s,i,list,panel,confirm);
  if(!c&&modern&&a==='item'&&ready)label=inactive(s,p,k);
  if(shop&&items[k].duel&&s.players.length===1)label='仅限多人';
  buttons.push(c&&(targeted?()=>choose(s,i,k,options,panel,confirm,back):()=>confirm(c)));
  return '<button data-card="'+a+'-'+k+'" '+(c?'':'disabled')+'>'+label+'</button>';
 };
 const tabs=modern?'<div class="bagTabs"><button aria-pressed="'+!shop+'">背包　'+n+' / 5</button><button aria-pressed="'+shop+'">道具店</button></div>':'';
 const cardsHtml=cards.map(k=>{
  const item=items[k],count=p.items.filter(j=>j===k).length;
  const controls=shop?action('buyItem',k,'买入 '+money(item.price)):
   (modern?action('sellItem',k,'卖出 '+money(itemResale(k))):'')+
   (item.protects?'<small>自动生效</small>':action('item',k,k===6?'选择位置':k===9?'选择点数':item.duel?'选择对手':'使用'));
  const desc=k===6&&s.players.length===1?(shop?'设路障拦停自己一次。':'前方 1～12 格设置路障，拦停自己一次并结算。'):
   shop?offers[k]:itemDetails(s,k);
  return '<article class="bagItem" data-item="'+k+'">'+token(k)+'<div><strong>'+item.name+
    (count?' <em>× '+count+'</em>':'')+'</strong><p>'+esc(desc)+'</p></div><div class="cardActions">'+controls+'</div></article>';
 }).join('');
 const note=shop?!ready?'轮到你掷骰前可买入道具。':s.used.shop?'本回合已购买，下回合可再买。':n>=5?'背包已满，可以先去背包卖掉一件。':'每回合限购一件。保镖卡与保释卡自动生效。':
  modern?'掷骰前可使用一件，按半价卖出不限件数。':'掷骰前可使用一件道具。';
 const help=!shop&&!ready?'自己的回合掷骰前可管理道具。':note;
 const body=tabs+'<div class="bagCash"><span>现金　<b>'+money(p.cash)+'</b></span>'+
    (modern&&!shop?'<span>全部卖出可得 '+money(p.items.reduce((v,k)=>v+itemResale(k),0))+'</span>':'')+'</div>'+
    '<p class="bagHint">'+help+'</p>'+(effects.length?'<p class="effects">'+effects.join(' · ')+'</p>':'')+
    '<div class="bagGrid">'+(cardsHtml||'<p>背包是空的。市集和宝箱也会送出道具。</p>')+'</div>';
 panel('bag','随身道具',modern?'<section class="supplyDeck'+(shop?' cardShop':'')+'">'+body+'</section>':body,[],'MERCHANT SUPPLIES');
 document.querySelectorAll('.bagTabs button').forEach((b,j)=>b.onclick=()=>inventory(s,i,list,panel,confirm,!!j));
 document.querySelectorAll('[data-card]').forEach((b,j)=>{if(buttons[j])b.onclick=buttons[j];});
}

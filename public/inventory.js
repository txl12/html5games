import {items,itemDetails,itemResale} from './rules.js';

// Small enamel emblems stay legible when a card is used in the landing banner.
const designs=[
 ['#3072ab','#0c335a','<circle r="14"/><path fill="#fa8560" d="M6-14 4 2-5 14-4-2Z"/><path d="m6-14-10 12 9 4Z" fill="#fff6d6"/><circle r="2" fill="#542f29"/>'],
 ['#30afaa','#084960','<path d="M-14 11V-12h6v5h5v-5h6v5h5v-5h6v23Z" fill="#d9f6e4"/><path d="M-17 7q5-4 9 0t8 0 8 0 9 0v6q-5-4-9 0t-8 0-8 0-9 0Z" fill="#28a7c1"/>'],
 ['#da8046','#842c32','<path d="m-13 10 18-18 4 4-18 18Z" fill="#ffbd57"/><path d="m-6-10 5-5 14 14-5 5-4-4-3 3-7-7 4-3Z" fill="#fff2c0"/><path d="M6 11h9m-5-5v10"/>'],
 ['#c65c84','#742652','<g transform="rotate(-23)"><path d="M-15-10h30v7a3 3 0 0 0 0 6v7h-30V3a3 3 0 0 0 0-6Z" fill="#f79889"/><path d="M8-9V9" stroke-dasharray="2 4"/><path fill="#ffe979" d="m-4-6 2 4h5L-1 1l1 5-4-3-4 3 1-5-4-3h5Z"/></g>'],
 ['#229d83','#0c4659','<path d="M0-16q6 5 14 5 1 21-14 27-15-6-14-27 8 0 14-5Z" fill="#46c592"/><path d="M0-11q5 4 10 4 0 12-10 19Z" fill="#157478" stroke="none"/><path d="m-6 0 4 4L7-5" stroke="#fff5b8" stroke-width="4"/>'],
 ['#8969cc','#382b64','<g transform="rotate(44)"><path d="M-3 0h6v8h6v4H3v4h-6Z" fill="#ffca5b"/><circle cy="-7" r="8" fill="#ffca5b"/><circle cy="-7" r="4" fill="#604092"/></g><path d="M-14-11h8m-4-4v8"/>']
];
export function token(k){
 const [a,b,shape]=designs[k];
 return '<i class="enamel" style="--lit:'+a+';--dark:'+b+'"><svg aria-hidden="true" viewBox="-23 -23 46 46" fill="none" stroke="#ffe7a1" stroke-linejoin="round" stroke-linecap="round" stroke-width="2">'+shape+'</svg></i>';
}
const money=n=>n.toLocaleString('zh-CN');
export function inventory(s,i,list,panel,confirm,shop=false){
 const p=s.players[i],modern=s.charter,n=p.items.length;
 const effects=[p.compass?'本回合前进 6 格':'',p.coupon?'下次翻修半价':'',p.shield?'防潮堤保护中':''].filter(Boolean);
 const cards=shop?[4,5,0,1,2]:Array.from(new Set(p.items));
 const buttons=[];
 const action=(a,k,label)=>{
  const c=list.find(m=>m.a===a&&m.k===k);
  buttons.push(c);
  return '<button data-card="'+a+'-'+k+'" '+(c?'':'disabled')+'>'+label+'</button>';
 };
 const tabs=modern?'<div class="bagTabs"><button aria-pressed="'+!shop+'">背包　'+n+' / 5</button><button aria-pressed="'+shop+'">道具店</button></div>':'';
 const cardsHtml=cards.map(k=>{
  const item=items[k],count=p.items.filter(j=>j===k).length;
  const controls=shop?action('buyItem',k,'买入 '+money(item.price)):
   (modern?action('sellItem',k,'卖出 '+money(itemResale(k))):'')+
   (item.protects?'<small>自动生效</small>':action('item',k,'使用'));
  return '<article class="bagItem">'+token(k)+'<div><strong>'+item.name+
    (count?' <em>× '+count+'</em>':'')+'</strong><p>'+itemDetails(s,k)+'</p></div><div class="cardActions">'+controls+'</div></article>';
 }).join('');
 const ready=list.some(m=>m.a==='roll');
 const note=shop?!ready?'轮到你掷骰前可买入道具。':s.used.shop?'本回合已购买，下回合可再买。':n>=5?'背包已满，可以先去背包卖掉一件。':'每回合限购一件，保镖卡和保释卡随身携带即可。':
  modern?'掷骰前可使用一件，按半价卖出不限件数。':'掷骰前可使用一件道具。';
 const help=!shop&&!ready?'自己的回合掷骰前可管理道具。':note;
 panel('bag','随身道具',tabs+'<div class="bagCash"><span>现金　<b>'+money(p.cash)+'</b></span>'+
    (modern&&!shop?'<span>全部卖出可得 '+money(p.items.reduce((v,k)=>v+itemResale(k),0))+'</span>':'')+'</div>'+
    '<p class="bagHint">'+help+'</p>'+(effects.length?'<p class="effects">'+effects.join(' · ')+'</p>':'')+
    '<div class="bagGrid">'+(cardsHtml||'<p>背包是空的。市集和宝箱也会送出道具。</p>')+'</div>',[],'MERCHANT SUPPLIES');
 document.querySelectorAll('.bagTabs button').forEach((b,j)=>b.onclick=()=>inventory(s,i,list,panel,confirm,!!j));
 document.querySelectorAll('[data-card]').forEach((b,j)=>{if(buttons[j])b.onclick=()=>confirm(buttons[j]);});
}

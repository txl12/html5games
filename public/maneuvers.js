// A card's target is an integer (tile, seat or dice total). The authority
// rebuilds this exact list before spending a card, even on a restored turn.
export const actionCards=[
 {name:'路障卡',price:1400,desc:'在前方 1～12 格放一个路障。首位经过的对手在此停下，照常结算。'},
 {name:'换位卡',price:1800,duel:true,desc:'与一名对手交换位置。保留各自方向，不触发沿途或落点事件。'},
 {name:'抢夺卡',price:2600,duel:true,desc:'抢走一名对手 10% 的现金，最多 3,000。保镖卡可自动抵挡。'},
 {name:'遥控骰子',price:2400,desc:'指定本次两枚骰子的总点数，范围 2～12。仍会被路障拦停。'}
];
const amountFor=p=>Math.min(3000,Math.ceil(p.cash/10));
const eligible=p=>!p.out&&!p.skip&&!p.status;
const at=(s,p,n)=>(p.pos+(p.direction||1)*n+s.lots.length)%s.lots.length;

// Resolve only the travelled part of a route. A player never collects a
// port subsidy, loose coins or a second barrier beyond the first stop.
export function previewMove(s,i,total){
 const p=s.players[i],n=s.lots.length;
 let steps=total,barrier;
 for(const block of s.blocks||[]){
  if(block.owner===i&&s.players.length>1)continue;
  const d=((block.id-p.pos)*(p.direction||1)+n)%n;
  if(d>0&&d<=steps){steps=d;barrier=block;}
 }
 return {steps,to:at(s,p,steps),...(barrier?{barrier}:{})};
}
// Estimate route value from public board information only. No dice or
// market RNG is consumed when the bot considers a different starting seat.
export function planCard(s,opts,reserve,rent,final){
 const i=s.turn,p=s.players[i],n=s.map.length;
 if(s.used.item)return;
 const benefit=(id,seat=i)=>{
  const t=s.map[id],lot=s.lots[id],q=s.players[seat];
  if(lot.owner>=0)return (lot.owner===seat?1:q.shield?0:-1)*rent(s,id);
  if(t.kind==='land')return final?0:Math.min(t.price/5,1150);
  return ({robbery:q.items.includes(4)?0:-5500,jail:q.items.includes(5)?0:-3900,
   theft:-2200,hospital:-2100,tax:q.shield?0:-1600,bank:2900,works:2200,
   exchange:1150,festival:3100,expo:2300,fair:1350,raffle:1450,gift:850})[t.kind]||0;
 };
 const ahead=(q,id)=>((id-q.pos)*q.direction+n)%n;
 // Expected position value weighted by two-dice probabilities.
 function position(seat,pos){
  const q=s.players[seat];
  let v=0;
  for(let d=2;d<=12;d++){
   const stop=(pos+d*q.direction+n)%n;
   v+=benefit(stop,seat)*(6-Math.abs(d-7));
  }
  return v/36;
 }
 const valueOf=m=>{
  const j=m.target;
  if(m.k===8){
   const q=s.players[j];
   return q.items.includes(4)?0:amountFor(q)*1.6;
  }
  if(m.k===9){
   const {to,steps}=previewMove(s,i,j);
   let gain=benefit(to);
   for(const id of [0,n/2]){
    const d=ahead(p,id);
    if(p.lastPort!==id&&d&&d<=steps)gain+=id?3200:4600;
   }
   return gain;
  }
  if(m.k===7){
   const q=s.players[j];
   return position(i,q.pos)-position(i,p.pos)+.5*(position(j,q.pos)-position(j,p.pos));
  }
  if(m.k===6&&!final){
   if(s.players.length===1)return benefit(j);
   let best=0;
   s.players.forEach((q,k)=>{
    if(k===i||!eligible(q))return;
    const d=ahead(q,j);
    if(d&&d<=10)best=Math.max(best,(-benefit(j,k)+(s.lots[j].owner===i?rent(s,j):0))*(d<6?1:.55));
   });
   return best;
  }
  return 0;
 };
 const best=list=>list.reduce((winner,m)=>{
  const score=valueOf(m);
  return !winner||score>winner.score?{m,score}:winner;
 },null);
 const held=best(opts.filter(c=>c.a==='item'&&c.k>=6));
 if(held&&held.score>=(held.m.k===8?1900:600))return held.m;
 // Leave openings between purchases and preserve a safety margin for rent.
 const expert=s.difficulty==='expert';
 if(final||p.cash<reserve+8500||s.difficulty==='friendly'||(s.round+2*i)%(expert?3:5)!==0)return;
 const shop=opts.filter(c=>c.a==='buyItem'&&c.k>=6&&!p.items.includes(c.k));
 const plan=best(shop.flatMap(m=>targets(s,i,m.k)));
 if(plan&&plan.score>=({6:1900,7:1800,8:3500,9:4100})[plan.m.k])return shop.find(c=>c.k===plan.m.k);
}

export function targets(s,i,k){
 const p=s.players[i],actions=[];
 const add=(target,label,desc)=>actions.push({a:'item',k,target,label,desc});
 if(k===6){
  const replaces=s.blocks.some(b=>b.owner===i);
  for(let d=1;d<=12;d++){
   const id=at(s,p,d);
   if(s.blocks.some(b=>b.id===id))continue;
   add(id,'在'+s.map[id].name+'设路障','前方 '+d+' 格。'+(replaces?'旧路障将被撤下。':'')+
    (s.players.length===1?'单人局会拦下你自己。':'首位经过的对手将在此停下。')+'触发一次即消失。');
  }
 }else if(k===9){
  if(!p.compass&&!p.remote)for(let n=2;n<=12;n++){
   const {to,steps,barrier}=previewMove(s,i,n);
   add(n,'锁定 '+n+' 点',(barrier?'前方有路障，实际走 '+steps+' 格。':'本回合前进 '+n+' 格。')+'将停在'+s.map[to].name+'。');
  }
 }else{
  s.players.forEach((q,j)=>{
   if(i===j||!eligible(q))return;
   if(k===7&&p.pos!==q.pos)
    add(j,'与'+q.name+'换位','你将移动到'+s.map[q.pos].name+'，对方移至'+s.map[p.pos].name+'。方向不变，不触发格子。');
   if(k===8&&q.cash>0)
    add(j,'向'+q.name+'使用抢夺卡',q.items.includes(4)?'对方持有保镖卡。本次抢夺会被抵挡，双方各消耗一张卡。':
     '从对方现金中取走 '+amountFor(q)+' 金币。'+(q.cash-amountFor(q)<=s.floor?'对方将触及破产线。':''));
  });
 }
 return actions;
}

export function playTarget(s,i,k,target){
 const p=s.players[i];
 const effect=s.interaction={id:(s.interaction?.id||0)+1,i,k,target,from:p.pos,to:p.pos};
 if(k===6){
  s.blocks=s.blocks.filter(b=>b.owner!==i);
  s.blocks.push({id:target,owner:i});effect.to=target;
  return '在第 '+(target+1)+' 格'+s.map[target].name+'设置路障';
 }
 if(k===9){
  p.remote=target;
  const {to,steps,barrier}=previewMove(s,i,target);
  effect.to=to;
  return '锁定 '+target+' 点，'+(barrier?'遇路障走 '+steps+' 格，':'')+'落点为'+s.map[to].name;
 }
 const q=s.players[target];effect.to=q.pos;
 if(k===7){
  [p.pos,q.pos]=[q.pos,p.pos];
  return '与'+q.name+'互换位置，移至'+s.map[p.pos].name;
 }
 const guard=q.items.indexOf(4);
 if(guard!==-1){
  q.items.splice(guard,1);effect.blocked=true;effect.amount=0;
  return q.name+'的保镖卡挡住了抢夺';
 }
 effect.amount=amountFor(q);q.cash-=effect.amount;p.cash+=effect.amount;
 return '从'+q.name+'手中抢得 '+effect.amount+' 金币';
}

'use strict';
import {roster as heroArt} from './art-lab/roster.js';
import './art-lab/filters.js';
import {soundAtHit,soundOn,switchSound,hush} from './battle-sound.js';
import {fxEvent,fxIdle,fxPreview,fxStudies} from './battle-fx.js';
// 烽火将星 • 客户端只提交指令，所有结算和进度均来自服务端。
const $ = s => document.querySelector(s);
const root = $('#screen'), popup = $('#popup');
const art = ['vanguard','scholar','ranger','guanyu','zhaoyun','yueying','brute','mystic'];
const signs = {
 medicine:'M11 4h10v4H11z M13 8v5C1 18 6 29 16 29S31 18 19 13V8 M12 21h8 M16 17v8',
 attack:'M5 24 23 6 29 3 26 10 9 27 M4 18 14 28 M4 28 9 23 M22 8 24 10',
 guard:'M16 3 27 7v8q-1 9-11 14Q6 24 5 15V7z M16 8v15 M10 13l6 3 6-3',
 skill:'M4 26Q5 10 16 4l-3 10 6-6 8-2-4 8-7 3 9 1Q15 28 4 26ZM3 29l12-11',
 ult:'M15 29C0 26 5 13 10 10q-1 5 2 6 6-6 3-14 9 6 7 15l5-5q4 14-9 17 6-6-1-10 1 5-2 5z',
 log:'M6 7q-5-5 0-5h18q4 0 4 4v18q0 6-5 6H7q-6-1-3-6h17q-2 5 4 6 M7 3v20 M12 9h11 M12 14h11 M12 19h6',
 menu:'M5 7h22M5 16h22M5 25h22',
 target:'M16 2v7M16 23v7M2 16h7M23 16h7M16 5a11 11 0 1 0 .01 0M16 14v4M14 16h4',
 flag:'M6 29V3m0 2q5-4 12 0 5 3 10-1l-4 8 4 7q-4 3-10 0-8-4-12 0',
 close:'M7 7 25 25M25 7 7 25',back:'M16 6 6 16l10 10M6 16h21',next:'m13 7 9 9-9 9',
 dice:'M5 5h22v22H5ZM10 10h1M21 10h1M10 22h1M21 22h1M15.5 16h1',
 help:'M16 3a13 13 0 1 0 .01 0 M11 12a5 5 0 1 1 7 5q-2 1-2 3 M16 24h.1'
};
const icon = id => `<svg aria-hidden="true" viewBox="0 0 32 32"><path d="${signs[id]}" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
let tryArt=true;
function figure(kind,body=false,gender=state.player?.gender||draft.gender) {
  const role=['vanguard','scholar','ranger'].indexOf(kind);
  if(role>=0&&['male','female'].includes(gender)){
    const tx=body?role*50:[15.4,50.6,90.2][role];
    const ty=gender==='female'?(body?100:60):0;
    return `<i class="${body?'sprite':'face'} captain" aria-hidden="true" style="--x:${tx}%;--y:${ty}%"></i>`;
  }
  if(Object.hasOwn(heroArt,kind)||kind==='machao'||tryArt&&['zhaoyun','yueying'].includes(kind))
    return `<i class="${body?'sprite':'face'} illustration ${kind} ${body?'idle':'portrait'}" aria-hidden="true"></i>`;
  const i=art.indexOf(kind);
  return `<i class="${body?'sprite':'face'}" aria-hidden="true" style="--x:${(i%4)*100/3}%;--y:${i>3?100:0}%"></i>`;
}
const esc = v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const button=(cmd,txt,cls='',val='',off=false)=>`<button type="button" data-do="${cmd}" data-value="${esc(val)}" ${cmd==='target'?'title="'+txt+'" aria-label="'+txt+'"':''} class="${cls}" ${off?'disabled':''}>${txt}</button>`;
const meter=(v,max,cls='xp')=>`<span class="meter ${cls}"><i style="width:${max?100*v/max:100}%"></i></span>`;
const wait = ms=>new Promise(r=>setTimeout(r,ms));
let state={},authMode='register',busy=false,view='camp',stage='easy',timer,modal='',polling=false,serial=0;
let growthTab='hero',section='',draft={},actor='hero',orders={},orderKey='',fast=false;
const lookup=(group,id)=>state.catalog[group].find(t=>t.id===id);
const unit=id=>state.battle.units.find(u=>u.id===id);
const action=(u,id)=>u.actions.find(a=>a.id===id);
const label=id=>lookup('formations',id).name;
const name=unit=>esc(unit.name);
const level=v=>`<small>Lv.${v}</small>`;
const current=()=>state.battle?.status==='active';
const numbers=stats=>state.catalog.stats.map(s=>`<span>${s.name}<b>${stats[s.id]}</b></span>`).join('');
function toast(msg){
  if(popup.open){let tip=popup.querySelector('.tip-error');if(!tip){tip=document.createElement('p');tip.className='tip-error';popup.append(tip)}tip.textContent=msg;return}
  $('#notice').textContent=msg; $('#notice').classList.add('visible');
  clearTimeout(timer); timer=setTimeout(()=>$('#notice').classList.remove('visible'),3500);
}
function closeModal(){stopStudy();popup.close();modal=''}
function dialog(title,content,id='info'){
  stopStudy();modal=id;
  popup.innerHTML=`<div class="dialog-head"><h2>${title}</h2>${button('close',icon('close')+'<span class="sr">关闭</span>','icon')}</div>${content}`;
  if(!popup.open)popup.showModal();
}
popup.addEventListener('cancel',()=>{stopStudy();modal=''});
async function api(route,payload){
  const started=performance.now();
  const res=await fetch('api/'+route,payload===undefined?{cache:'no-store'}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
  const json=await res.json();
  if(!res.ok) throw Object.assign(new Error(json.error),{status:res.status});
  if(json.timer){
    const serverTime=Number(res.headers.get('X-Server-Time'))||Date.now();
    json.timer.ends=(performance.now()+started)/2+json.timer.deadline-serverTime;
  }
  return json;
}
function hydrate(s){
  state=s;
  const p=s.player;
  if(!p) draft={name:'',gender:'male',job:'vanguard',deputy:'guanyu',formation:'wedge'};
  else draft={deputy:p.deputy,formation:p.formation};
  view=current()||s.room?'battle':'camp';
  stage=s.battle && !s.room?s.battle.stage:'easy';
  orderKey='';
}
async function enter(){
  try{hydrate(await api('state'));render()}
  catch(e){root.innerHTML='<div class="panel pane">连接军营失败。请检查游戏服务是否已启动。'+button('retry','重试','primary')+'</div>'}
}
async function post(route,payload={},after){
  if(busy)return;
  busy=true;serial++;
  root.setAttribute('aria-busy','true');
  try{
    const s=await api(route,payload);
    if(route==='turn'||route==='room/turn'||route==='room/claim')await animate(s);
    closeModal();hydrate(s);
    if(route==='turn'||route==='retreat')view='battle';
    if(after)after();
    render();
  }catch(e){
    if(e.status===409||e.status===401||!e.status){
      try{const fresh=await api('state');
        if(state.account||fresh.account){
          const same=current()&&state.battle?.id===fresh.battle?.id;
          closeModal();hydrate(fresh);if(same)view='battle';render();
        }
      }catch{toast('连接中断，请刷新后查看已保存的进度。');return}
    }
    toast(e.status?e.message:'响应中断，已重新读取存档。请核对战况。');
  }finally{busy=false;root.removeAttribute('aria-busy')}
}
function render(){
  const page=!state.account?'login':!state.player?'create':state.room?.status==='waiting'?'waiting':view;
  const offset=page==='setup' && root.querySelector('.roster-picks')?.scrollTop;
  stopPlayback();root.className=page;
  root.innerHTML=({login:loginPage,create:creation,camp:campPage,setup:setupPage,battle:battlePage,waiting:waitingPage})[page]();
  if(offset && $('.roster-picks'))$('.roster-picks').scrollTop=offset;
  if(current()&&$('.field'))fxIdle($('.field'),state.battle.units);
}
function loginPage(){
  const reg=authMode==='register';
  return `<div class="gate">
    <div class="title-art"><div class="title"><div class="eyebrow">三 国 演 武</div><h1>烽火将星<em>汉末</em></h1></div>
      <div class="cast">${['guanyu','zhaoyun','vanguard'].map(k=>figure(k,true)).join('')}</div>
    </div>
    <form class="panel pane login-form" id="auth">
      <div class="crest">${icon('flag')}</div>
      <h2>${reg?'初入军营':'重返战场'}</h2>
      <div class="switch">${button('auth','创建账号',reg?'on':'','register')}${button('auth','账号登录',reg?'':'on','login')}</div>
      <label>账号<input name="account" required autocomplete="username" minlength="3" maxlength="24" pattern="[a-zA-Z0-9_]{3,24}" placeholder="3–24 位字母、数字或下划线"></label>
      <label>口令<input name="password" type="password" required minlength="6" maxlength="72" autocomplete="${reg?'new':'current'}-password" placeholder="至少 6 个字符"></label>
      <button class="primary full">${reg?'创建账号':'登录游戏'} ${icon('next')}</button>
      <p class="note">非商业试玩 · 请用独立口令，角色自动存档</p>
    </form></div>`;
}
function top(title,back=false){
  return `<header><div>${back?button('camp',icon('back')+' 返回','flat'):'<span class="brand">烽火将星</span>'}</div>
  <h2>${title}</h2><div>${button('help',icon('help')+'<span>玩法</span>','flat')}${button('menu',icon('menu')+'<span class="sr">菜单</span>','flat')}</div></header>`;
}
function tiles(group,id,field){
  return `<div class="tiles">${state.catalog[group].map(t=>button(field,`${figure(t.id)}<b>${t.name}</b>`,id===t.id?'on':'',t.id)).join('')}</div>`;
}
function creation(){
  const job=lookup('jobs',draft.job);
  const exclusive=state.catalog.techniques.find(t=>t.job===draft.job&&t.gender===draft.gender);
  return top('创建主将')+`<section class="workbench"><div class="showcase">${figure(job.id,true)}<div><h1>${job.name}</h1><p>${job.desc}</p></div></div>
    <form id="create" class="panel pane sheet">
    <label>主将名<div class="inline"><input name="name" required maxlength="10" minlength="2" value="${esc(draft.name)}" placeholder="2–10 个汉字、字母或数字">${button('random',icon('dice')+'<span class="sr">随机起名</span>','icon')}</div></label>
    <div class="gender-row"><b>性别</b><div class="switch">${['male','female'].map(k=>button('gender',sexLabel(k),draft.gender===k?'on':'',k)).join('')}</div></div>
    <h3>出身</h3>${tiles('jobs',job.id,'job')}
    <div class="numbers">${numbers(job.stats)}</div>
    <div class="kit">${skillText(job)}</div>
    <p class="note">入营后可在「主将招式」学习${sexLabel(draft.gender)}专属 · ${esc(exclusive?.name)}。性别确定后无法变更。</p>
    <button class="primary full">立名入营 ${icon('next')}</button></form></section>`;
}
function fieldReason(id){
  const p=state.player,m=p.deputyData[id];
  if(m.history.length>p.transferCount)return '副将转世 '+m.history.length+' 次，超过主将 '+p.transferCount+' 次';
  if(!p.transferCount&&m.level>p.level+10)return '等级高于主将 10 级以上';
  return '';
}
function setupPage(){
  const p=state.player,dep={...lookup('deputies',draft.deputy),...p.deputyData[draft.deputy]};
  const tabs=[['all','全部'],['field','阵中'],...state.catalog.jobs.map(j=>[j.id,j.name])];
  const filter=draft.filter||'all';
  const candidates=state.catalog.deputies.filter(t=>filter==='all'||(filter==='field'?draft.deputies.includes(t.id):p.deputyData[t.id].job===filter));
  const picks=candidates.map(t=>{
    const m=p.deputyData[t.id],index=draft.deputies.indexOf(t.id);
    return button('deputy',figure(t.id)+`<b>${m.trueGeneral?'真·':''}${t.name}</b><small>${level(m.level)} ${index<0?'候补':'第 '+(index+1)+' 席'}</small>`,index>=0?'on':'',t.id)
  }).join('');
  const reason=draft.deputies.map(fieldReason).find(Boolean);
  return top('整军布阵',true)+`<section class="workbench"><div class="showcase">${figure(dep.id,true)}
    <div><h1>${dep.name}</h1><small class="tier-source">${esc(dep.tierNote||'品阶待核')}</small><p>${lookup('jobs',dep.job).name} · ${dep.desc}</p></div></div>
    <div class="panel pane sheet"><h3>随行副将　${draft.deputies.length} / ${p.maxDeputies} 席</h3>
    <p class="roster-tip">点选上阵，再点撤下。30 级开放第二席，40 级开放第三席。</p>
    <div class="switch filters">${tabs.map(([k,n])=>button('rosterFilter',n+(k==='all'?' '+state.catalog.deputies.length:''),filter===k?'on':'',k)).join('')}</div>
    <div class="tiles roster-picks">${picks||'<small class="empty-team">尚未选择副将，请切回全部选将。</small>'}</div>
    <p class="tip-error">${reason||fieldReason(dep.id)||''}</p>
    <div class="kit">${skillText(dep)}</div>
    <h3>全军阵型</h3><div class="rows">${state.catalog.formations.map(f=>button('formation',`<b>${f.name}</b> ${f.desc}`,draft.formation===f.id?'on':'',f.id)).join('')}</div>
    ${button('saveSetup','确认布阵','primary full','',!!reason||!draft.deputies.length)}</div></section>`;
}
function campPage(){
  const p=state.player,s=lookup('stages',stage),points=p.points+Object.values(p.deputyData).reduce((n,m)=>n+m.points,0);
  return top('军营')+`<section class="camp-board"><div class="panel pane profile">
    <div class="bio">${figure(p.job)}<div><h2>${name(p)} ${level(p.level)}</h2>
      <p>${lookup('jobs',p.job).name} · ${sexLabel(p.gender)}　${p.wins} 胜 · ${p.losses} 负</p></div></div>
    <div class="xp-line">经验 ${meter(p.xp,p.nextXp)}${p.nextXp?p.xp+' / '+p.nextXp:'已满级'}</div>
    <div class="numbers">${numbers(p.stats)}</div>
    <div class="inline">${button('train','武将修习'+(points?'　+'+(points):''),(points)?'gold full':'full')}${button('techniques','主将招式','full')}</div>
    <div class="pair"><div class="lineup">${p.deputies.map(id=>figure(id)).join('')}</div><div><b>${p.deputies.map(id=>name(p.deputyData[id])).join(' · ')}</b><br>${label(p.formation)} · ${p.deputies.length}/${p.maxDeputies} 席</div>${button('setup','调整阵容','')}</div>
    <div class="inline">${button('progress','转职与装备','full')}${button('bag','药囊','full')}${state.battle?button('last',icon('log')+' 战报','full'):''}</div>
    </div>
    <div class="panel pane choose"><h2>出征演武</h2>
    <div class="rows stages">${state.catalog.stages.map((t,i)=>button('stage',`<strong>${['壹','贰','叁'][i]}</strong><div><b>${t.name}</b><small>敌将 Lv.${t.level}</small></div><span>胜 · ${t.xp} 经验</span>`,stage===t.id?'on':'',t.id)).join('')}</div>
    <p class="tip">${s.desc}</p>${button('start',icon('flag')+' 出战','primary full')}
    ${button('rooms','双人约战　'+icon('next'),'full')}</div></section>`;
}
function waitingPage(){
  return top('双人约战')+`<section class="panel pane waiting-card"><h2>等待对手入场</h2>
    <p>将六位房号告诉另一位玩家</p>
    <h1>${state.room.code}</h1><p id="countdown">${clockText(state.room)}</p>
    ${button('leave','取消等待','full')}</section>`;
}


// 切换队员只切换操作焦点，各人保留已选指令。
function costLabel(a){
  const trial=a.mpSource==='pending'||a.restoreMpSource==='pending';
  if(a.id==='medicine')return '选药品';
  if(a.id==='guard'&&!a.restoreMp)return '跳过行动';
  return (a.restoreMp?'零耗·回'+a.restoreMp:a.mp?'耗 '+a.mp+' 精力':'零消耗')+(trial?'*':'');
}
function patients(id){
  return ours().filter(t=>t[id]<t[id==='hp'?'maxHp':'maxMp']);
}
function showBag(id='hp',fight=false){
  const b=state.battle;
  const data=fight?b.medicines:state.catalog.medicines;
  const count=fight?b.supplies.us[id]:state.player.inventory[id];
  const m=data[id],attr=id==='hp'?'气血':'精力';
  const canUse=fight&&count&&patients(id).length;
  const label=!count?'已用完':canUse?'选择目标':attr+'已满';
  dialog(fight?(state.room?'约战药囊':'演武药囊'):'随身药囊',`
    <div class="switch">${['hp','mp'].map(k=>button('medicineTab',k==='hp'?'气血':'精力',id===k?'on':'',k)).join('')}</div>
    <section class="vial ${id}">
      <svg viewBox="0 0 64 80" aria-hidden="true"><path fill="#b58550" stroke="#eac98b" d="M21 4h22v13H21z"/>
      <path fill="currentColor" stroke="#eac98b" stroke-width="2" d="M17 12h30v7h-5v9Q72 41 55 65Q32 83 9 65Q-8 41 22 28v-9h-5Z"/>
      <path fill="#fff6c7" opacity=".65" d="M10 51Q9 39 22 36L15 49Z"/>
      <path stroke="#ffe6ac" fill="none" stroke-width="2" d="M18 22l28 5M18 27l28-5M32 34l13 16-13 16-13-16Z"/>
      <text x="32" y="55" fill="#fff4d2" text-anchor="middle" font-size="15">${attr[0]}</text></svg>
      <div><h3>${esc(m.name)}　× ${count}</h3><p>恢复 ${m.amount} 点${attr}，不超上限</p></div>
    </section>
    <p class="note">试验规则 · 主将消耗本轮行动，可为自身或在场队友施药。按速度出手，未生效不扣药。</p>
    <p>${fight&&state.room?'约战配给只限本场，不扣随身药品。':'演武药品随角色保存，首次获得每种 '+m.initial+' 份。'}</p>
    ${fight?button('useItem',label,'primary full',id,!canUse):button('close','收好药囊','full')}`,fight?'chooseItem':'bag');
}
function selectMedicine(id){
  if(!current()||state.room?.submitted||state.room?.remaining===0||!action(unit(actor),'medicine'))return;
  const list=patients(id);
  if(!list.length||!state.battle.supplies.us[id])return;
  const t=list.find(t=>t.id===orders[actor].target)||list[0];
  orders[actor]={actor,action:'medicine',item:id,target:t.id};
  closeModal();
}
function targets(u,a){
  if(a.id==='medicine')return patients(orders[u.id].item);
  return state.battle.units.filter(t=>t.hp && (a.target==='self'?u===t:a.target==='friend'?u.side===t.side:u.side!==t.side));
}
function can(u,a){return u.hp>0&&u.mp>=a.mp&&(!u.allowedActions||u.allowedActions.includes(a.id))}
function chooseAction(u,a,prior){
  const list=targets(u,a);
  const best=a.target==='friend'?list.sort((x,y)=>x.hp/x.maxHp-y.hp/y.maxHp)[0]:list.find(t=>t.id==='e2')||list[0];
  return {actor:u.id,action:a.id,target:(list.find(t=>t.id===prior)||best).id};
}
const ours=()=>state.battle.units.filter(u=>u.side==='us'&&u.hp);
function prepare(){
  const b=state.battle;
  if(!current()||orderKey===b.id+b.round)return;
  orderKey=b.id+b.round;orders={};
  const team=ours();actor=team[0].id;
  for(const u of team){
    const skill=action(u,'skill');
    const recommend=can(u,skill)&&!u.effects.some(e=>e.source==='charge')&&(skill.target!=='friend'||['step','qi'].includes(skill.techniqueId)||team.some(t=>t.hp<t.maxHp*.75))?skill:action(u,'attack');
    // Avoid breaking our own snare with the default focus attack.
    if (recommend===skill && ['snare','confuse'].includes(skill.techniqueId)) {
      const other=targets(u,skill).find(t=>t.id!=='e2' && !Object.values(orders).some(o=>o.target===t.id));
      if (other) { orders[u.id]=chooseAction(u,skill,other.id); continue; }
      if (can(u,action(u,'attack'))) { orders[u.id]=chooseAction(u,action(u,'attack')); continue; }
    }
    orders[u.id]=chooseAction(u,can(u,recommend)?recommend:action(u,'guard'));
  }
}
function unitCard(u){
  const enemy=u.side==='them',selected=!state.room?.submitted&&current()&&orders[actor]?.target===u.id;
  const flip=enemy&&state.room?' flip':'';
  const active=!state.room?.submitted&&current()&&actor===u.id;
  const effects=u.effects.map(e=>{
    const layers=e.stacks>1?'×'+e.stacks:'';
    const duration=e.turns==null?'常驻':e.turns+'轮';
    return `<small>${esc(e.name)}${layers}${e.source==='unique'?'·':''}${duration}</small>`;
  }).join('');
  return button('unit',`
    <span class="piece${flip}">${figure(u.kind,true,u.gender||'')}</span>
    <span class="hud">
      <span class="unit-name"><b>${name(u)}</b> ${level(u.level)}</span>
      <span class="health">${meter(u.hp,u.maxHp,'hp')}<small>${u.hp}/${u.maxHp}</small></span>
      <span class="resources"><span>精 ${u.mp}/${u.maxMp}</span><span>武 ${Math.floor(u.atk*(100+(u.effects.find(e=>e.source==='might')?.value||0))/100)}</span><span>速 ${u.spd+(u.effects.find(e=>e.source==='haste')?.value||0)-(u.effects.some(e=>e.name==='迟缓')?9:0)}</span></span>
      ${effects?'<span class="effects">'+effects+'</span>':''}
    </span>${selected?'<span class="mark">'+icon('target')+'目标</span>':''}
    ${u.hp?'':'<span class="fallen">败退</span>'}`,
    'unit '+u.id+(enemy?' foe':'')+(active?' acting':'')+(selected?' selected':'')+(u.hp?'':' dead'),u.id,!u.hp);
}
function clockText(room){
  if(room.status==='waiting')return room.remaining>0?'房间有效期还剩 '+room.remaining+' 秒':'房号已过期，请取消后重建。';
  if(room.status==='finished')return room.reason;
  const status=room.submitted?'已下令，等待对方':room.otherSubmitted?'对方已下令':'等待双方下令';
  return status+(room.remaining===null?'':' · '+room.remaining+' 秒');
}
function controls(){
  const b=state.battle,r=state.room;
  const u=unit(actor),o=orders[actor],a=action(u,o.action);
  const expired=r?.remaining===0;
  if(r?.submitted)return '<div class="commands pending"><b>指令已交付，等待对方出招</b>'+(expired?button('claim','超时代行','primary'):button('go','等待对方','primary','',true))+'</div>';
  const locked=!!r?.submitted||expired;
  const valid=targets(u,a);
  return `<div class="commands">
    <div class="roster">${ours().map(t=>{
      const pick=orders[t.id];return button('actor',figure(t.kind,false,t.gender||'')+`<span><b>${name(t)}</b><small>${pick.item?esc(b.medicines[pick.item].name):action(t,pick.action).name} → ${pick.target===t.id?'自身':name(unit(pick.target))}</small></span>`,(t===u?'on ':'')+'order',t.id,locked);
    }).join('')}</div>
    <div class="moves">
      <div class="actions">${u.actions.map(t=>button('action',`${icon(t.id)}<span><b>${t.name}</b><small>${costLabel(t)}</small></span>`,(a===t?'on ':'')+t.id,t.id,locked||!can(u,t))).join('')}</div>
      <div class="action-desc">${o.item?esc(b.medicines[o.item].name)+' · 恢复 '+b.medicines[o.item].amount+(o.item==='mp'?' 精力':' 气血')+' · 余 '+b.supplies.us[o.item]+' 份':(a.id==='skill'?(u.skill.techniqueId?'招式 Lv.':'试招 Lv.')+u.skill.level+' · '+u.skill.hit+'% 命中　':'')+a.desc}</div>
      ${!u.unique.limit?'<div class="passive"><b>被动无双 · 待核</b><span>试战暂不触发</span></div>':`<div class="passive"><b>被动无双 · ${u.unique.name} ${level(u.unique.level)}</b><span>${u.unique.trigger} · ${u.unique.chance}%${u.unique.durationKind==='timed'?' · '+u.unique.durationRounds+'回合':u.unique.durationKind==='permanent'?' · 常驻':''}</span></div>`}
    </div>
    <div class="commit">
      <div class="targets">${icon('target')}${valid.map(t=>button('target',t===u?'自身':name(t),t.id===o.target?'on':'',t.id,locked)).join('')}</div>
      ${expired?button('claim','超时代行','primary full'):button('go',r?.submitted?'等待对方':'执行回合 '+icon('next'),'primary full','',locked)}
    </div></div>`;
}
function resultCard(){
  const b=state.battle,r=state.room,p=state.player,win=b.status==='win',draw=b.status==='draw';
  return `<div class="result panel pane"><div class="eyebrow">第 ${b.round} 回合</div>
    <h1>${win?'旗开得胜':draw?'平分秋色':'惜败沙场'}</h1>
    <p>${r?esc(r.reason)+' · 切磋无奖励':`主将经验 +${b.reward.xp}　副将经验 +${b.reward.allyXp}<br>专技熟练 +${b.reward.skillXp}　无双熟练 +${b.reward.uniqueXp}${win?'　军资 +'+state.catalog.progress.victory:''}${b.reward.levels?'<br>升至 '+p.level+' 级 · 属性点 +'+b.reward.points:''}`}</p>
    <div class="inline">${button('report','战报')}${r?button('leave','离开房间','primary'):button('camp','回营'+(p.points?'加点':''))+button('start','再战','primary')}</div></div>`;
}
function battlePage(){
  prepare();
  const b=state.battle,r=state.room,stageName=r?'约战 · '+r.code:lookup('stages',b.stage).name;
  const last=b.log.at(-1);
  const hint=r?clockText(r):last?esc(last.text):'先用专技集火术士。点头像调整主副将招式，再选目标。';
  return `<div class="arena ${b.units.length>4?'crowded':''}">
    <header class="battle-head"><div><b>${stageName}</b> <small>${label(state.player.formation)}</small></div>
    <h2>第 ${b.round} 回合${state.timer&&current()?'<time id="round-time">'+secondsLeft()+' 秒 · 超时自动</time>':''}</h2>
    <div>${button('report',icon('log')+'<span>战报</span>','flat')}${button('menu',icon('menu')+'<span class="sr">菜单</span>','flat')}</div></header>
    <div class="field">${b.units.map(unitCard).join('')}${current()?'':resultCard()}</div>
    <div class="ticker"><div id="line" aria-live="polite">${hint}</div>${button('speed',fast?'快进 ×3':'常速 ×1','flat')}</div>
    ${current()?controls():''}</div>`;
}

let animation;
const motion=matchMedia('(prefers-reduced-motion: reduce)');
let reduceFx=motion.matches,lowFx=(navigator.hardwareConcurrency||8)<=4;
function stopPlayback(){if(animation||document.hidden)hush();animation?.abort()}
function fxMode(){
  document.documentElement.dataset.fx=motion.matches||reduceFx?'off':lowFx?'low':'on';
  if(document.documentElement.dataset.fx==='off')stopPlayback();
}
fxMode();
motion.addEventListener('change',fxMode);
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopPlayback()});
window.addEventListener('pagehide',stopPlayback);
window.addEventListener('keydown',e=>{if(e.key==='Escape')stopPlayback()});
function numbersAtHit(event,source,dest,actor,target){
  if(source&&actor&&Number.isInteger(event.actorMp))
    source.querySelector('.resources span').textContent='精 '+event.actorMp+'/'+actor.maxMp;
  if(source&&actor&&Number.isInteger(event.actorHp)){
    actor.hp=event.actorHp;
    source.querySelector('.hp i').style.width=100*actor.hp/actor.maxHp+'%';
    source.querySelector('.health small').textContent=actor.hp+'/'+actor.maxHp;
    if(!actor.hp)source.classList.add('dead');
  }
  if(!dest||!target)return;
  if(Number.isInteger(event.targetMp))
    dest.querySelector('.resources span').textContent='精 '+event.targetMp+'/'+target.maxMp;
  if(event.item==='mp'&&event.restored||event.damage||event.heal){
    const mp=event.item==='mp',heal=event.heal;
    const val=document.createElement('b');
    val.className='delta'+(mp?' recharge':heal?' healing':'');
    val.textContent=mp?'精 +'+event.restored:heal?'+'+heal:'−'+event.damage;
    dest.append(val);
    setTimeout(()=>val.remove(),650);
  }
  if(event.damage||event.heal||Number.isInteger(event.targetHp)){
    target.hp=event.targetHp??Math.max(0,Math.min(target.maxHp,target.hp-(event.damage||0)+(event.heal||0)));
    dest.querySelector('.hp i').style.width=100*target.hp/target.maxHp+'%';
    dest.querySelector('.health small').textContent=target.hp+'/'+target.maxHp;
    if(!target.hp)dest.classList.add('dead');
  }
}
async function animate(next){
  const b=state.battle,field=$('.field');
  if(!b||!current()||b.id!==next.battle?.id||!field||document.hidden||document.documentElement.dataset.fx==='off')return;
  const queue=next.battle.log.slice(b.log.length);
  if(!queue.length)return;
  const controller=new AbortController(),{signal}=controller;
  animation=controller;
  const skip=$('[data-do="speed"]');
  skip.textContent='跳过演出';skip.dataset.do='skip';
  root.setAttribute('aria-busy','true');
  const display=Object.fromEntries(b.units.map(u=>[u.id,{...u}]));
  try{
    for(const [index,event] of queue.entries()){
      if(signal.aborted||!field.isConnected)break;
      const actor=display[event.actor],target=display[event.target];
      const source=actor?field.querySelector('.unit.'+actor.id):null;
      const dest=target?field.querySelector('.unit.'+target.id):null;
      const a=event.action==='unique'?actor?.unique:actor&&action(actor,event.action);
      $('#line').textContent=event.text;
      const badge=document.createElement('b');
      badge.className='callout'+(event.action==='unique'?' ultimate':'');
      badge.textContent=(event.action==='unique'?'无双 · ':'')+(event.item?b.medicines[event.item].name:(a?.name||''));
      if(badge.textContent)source?.append(badge);
      const time=({guard:225,unique:880,uniqueStatus:310,skill:740,attack:570,medicine:535})[event.action]||240;
      const ms=fast?Math.round(time/3):time;
      let hit=false;
      function impact(){
        if(hit||signal.aborted)return;
        hit=true;
        soundAtHit(event);
        numbersAtHit(event,source,dest,actor,target);
        field.dataset.impact=String(index);
      }
      field.dataset.step=String(index);field.dataset.event=event.action;
      await fxEvent({event,source,dest,actor,target,action:a,ms,impact,signal});
      impact();
      badge.remove();
    }
  }catch(e){
    if(!signal.aborted)console.warn('本轮演出中止，读取服务端战况',e);
  }finally{
    controller.abort();
    animation=null;
    root.removeAttribute('aria-busy');
  }
}
function showReport(){
  const b=state.battle;
  const rows=b.log.map((t,i)=>`${b.log[i-1]?.round===t.round?'':'<h3>第 '+t.round+' 回合</h3>'}<p class="${['unique','uniqueStatus'].includes(t.action)?'special':['hero','ally','ally2','ally3'].includes(t.actor)?'friendly':''}">${esc(t.text)}</p>`).join('');
  dialog('交锋战报',`<div class="logbook">${rows||'<p>战斗尚未开始。</p>'}</div>
    ${!state.room&&!current()?button('verify','校验本场回放','full'):''}`,'report');
  $('.logbook').scrollTop=$('.logbook').scrollHeight;
}
function skillText(t){
  const skill=t.skill||action(t,'skill'),u=t.unique;
  const xp=a=>a.level?' · '+(a.nextXp?'熟练 '+a.xp+'/'+a.nextXp:'已满级'):'';
  const start=`<p><b>${skill.techniqueId?'已装备':'原创试招'} · ${skill.name} ${level(skill.level||1)}</b>${xp(skill)}<br>精力 ${skill.mp} · 命中 ${skill.hit}% · ${skill.desc}</p>
    `;
  if(!u.limit)return start+'<p><b>被动无双 · 待核</b><br>暂无可靠的触发和持续资料，试战中暂不触发。</p>';
  return start+`<p><b>被动无双 · ${u.name} ${level(u.level||1)}</b>${xp(u)}<br>${u.trigger} · ${u.chance}% · 每回合至多 ${u.limit} 次<br>${u.desc}${u.durationText?'<br><span class="passive-detail">'+esc(u.durationText)+(u.sourceStatus==='unverified'?' · 试验设定，时长待核':'')+'</span>':''}</p>`;
}
const sexLabel=v=>v==='male'?'男':v==='female'?'女':'未选择';
let study;
function stopStudy(){study?.abort();study=null}
function openStudy(){
  const tile=t=>button('demo',t.name,'',t.id);
  dialog('招式演示',`<div class="tech-stage">
    <div class="field">
      <div class="unit hero"><span class="piece">${figure('machao',true)}</span></div>
      <div class="unit e1 flip"><span class="piece">${figure('zhaoyun',true)}</span></div>
      <strong id="study-name">金马超　对　赵云</strong>
    </div>
    <p class="note">点选观看特效，演示不消耗精力。招式权限和实战数值以招式簿为准。</p>
    <div class="studies">${state.catalog.techniques.filter(t=>t.source!=="C2").map(tile).join('')}</div>
    <h3>新版试招 · 旧攻略参考</h3>
    <div class="studies">${fxStudies.map(tile).join('')}</div>
    ${button('techniques','返回招式簿','full')}</div>`,'study');
  popup.scrollTop=0;
}
async function tryMove(btn){
  stopStudy();
  const currentStudy=study=new AbortController();
  const section=popup.querySelector('.tech-stage'),id=btn.dataset.value;
  section.querySelectorAll('.studies button').forEach(x=>x.classList.toggle('on',x===btn));
  const sketch=fxStudies.find(s=>s.id===id);
  section.querySelector('#study-name').textContent=btn.textContent+(sketch?' · '+sketch.desc:'');
  if(document.documentElement.dataset.fx==='off'){
    section.querySelector('#study-name').textContent=btn.textContent+' · 已关闭动态效果';return;
  }
  await new Promise(requestAnimationFrame);
  if(currentStudy.signal.aborted)return;
  try{
    await fxPreview({id,source:section.querySelector('.hero'),dest:section.querySelector('.e1'),
      ms:1400,signal:currentStudy.signal});
  }finally{if(study===currentStudy)study=null}
}
function skillBook(){
  const p=state.player,book=p.techniques;
  const scroll=popup.open?popup.scrollTop:0;
  const rows=book.options.map(t=>{
    const own=t.id==='default',label=own?'本作试招':t.gender==='any'?'暂按通用':sexLabel(t.gender)+'专属';
    const cmd=t.learned?'equip':'learn';
    const text=!t.allowed?'受限':t.equipped?'已装备':t.learned?'装备':'学习';
    return `<section class="lesson${t.equipped?' worn':''}">
      <div><b>${esc(t.name)}</b><small>${label}</small>${button(cmd,text,t.equipped?'gold':'',t.id,t.equipped||!t.allowed)}</div>
      <small>耗精 ${t.mp} · 命中 ${t.hit}%${t.learned?' · Lv.'+t.level+'　熟练 '+t.xp:''}</small>
      <p>${esc(t.desc)}</p>
    </section>`;
  });
  dialog('主将招式',`<div class="discipline">
    <div class="bio">${figure(p.job)}<div><b>${name(p)} · ${lookup('jobs',p.job).name} · ${sexLabel(p.gender)}</b>
      <p>当前招式　${esc(p.skill.name)}</p></div></div>
    ${!p.gender?'<p>旧角色可继续使用已有技能。补选性别后开放对应专属招式，仅能选择一次。</p><div class="inline">'+button('chooseGender','男','','male')+button('chooseGender','女','','female')+'</div>':''}
    <p class="note">免费学习，出战前装备一招。转职保留已学记录。性别标识参考旧版资料，通用范围及数值为试验设定。</p>
    ${button('study','演示招式特效','full')}${rows.join('')}${button('close','返回军营','full')}</div>`,'techniques');
  popup.scrollTop=scroll;
}
function training(){
  const p=state.player,side=growthTab!=='hero',t=side?p.deputyData[growthTab]:p;
  dialog('武将修习',`<div class="switch teammates">${button('growth','主将',side?'':'on','hero')}${Object.entries(p.deputyData).map(([id,m])=>button('growth',name(m),growthTab===id?'on':'',id)).join('')}</div>
    <div class="growth-label">${figure(side?growthTab:p.job)}<div><b>${lookup('jobs',t.job).name} · ${sexLabel(t.gender)} ${level(t.level)}</b>　剩余 ${t.points} 点　法抗 ${t.resist}%
    <p>${side?(t.trueGeneral?'真副将':'普通副将')+' · 资质 '+t.aptitude+'% · 成长 '+t.growthRate+'%':'升级可加点 · 加点自动保存'}</p></div></div>
    <div class="stat-table"><div><span>属性</span><span>初值</span><span>成长</span><span>加点</span><span>实值</span><span>提升</span></div>
      ${state.catalog.stats.map(({id,name,gain})=>`<div><span>${name}</span><span>${t.base[id]}</span><span>${t.growth[id]}</span><span>${t.added[id]}</span><b>${t.stats[id]}</b>${button('stat','+'+gain,'',id,t.points<=0)}</div>`).join('')}</div>
    <div class="kit">${skillText(t)}</div>
    ${side?`<div class="rank-info"><b>${t.trueGeneral?'真副将':'普通副将'} · 综合 ${t.distinction?.score??'—'}</b><p>${esc(t.distinction?.reason||'同类副将按成长优先、综合评分其次比较，并列最高者均为真。')}</p><p class="tip-error">${fieldReason(growthTab)}</p></div>`:''}
    ${side?`<details class="rebirth"><summary>副将转世 · ${t.history?.length||0} 次</summary>
    <p>副将满 ${state.catalog.maxLevel} 级后，可改换职业重新培养。</p>
    ${(t.history||[]).map(h=>`<p>Lv.${h.level}　${lookup('jobs',h.from).name} → ${lookup('jobs',h.to).name}</p>`).join('')}
    <div class="inline">${state.catalog.jobs.filter(j=>j.id!==t.job).map(j=>button('rebirth','转为'+j.name,'',j.id,t.level<state.catalog.maxLevel)).join('')}</div></details>`:''}
    ${state.catalog.testTools?button('max','试炼 · 一键满级','gold full'):''}
    ${button('close','返回军营','full')}`,'training');
  const tabs=popup.querySelector('.teammates'), active=tabs.querySelector('.on');
  if(active)tabs.scrollTop=active.offsetTop-tabs.offsetTop-tabs.clientHeight/2+active.clientHeight/2;
}
function progressPage(){
  const p=state.player,g=p.progress;
  const group=g.groups.find(t=>t.id===section)||g.groups[0];
  section=group.id;
  const scroll=popup.open?popup.scrollTop:0;
  const jobName=id=>lookup('jobs',id)?.name||esc(id);
  dialog('转职与装备',`<div class="invest-bar"><b>军资 ${g.coins}</b><span>${name(p)} · ${jobName(p.job)} ${level(p.level)}</span></div>
    <div class="numbers">${numbers(p.stats)}</div>
    <div class="progress-tabs">${g.groups.map(t=>button('progress',esc(t.name),t===group?'on':'',t.id)).join('')}</div>
    <p class="tip">${esc(group.desc)}</p>
    ${group.rows.map(t=>`<section class="invest"><b>${esc(t.name)}</b><p>${esc(t.detail)}</p><div>${t.actions.map(a=>button('invest',esc(a.label)+(a.cost?' · '+a.cost+' 军资':''),'',JSON.stringify([a.op,a.key]),!a.enabled||a.cost>g.coins)).join('')}</div></section>`).join('')}
    ${g.history.length?`<details><summary>转职历程</summary>${g.history.map(h=>`<p>Lv.${h.level}　${jobName(h.from)} → ${jobName(h.to)}</p>`).join('')}</details>`:''}
    ${button('close','返回军营','full')}`,'progress');
  popup.scrollTop=scroll;
}
function rooms(){
  dialog('双人约战',`<p>在同一服务中，使用独立浏览器会话登录另一账号并加入房间。双方按当前阵容切磋，不影响经验与胜负记录。</p>
    ${button('roomCreate','创建房间','primary full')}
    <form id="join"><label>加入房间<input name="code" required inputmode="numeric" maxlength="6" pattern="[0-9]{6}" placeholder="输入六位房号"></label><button class="full">加入约战</button></form>`);
}
function menu(){
  dialog('军令',`<p>账号　${esc(state.account)} · 自动存档</p>
    ${button('help',icon('help')+' 玩法说明','full')}
    ${button('sound',soundOn()?'关闭战斗音效':'开启战斗音效','full')}
    ${button('motion',motion.matches?'沿用系统减少动态效果':reduceFx?'启用战斗动效':'减少战斗动效','full','',motion.matches)}
    ${button('quality',lowFx?'画质 · 轻量':'画质 · 标准','full','',motion.matches||reduceFx)}
    ${button('tryArt',tryArt?'改用旧装 · 赵云与黄月英':'试装 · 赵云与黄月英','full')}
    <a class="gallery" href="art-lab/index.html" target="_blank" rel="noopener">查看武将图鉴 ↗</a>
    ${current()?button('confirmLeave',state.room?'认输':'撤退','full'):''}
    ${button('logout','退出登录','full')}`);
}
function help(){
  dialog('演武要诀',`<div class="guide">
    <h3>下令与选敌</h3><p>每回合系统先为存活的队员各拟一条指令。点头像切换主副将，选招式后点战场人物或目标名，最后点执行回合。目标先倒下时自动追击。</p>
    <h3>先手与无双</h3><p>新战局按速度行动。选择不动即放弃本轮行动，正常受击，无减伤或回精。普攻零消耗，* 表示待核试验值。旧战局按原规则打完。无双按武将专属条件自动触发，金色战报会标出触发记录。优先集火黄巾术士。</p>
    <h3>招式与控制</h3><p>在军营的主将招式中学习并装备。乱会迫使武将随机普攻，封会阻止行动，两者均不能自行用药。围时可以用药，受到直接攻击后解除。具体时长和数值采用本作试验规则。</p>
    <h3>用药</h3><p>选主将 → 用药 → 气血或精力 → 选择目标。可点自身或仍在场的队友。用药仅在生效时消耗一份。约战使用独立配给。药名、剂量、可用人物及技能效果均为试验设定。</p>
    <h3>属性与状态</h3><p>武力主物理，智谋兼顾法术攻防。破甲使防御减半，迟缓降低 9 点速度，虚弱降低 35% 输出。状态数字是剩余回合。</p>
    <h3>胜负与存档</h3><p>演武 30 回合未决或撤退均记负。每次升级得 3 点属性。关页或退出后重新登录会恢复战局。新局每轮 60 秒。双方交齐指令立刻结算，离线也计时。超时由服务器代为普攻，受控者按控制规则结算，不自动用药。自动选招为试验策略，旧局沿用原规则。</p></div>`);
}
document.addEventListener('submit',event=>{
  event.preventDefault();const f=event.target,fields=Object.fromEntries(new FormData(f));
  if(f.id==='auth')post(authMode,fields);
  if(f.id==='create')post('create',{...draft,...fields});
  if(f.id==='join')post('room/join',fields);
});
document.addEventListener('input',event=>{if(event.target.name==='name')draft.name=event.target.value});
document.addEventListener('click',async e=>{
  const btn=e.target.closest('[data-do]');
  if(btn?.dataset.do==='skip'){stopPlayback();return}
  if(!btn||busy)return;
  const {do:cmd,value:v}=btn.dataset,b=state.battle,r=state.room;
  const bid={id:r?.id||b?.id,round:b?.round||0};
  switch(cmd){
    case 'close':return closeModal();
    case 'retry':return enter();
    case 'auth':authMode=v;break;
    case 'random':draft.name=['江渡','云岫','裴照','顾长风','宁知远','柳青禾','韩惊鸿'][Math.floor(Math.random()*7)];$('#create input').value=draft.name;return;
    case 'gender':case 'job':case 'formation':draft[cmd]=v;break;
    case 'rosterFilter':draft.filter=v;$('.roster-picks').scrollTop=0;break;
    case 'deputy':{
      const ids=draft.deputies;draft.deputy=v;
      if(ids.includes(v))draft.deputies=ids.filter(id=>id!==v);
      else if(fieldReason(v))toast(fieldReason(v));
      else if(state.player.maxDeputies===1)draft.deputies=[v];
      else if(ids.length>=state.player.maxDeputies)toast('席位已满，先点选一名在阵副将撤下。');
      else ids.push(v);
      break;
    }
    case 'camp':view='camp';break;
    case 'setup':view='setup';draft={deputy:state.player.deputy,deputies:[...state.player.deputies],formation:state.player.formation};break;
    case 'saveSetup':return post('setup',{deputies:draft.deputies,formation:draft.formation});
    case 'study':return openStudy();
    case 'demo':return tryMove(btn);
    case 'techniques':return skillBook();
    case 'chooseGender':return dialog('确定角色性别',`<p>确定为「${sexLabel(v)}」后不能更改。已学技能与等级保留。</p><div class="inline">${button('techniques','取消')}${button('confirmGender','确认选择','primary',v)}</div>`);
    case 'confirmGender':return post('gender',{gender:v},skillBook);
    case 'learn':case 'equip':return post('technique',{op:cmd,id:v,revision:state.player.techniques.revision},skillBook);
    case 'train':growthTab='hero';return training();
    case 'growth':growthTab=v;return training();
    case 'progress':section=v;progressPage();return;
    case 'invest':{
      const [op,key]=JSON.parse(v);
      return post('progress',{revision:state.player.progress.revision,op,key},progressPage);
    }
    case 'rebirth':return dialog('确认副将转世',`<p>${name(state.player.deputyData[growthTab])} 将转为${lookup('jobs',v).name}，副将回到 1 级，清空本轮加点。资质、无双等级和各职业专技熟练度保留。转世次数超出主将转职次数时无法上阵。</p><div class="inline">${button('growth','取消','',growthTab)}${button('rebirthConfirm','确认转世','primary',v)}</div>`);
    case 'rebirthConfirm':return post('allyRebirth',{deputy:growthTab,job:v,revision:state.player.deputyData[growthTab].revision},training);
    case 'max':return dialog('确认满级',`<p>将主将和全体上阵副将升至 ${state.catalog.maxLevel} 级，同时升满专技和无双。已有属性点保留。此操作无法撤销。</p><div class="inline">${button('train','返回')}${button('maxConfirm','确认满级','primary')}</div>`);
    case 'maxConfirm':return post('maxLevel',{},training);
    case 'stat':return growthTab==='hero'?post('train',{stat:v},training):post('allyTrain',{stat:v,deputy:growthTab},training);
    case 'stage':stage=v;break;
    case 'start':return post('start',{stage});
    case 'rooms':return rooms();
    case 'roomCreate':return post('room/create');
    case 'confirmLeave':return dialog('确认收兵',`<p>${r?'此局将判对方获胜。':'撤退会记为一次败场。'}暂离后服务器仍按本局时限结算。</p><div class="inline">${button('close','继续战斗')}${button('leave','确认收兵','primary')}</div>`);
    case 'leave':return post(r?'room/leave':'retreat',bid);
    case 'claim':return post('room/claim',bid);
    case 'actor':actor=v;break;
    case 'unit':case 'target':{
      if(!current()||r?.submitted)return;
      const u=unit(actor),o=orders[actor],a=action(u,o.action),t=unit(v);
      if(targets(u,a).includes(t))o.target=v;
      else if(t.side==='us')actor=v;
      else return toast('当前招式不能指定该目标');
      break;
    }
    case 'bag':return showBag();
    case 'medicineTab':return showBag(v,modal==='chooseItem');
    case 'useItem':selectMedicine(v);break;
    case 'action':{
      if(v==='medicine')return showBag('hp',true);
      const u=unit(actor),a=action(u,v);
      if(can(u,a))orders[actor]=chooseAction(u,a,orders[actor].target);
      break;
    }
    case 'go':return post(r?'room/turn':'turn',{...bid,orders:Object.values(orders)});
    case 'report':case 'last':return showReport();
    case 'verify':try{
      const data=await api('replay?id='+encodeURIComponent(b.id));
      btn.textContent=data.verified?'回放一致 · '+data.turns.length+' 轮记录':'回放不一致';
    }catch(e){btn.textContent=e.message}return;
    case 'speed':fast=!fast;break;
    case 'help':return help();
    case 'menu':return menu();
    case 'sound':try{await switchSound();menu()}catch{toast('浏览器未启用音频，仍可静音游玩。')}return;
    case 'quality':lowFx=!lowFx;fxMode();menu();return;
    case 'motion':reduceFx=!reduceFx;fxMode();closeModal();break;
    case 'tryArt':tryArt=!tryArt;closeModal();break;
    case 'logout':authMode='login';return post('logout');
    default:return;
  }
  render();
});

function secondsLeft(s=state){
  return s.timer ? Math.max(0,Math.ceil((s.timer.ends-performance.now())/1000)) : null;
}
function drawTime(){
  const node=$('#round-time'),left=secondsLeft();
  if(!node||left===null)return;
  node.textContent=left?left+' 秒 · 超时自动':'自动出招中';
  node.classList.toggle('soon',left<=10);
  if(!left&&!busy){
    const go=$('[data-do="go"]');
    if(go)go.disabled=true;
  }
}
async function syncRoom(){
  const solo=!state.room&&current()&&state.timer;
  if((!state.room&&!solo)||state.room?.status==='finished'||busy||polling||document.hidden)return;
  if(solo&&secondsLeft()>0&&!forceRefresh)return;
  forceRefresh=false;
  const generation=serial;
  polling=true;
  try{
    const next=await api('state');
    if(generation!==serial||busy)return;
    if(next.room?.id!==state.room?.id||next.room?.status!==state.room?.status||
       next.battle?.id!==state.battle?.id||next.battle?.round!==state.battle?.round||
       next.battle?.status!==state.battle?.status){
      busy=true;
      try{
        closeModal();
        const thisFight=next.battle?.id===state.battle?.id;
        if(thisFight&&current()&&next.battle?.round<=state.battle.round+1)await animate(next);
        hydrate(next);
        if(thisFight&&next.battle&&!next.room)view='battle';
        render();
      }finally{busy=false}
    }else{
      state.timer=next.timer;
      drawTime();
      if(!next.room)return;
      const changed=state.room.submitted!==next.room.submitted||next.room.remaining===0;
      state.room=next.room;
      if(changed)render();
      else {const line=$('#countdown')||$('#line');if(line)line.textContent=clockText(next.room)}
    }
  }catch{if(!busy)toast('战局暂时断开，正在重连…')}
  finally{polling=false}
}
let forceRefresh=false,lastTick=0;
setInterval(()=>{
  drawTime();
  if(!document.hidden&&state.timer&&secondsLeft()===0&&performance.now()-lastTick>=850){
    lastTick=performance.now();syncRoom();
  }
},250);
setInterval(syncRoom,2000);
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){stopStudy();return}
  forceRefresh=true;
  syncRoom();
});
$('#embers').innerHTML=Array.from({length:14},(_,i)=>`<i style="left:${(i*7.5)%100}%;animation-delay:-${(i*3)%11}s;animation-duration:${6+i%6}s"></i>`).join('');
enter();





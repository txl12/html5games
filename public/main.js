import {voyageClock,mmss,voyageMs} from './voyage.js';
import {currentRevision,opening,floorMin,winMax,coins,target,jailed} from './economy.js';
import {art,createArcade} from './arcade.js';
import {hydrate,stockValue,actor,create,apply,choices,botMove,tilesFor,ticketResale,sellPrice,rent,worth,value,score,rankOrder,items,previewMove} from './rules.js';
import {lineup,guild,colors,characters,validModel,pickModel,options,newTable,difficulty,timeForBot,timeForRoll} from './table.js';
import {createSound} from './sound.js';
import {icon} from './icons.js';
import {inventory,token} from './inventory.js';
const trend=game=>game?.charter?'现金走势':'净值走势';
const $=id=>document.getElementById(id);
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const face=(i,k=s?.players[i]?.model??i)=>'<span class="face" style="--c:'+colors[i]+';--x:'+k%3*50+'%;--y:'+Math.floor(k/3)*100+'%"></span>';
const incidentIcon=k=>k===4?'<i class="incidentArt bandit"></i>':'<i class="incidentArt" style="--x:'+k%2*100+'%;--y:'+Math.floor(k/2)*100+'%"></i>';
const read=(id,fb)=>{try{return JSON.parse(localStorage.getItem('fortune-'+id))??fb;}catch{return fb;}};
const write=(id,val)=>{try{localStorage.setItem('fortune-'+id,JSON.stringify(val));}catch{toast('请启用浏览器存储以保留进度');}};
const show=(id,v)=>$(id).hidden=!v;
const money=n=>n.toLocaleString('zh-CN');
const sound=createSound(),play=k=>sound.play(k);
let mute=read('mute',false),nightMode=read('lighting','auto');
let s=null,board,loadingBoard,room=null,socket=null,mode='',local=false,night=false;
let notifyTimer,botTimer,motionTimer,diceTimer,rolling=false,until=0,reconnect=0,retry;
let nHumans=1,names=read('names',[]),config=newTable(read('cfg')),chat=[];
const timer=voyageClock();
let timedCheckpoint=0,clockStage='',finalTurnKey='';
document.querySelectorAll('[data-art]').forEach(b=>b.insertAdjacentHTML('afterbegin',art(+b.dataset.art)));
document.querySelectorAll('[data-icon]').forEach(b=>b.insertAdjacentHTML('afterbegin',icon(b.dataset.icon)));
document.addEventListener('pointerdown',()=>sound.unlock(),{once:true});
document.addEventListener('keydown',()=>sound.unlock(),{once:true});
document.addEventListener('click',e=>{if(e.target.closest('button'))play('click');});
function audio(){
 sound.mute(mute);write('mute',mute);
 document.querySelectorAll('[data-sound]').forEach(b=>{
  b.innerHTML=icon(mute?'mute':'sound');b.title=mute?'开启声音':'静音';b.onclick=()=>{mute=!mute;audio();};
 });
}
audio();sound.setMusic('title');
document.querySelectorAll('[data-full]').forEach(b=>{b.innerHTML=icon('full');b.title='全屏';b.onclick=fullscreen;});
async function fullscreen(){try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{toast('请使用浏览器的全屏选项');}}
function toast(t,ms=3000){
 $('notice').textContent=t;show('notice',true);clearTimeout(notifyTimer);notifyTimer=setTimeout(()=>show('notice',false),ms);
}
function close(){
 mode='';show('curtain',false);holdClock();
 if(local&&!rolling)queueBot();
}
function btn(label,fn,style,id){
 const b=document.createElement('button');b.innerHTML=label;b.onclick=fn;
 if(style)b.className=style;if(id)b.id=id;return b;
}
function panel(id,title,body,actions=[],kicker='FORTUNE BAY'){
 setOrbit(false);mode=id;show('curtain',true);holdClock();
 document.querySelector('.celebrate')?.remove();
 const p=$('panel');p.dataset.screen=id;p.innerHTML='<div class="kicker">'+kicker+'</div><h2>'+title+'</h2>'+body+'<div class="act"></div>';
 if(s?.timed&&s.phase!=='over'&&!['route','pause','help','stats','connecting'].includes(id)){
  const k=p.querySelector('.kicker');k.id='panelClock';k.textContent=panelTime();
 }
 p.append(btn('×',dismiss,'','dismiss'));$('dismiss').ariaLabel='关闭';
 actions.forEach(([label,fn,gold],i)=>p.querySelector('.act').append(btn(label,fn,gold?'gold':'','btn-'+id+'-'+i)));
 p.scrollTop=0;
}
function dismiss(){
 if(mode==='lobby'||mode==='connecting')return home();
 if(mode==='final')return close();
 close();
}
$('curtain').onclick=e=>{if(e.target===$('curtain'))dismiss();};
const slotName=game=>game.daily?'challenge':'game';
const dailyKey=(date,game)=>'daily-'+(game.charter?'cash-':game.revision===currentRevision?'routes-':'')+date;
function medals(score,game){
 return '<div class="medals">'+[6050,7100,8000].map(amount=>target(game,amount)).map((target,i)=>
   '<span class="'+(score>=target?'earned':'')+'"><i aria-hidden="true">★</i>'+['铜牌','银牌','金牌'][i]+'<b>'+money(target)+'</b></span>').join('')+'</div>';
}
function daily(){
 const date=new Date(Date.now()+8*3600e3).toISOString().slice(0,10);
 const cfg=options({edition:3,revision:currentRevision,mapSize:32,rounds:12,difficulty:'normal',bots:0,speed:2});
 const dayGame=create(lineup([names[0]],cfg),{...cfg,seed:Math.imul(Number(date.replaceAll('-','')),0x9e3779b1)>>>0});
 dayGame.daily=date;
 const start=()=>{dayGame.players[0].model=selfModel;write('self',selfModel);if(!names[0]?.trim())dayGame.players[0].name=guild[selfModel]+'会长';config=cfg;local=true;close();update(dayGame);};
 const slot=read('challenge',null),best=read(dailyKey(date,dayGame),0);
 const resume=slot?.s?.daily===date;
 panel('daily','每日挑战','<div class="dailyCard">'+art(0)+'<div>目标现金<b>'+money(dayGame.goal)+'</b><span>个人最佳　'+(best?money(best):'暂无')+'</span></div></div>'+medals(best,dayGame)+'<div id="castNet">'+chooser(selfModel,0)+'</div>'+
  '<p>独自经营 12 轮，最后自动卖出地产、股票和道具，按现金计分。每天北京时间零点更新，同一天的起局相同，你的选择会改变后续事件。</p>'+
  '<p>可以反复挑战。每日进度与最佳成绩保存在本机，普通对局单独存档。</p>',
  resume?[['继续第 '+slot.s.round+' 轮',()=>resumeLocal('challenge'),true],['重新挑战',start]]:[['开始挑战',start,true]],'DAILY VOYAGE　 /　 '+date);
 const select=k=>{selfModel=k;$('castNet').innerHTML=chooser(k,0);bindModels(k,0,select);};
 bindModels(selfModel,0,select);
}
function setupHome(){
 const recent=read('recent',null);
 const resume=!!recent&&(recent==='local'?!!read('game',null):!!read('session',null));
 show('resume',resume);$('local').classList.toggle('gold',!resume);
 $('hub').hidden=location.pathname==='/';
}
function home(){
 saveLocal();
 clearTimeout(retry);clearTimeout(botTimer);clearTimeout(motionTimer);clearTimeout(diceTimer);
 if(socket){send({type:'leave'});socket.close();socket=null;}
 s=null;room=null;chat=[];local=false;rolling=false;reconnect=0;
 close();show('home',true);show('game',false);show('loading',false);show('notice',false);
 history.replaceState(null,'',location.pathname);setupHome();sound.setMusic('title');
}
function resume(){
 if(read('recent',null)==='local')return resumeLocal();
 const ticket=read('session',null);
 if(ticket)connect({type:'resume',...ticket});
}
function resumeLocal(key='game'){
 const slot=read(key,null);if(!slot?.s)return toast('暂无存档');
 nHumans=slot.s.players.filter(p=>!p.bot).length;
 local=true;config=options({...slot.config,mapSize:slot.s.lots.length,timed:slot.s.timed},nHumans);close();update(slot.s);
}
function help(){
 const fresh=!s||s.revision===currentRevision,modern=!s||s.charter;
 panel('help','金湾商会手册','<p>每人开局 '+money(fresh?opening:1800)+' 金币，净值等于现金、地产和持股市值之和。'+(fresh?'每局随机生成路线、地名与事件格，地价从 600 到 9,000 金币':'本局沿用旧版地图与物价')+'，省会和都会地价最高，县城、郡县和小镇适合低成本起步。</p>'+
 '<h3>三种赛制</h3><p>限时局共 20 分钟，到点打完本轮，剩余席位各有 12 秒。轮次局可选 12、20、32 轮。'+(modern?'这两种模式按清算后的现金排名，单人有现金目标。股票按收盘价、地产按市值七折、道具按半价自动卖出，剩余抽奖券每张折现 '+ticketResale+'。':'旧局按净值排名，单人有净值目标。')+'吃鸡局不限时，资产保留，率先达到净值获胜线或成为最后一名幸存者即可赢，单人需达到目标。多人局只剩一人都会提前结束。</p>'+
 '<h3>银行与破产</h3><p>租金等强制支出超出现金时，银行自动垫付，欠款显示为负余额。每轮结算时按未还款的 3% 收息，向上取整。后续收入优先抵债。现金余额等于或低于破产线时立即出局。买地、翻修、收购和买股不能透支或触及破产线。</p>'+
 '<h3>路上有风险</h3><div class="hazardGuide">'+['遭窃 · 损失 '+(fresh?'2,200':'220')+' 金币','住院 · 跳过一次行动','监禁 · 跳过两次行动','掉头 · 反向前进至下次掉头',...(fresh?['打劫 · 掉落 1,000～4,800 金币，送往最近的医院住院 1～3 回合。下一位路过且未停在此格的玩家可捡走金币。']:[])].map((l,i)=>'<div>'+incidentIcon(i)+l+'</div>').join('')+'</div>'+
 (modern?'<h3>道具与监禁</h3><p>掷骰前打开「道具」，可买入一件、使用一件，或按半价逐件卖出。背包最多五件。保镖卡能挡住一次打劫或抢夺，打劫时也无需住院，保释卡能免除监禁，遇险自动消耗一张。服刑至下次能行动前，停收租金、游客收入、股息和赠券，欠款继续计息。住院不影响收益。</p>':'')+
 (modern?'<h3>四张互动卡</h3><p>路障卡可放在前方 1～12 格。每人一个，新路障替换旧的。第一个经过的对手在此停下并触发该格，单人局会拦下自己。换位卡只交换两人位置，方向不变，不触发经过或停留的奖励和惩罚。抢夺卡抢走对方现金的 10%，向上取整，最多 3,000。住院、服刑、破产的对手不能成为目标。遥控骰子可指定两骰合计 2～12 点，仍会被路障拦下。</p>':'')+
 '<h3>三个目的地</h3><p>中国江城双桥 64 格，横跨两座江桥。美国自由港湾 56 格，韩国海云港 32 格。地名和建筑随目的地变化。起点和对岸银行交替提供补给，折返同一站不能重复领。点轮数查看前方 12 格或整张路线，点视角按钮锁定玩家或查看全图。拖动平移，双指缩放和转动，电脑上可用滚轮缩放、鼠标右键或按住 Shift 拖动旋转。点「旋转」可微调方位和俯角，Q、E 转向，R 回正。</p>'+
 '<h3>置业和收租</h3><p>在空地停留可以买入。地产可翻修至三级，同街区多一处租金加 25%，集齐额外加 20%。掷骰前可各使用一次道具、翻修或发起收购，收购需卖家同意。卖给商会可收回市值的 70%。</p>'+
 '<h3>交易所和嘉年华</h3><p>掷骰前可主动买卖一笔，不能在交租时紧急卖股。8 家公司轮流派息，股价受消息和街区开发影响。每回合掷骰前可用免费券抽一次奖。停留工坊可免费翻修，证交所赠股，券亭送两张券。</p>'+
 '<h3>暂停与存档</h3><p>本机可轮流操作，菜单、手册、走势面板和切到后台时暂停。联机操作限时 65 秒，收购答复限时 25 秒，超时由机器人代打，全员离开才会暂停。旧档按原有赛制继续。</p>'+
 '<p>空格掷骰或结束回合，S 打开股市，L 打开抽奖，Esc 返回。</p>',[['知道了',close,true]],'HOW TO PLAY');
}
function stepper(label,key,v,lo,hi){
 return '<div class="row"><strong>'+label+'</strong><div><button aria-label="减少'+label+'" id="'+key+'Minus" '+(v===lo?'disabled':'')+'>−</button><em id="'+key+'Value">'+v+'</em><button aria-label="增加'+label+'" id="'+key+'Plus" '+(v===hi?'disabled':'')+'>＋</button></div></div>';
}
function tabs(label,key,values,labels){
 const selected=key==='rounds'&&config.timed?'time':config[key];
 return '<div class="row"><strong>'+label+'</strong><div>'+values.map((v,i)=>'<button data-opt="'+key+'" data-v="'+v+'" class="'+(v===selected?'picked':'')+'">'+labels[i]+'</button>').join('')+'</div></div>';
}
const mapNames={64:'中国 · 江城双桥',56:'美国 · 自由港湾',32:'韩国 · 海云港'};
const routeTitle=(n,modern)=>modern?mapNames[n]:n===56?'环湾航线':'经典海港';
const matchLabel=cfg=>routeTitle(cfg.mapSize,cfg.edition===3)+' '+(cfg.mapSize||32)+' 格 · '+(cfg.survival?'吃鸡模式':cfg.timed?'20 分钟':cfg.rounds+' 轮');
const seatModels=Array.from({length:6},(_,i)=>i);
let chosenSeat=0,selfModel=0;
function chooseDefaults(){
 const stored=read('models',[]);
 for(let i=0;i<6;i++)seatModels[i]=pickModel(seatModels.slice(0,i),stored[i]);
 selfModel=validModel(read('self',0))?read('self',0):0;
}
chooseDefaults();
function displayCase(target,params){
 import('./showcase.js').then(m=>m.mountCase(target,params)).catch(()=>{
  if(target?.isConnected)target.innerHTML=params.tile?art(11):face(params.seat,params.model);
 });
}
function chooser(model,seat,blocked=[]){
 return '<section class="casting"><div class="modelBase"><div id="miniature"></div><b>'+characters[model]+'</b></div><div class="cast">'+
  characters.map((name,k)=>'<button type="button" data-model="'+k+'" aria-pressed="'+(model===k)+'" '+(blocked.includes(k)?'disabled':'')+'>'+face(seat,k)+'<small>'+name+'</small></button>').join('')+'</div></section>';
}
function bindModels(model,seat,change){
 displayCase($('miniature'),{model,seat});
 document.querySelectorAll('[data-model]').forEach(b=>b.onclick=()=>change(+b.dataset.model));
}
function bounds(){
 const field=(id,name,lo,hi,v)=>'<label><span>'+name+'</span><span class="moneyBox">'+(id==='floor'?'<button id="sign" type="button" title="切换正负">±</button>':'')+
  '<input type="number" step="1" id="'+id+'" inputmode="decimal" min="'+lo+'" max="'+hi+'" value="'+v+'"></span></label>';
 return '<div class="thresholds">'+field('floor','破产线 · 现金',floorMin,opening-1,config.floor)+(config.survival?field('ceiling','获胜线 · 净值',opening+1,winMax,config.ceiling):'')+
  '</div><div id="limitsHint" class="matchNote"></div>';
}
// Three miniature skyline illustrations. The silhouette stays legible on a narrow screen.
function postcard(country){
 const skyline={
  cn:'<path fill="#326161" d="M0 31Q15 21 26 29L57 36Q92 21 120 27V48H0Z"/><path fill="#dc5743" d="M37 39V21H54V39M40 23V14H51V23M43 13V6H48V13"/><path fill="#fbd872" d="M40 28H43V37H40ZM45 28H48V37H45ZM50 28H53V37H50ZM42 18H45V22H42ZM47 18H50V22H47Z"/><path fill="#273c43" d="M45 0Q47 11 57 10Q53 16 46 14Q39 16 34 10Q43 11 45 0M40 13L51 13Q54 19 62 18Q55 23 45 21Q35 23 29 18Q38 19 40 13M37 22H54Q60 27 66 25Q60 32 46 29Q32 32 25 25Q33 27 37 22"/><path fill="none" stroke="#ffe0a4" stroke-width="1.6" d="M67 40Q87 14 111 40M59 38H120"/><path fill="#c53326" d="M75 18H78V44H75ZM102 18H105V44H102ZM60 32H120V35H60Z"/>',
  us:'<path fill="#406487" d="M0 17H10V30H18V24H23V38H40V27H50V15H60V21H67V35H87V11H94V22H100V14H107V24H113V18H120V49H0Z"/><path fill="#183556" d="M51 46V32H60V24H65V16H69V10H72L74 0L76 10H79V16H83V40H89V29H94V24H102V38H114V46Z"/><path stroke="#f9d9a3" stroke-dasharray="2 2" stroke-width="2" d="M72 16V39M77 16V39M66 28V39M97 28V39"/><path fill="#206c67" d="M23 42V38H27L31 24L24 11L22 10L23 6L26 7L25 10L34 20L31 16L28 14L32 14L31 11L34 13L36 9L37 13L41 11L40 14L44 14L39 17L38 20L44 24L47 22L46 30L41 28L44 38H49V43Z"/><path fill="#ffb52c" d="M24 0L27 6L21 6Z"/>',
  kr:'<path fill="#746382" d="M0 38Q23 31 48 28Q73 16 100 31L120 36V50H0Z"/><path fill="#f9edd8" d="M70 31L71 7H74L76 31Z"/><path stroke="#a6405a" stroke-width="1.6" d="M73 2V14M70 19H76M71 23H76"/><path fill="#395068" d="M66 10H80L78 15H68Z"/><path fill="#a45a48" d="M15 44V32H49V44Z"/><path fill="#ffe2ba" d="M18 33H24V42H18ZM27 33H36V42H27ZM39 33H46V42H39Z"/><path fill="#344565" d="M10 25Q18 27 21 20H42Q46 27 54 25Q50 31 60 32Q49 37 32 33Q17 37 4 32Q14 30 10 25"/><path stroke="#7a424d" stroke-width="2.5" d="M103 44L106 26L97 18M106 26L115 20"/><g fill="#ffb5c9"><circle cx="97" cy="17" r="9"/><circle cx="111" cy="12" r="10"/><circle cx="117" cy="21" r="8"/><circle cx="90" cy="23" r="5"/></g>'
 };
 return '<svg class="postcard" viewBox="0 0 120 46" aria-hidden="true" preserveAspectRatio="xMidYMid slice"><circle cx="'+(country==='us'?53:85)+'" cy="15" r="11" fill="#fff5c2"/>'+skyline[country]+'<path fill="#14354a" d="M0 39Q46 46 120 38V50H0Z"/><path stroke="#ffc079" d="M64 41H88M47 43H70M12 41H29M87 44H98"/></svg>';
}
function settings(n){
 const maps=[[64,'cn','江城双桥','中国 · 64 格'],[56,'us','自由港湾','美国 · 56 格'],[32,'kr','海云港','韩国 · 32 格']];
 const kind=config.survival?'last':config.timed?'time':'rounds';
 const types=[['time','20 分钟'],['rounds','轮次'],['last','吃鸡']];
 return '<div class="routes">'+maps.map(([v,j,title,detail])=>'<button data-opt="mapSize" data-v="'+v+'" aria-pressed="'+(config.mapSize===v)+'">'+postcard(j)+'<span>'+title+'<small>'+detail+'</small></span></button>').join('')+'</div>'+
  '<div class="routeHint"><span>每局随机路线</span><b>本金 30,000</b></div>'+
  '<div class="row"><strong>赛制</strong><div>'+types.map(([v,txt])=>'<button data-opt="mode" data-v="'+v+'" class="'+(v===kind?'picked':'')+'">'+txt+'</button>').join('')+'</div></div>'+
  (kind==='rounds'?tabs('轮数','rounds',[12,20,32],['12 轮','20 轮','32 轮']):'')+
  '<div class="matchNote">'+(config.survival?(n+config.bots>1?'其他人全部破产或率先达到获胜线即可胜出。':'单人挑战获胜线，破产则挑战失败。'):config.timed?'计时结束打完本轮，自动变现后按现金排名。仅剩一人提前胜出。':'达到指定轮数，自动变现后按现金排名。仅剩一人提前胜出。')+'</div>'+
  bounds()+
  stepper('机器人','bots',config.bots,0,6-n)+
  '<div class="row"><small>共 '+(n+config.bots)+' / 6 席'+(n+config.bots===1?'　单人挑战':'')+'</small><div><button id="none">不添加</button><button id="fill">补满 6 席</button></div></div>'+
  tabs('难度','difficulty',Object.keys(difficulty),Object.values(difficulty))+
  tabs('动画','speed',[1,2,3],['常速','2 倍','3 倍']);
}
function limitsValid(){
 const ids=config.survival?['floor','ceiling']:['floor'];
 for(const id of ids){
  const input=$(id);
  if(!input||!input.isConnected||input.offsetParent===null)continue;
  if(!input.value.trim()||!input.validity.valid||!Number.isSafeInteger(input.valueAsNumber)){
   $('limitsHint').textContent=(id==='floor'?'破产线':'获胜线')+'请填 '+input.min+' 到 '+input.max+' 的整数。';
   $('limitsHint').classList.add('invalid');
   return false;
  }
  config[id]=input.valueAsNumber;
 }
 $('limitsHint').classList.remove('invalid');
 $('limitsHint').textContent='现金 ≤ '+money(config.floor)+' 时破产。负余额每轮计息 3%，收入自动还贷。';
 return true;
}
function bindConfig(n,refresh){
 const change=(key,v)=>{
  if(!limitsValid())return;
  const next=key==='mode'?{timed:v==='time',survival:v==='last'}:{[key]:v};
  const scroll=$('panel').scrollTop;
  config=options({...config,...next},n);refresh();
  $('panel').scrollTop=scroll;
 };
 $('none').onclick=()=>change('bots',0);$('fill').onclick=()=>change('bots',6-n);
 $('botsMinus').onclick=()=>change('bots',config.bots-1);$('botsPlus').onclick=()=>change('bots',config.bots+1);
 document.querySelectorAll('[data-opt]').forEach(b=>b.onclick=()=>change(b.dataset.opt,Number(b.dataset.v)||b.dataset.v));
 $('sign').onclick=()=>{$('floor').value=-Number($('floor').value||0);if(limitsValid()&&mode==='lobby')refresh();};
 for(const id of ['floor','ceiling'])if($(id)){
  $(id).oninput=limitsValid;
  $(id).onchange=()=>{if(limitsValid()&&mode==='lobby')refresh();};
 }
 limitsValid();
}
function setup(){
 config=options(newTable(config),nHumans);
 const selected=chosenSeat=Math.min(chosenSeat,nHumans-1);
 const model=seatModels[selected];
 const scroll=mode==='setup'?$('panel').scrollTop:0;
 panel('setup','本机开局','<div class="prep"><section class="crewPane"><div class="slotTitle"><b>选择角色</b><span>玩家 '+(selected+1)+'</span></div>'+chooser(model,selected)+
  stepper('真人','human',nHumans,1,6)+
  '<div class="nameRow">'+Array.from({length:nHumans},(_,i)=>'<div class="person"><button data-seat="'+i+'" class="'+(i===selected?'chosen':'')+'" aria-label="选择玩家 '+(i+1)+' 的角色">'+face(i,seatModels[i])+'</button><input class="nick" aria-label="玩家 '+(i+1)+'" maxlength="8" value="'+esc(names[i])+'" placeholder="'+guild[seatModels[i]]+'会长"></div>').join('')+'</div>'+
  (nHumans>1?'<p class="seatHint">点下方头像切换玩家，选同一角色会互换。</p>':'')+
  '</section><section class="rulesPane">'+settings(nHumans)+'</section></div>',
  [...(read('game',null)?[['继续本机存档',()=>resumeLocal()]]:[]),['开始比赛',()=>{
    if(!limitsValid())return;
    write('names',names);write('cfg',config);write('models',seatModels);
    local=true;close();update(create(lineup(Array.from({length:nHumans},(_,i)=>names[i]),config,seatModels),config));
  },true]],'LOCAL GAME');
 $('panel').scrollTop=scroll;
 document.querySelectorAll('.nick').forEach((el,i)=>el.oninput=()=>names[i]=el.value);
 document.querySelectorAll('[data-seat]').forEach(b=>b.onclick=()=>{chosenSeat=+b.dataset.seat;setup();});
 bindModels(model,selected,k=>{
  const other=seatModels.indexOf(k);
  seatModels[other]=model;seatModels[selected]=k;setup();
 });
 $('humanMinus').onclick=()=>{nHumans--;setup();};$('humanPlus').onclick=()=>{chosenSeat=nHumans++;setup();};
 bindConfig(nHumans,setup);
}
function newNet(join=false,code=''){
 const submit=()=>{
  const name=$('nickname').value.trim();write('nick',name);write('self',selfModel);
  if(join){
   const id=$('pin').value.trim();if(!/^[0-9]{4}$/.test(id))return toast('请输入四位数字房间码');
   connect({type:'join',code:id,name,model:selfModel,token:read('key-'+id,null)});
  }else connect({type:'create',config:{...config,bots:0},name,model:selfModel});
 };
 panel('net',join?'加入房间':'创建房间','<div id="castNet">'+chooser(selfModel,0)+'</div><p>你的商会昵称</p><div class="nameRow"><input id="nickname" maxlength="8" placeholder="留空使用默认昵称" value="'+esc(read('nick',''))+'"></div>'+
 (join?'<p>房间码</p><div class="nameRow"><input maxlength="4" id="pin" inputmode="numeric" pattern="[0-9]{4}" placeholder="输入四位数字房间码" value="'+esc(code)+'"></div><p>若角色已被选择，将分配空闲角色，可在房间更换。</p>':'<p>开局前可以设置地图、赛制、破产线和机器人。最多 6 人。</p>'),
 [[join?'加入房间':'创建房间',submit,true],...(join&&!code&&read('session',null)?[['重连上次的房间',()=>connect({type:'resume',...read('session',null)})]]:[])],'ONLINE TABLE');
 const select=k=>{selfModel=k;$('castNet').innerHTML=chooser(k,0);bindModels(k,0,select);};
 bindModels(selfModel,0,select);
 if(join)$('pin').oninput=e=>{e.target.value=e.target.value.replace(/[^0-9]/g,'');};
 if(!matchMedia('(pointer: coarse)').matches)$(join?'pin':'nickname').focus();
 $('panel').onkeydown=e=>{if(mode==='net'&&e.key==='Enter'&&!e.isComposing)submit();};
}
function copyLink(){
 const url=new URL(location.pathname,location.href);url.searchParams.set('room',room.code);
 const fallback=()=>{
  const inp=document.createElement('input');inp.value=url.href;inp.readOnly=true;$('panel').append(inp);inp.select();
  if(document.execCommand('copy')){inp.remove();toast('已复制邀请链接');}else toast('请复制选中的链接');
 };
 if(navigator.clipboard?.writeText)navigator.clipboard.writeText(url.href).then(()=>toast('已复制邀请链接')).catch(fallback);else fallback();
}
const roomBar=()=>'<div class="bar"><span class="code">'+room.code+'</span><button id="invite">复制邀请链接</button></div>';
function lobby(){
 const host=room.host===room.seat,n=room.names.length,row=lineup(room.names,config,room.models);
 const model=row[room.seat].model??room.seat;
 const scroll=mode==='lobby'?$('panel').scrollTop:0;
 const blocked=row.filter((p,i)=>i!==room.seat&&!p.bot).map(p=>p.model);
 const rules=host?settings(n):'<div class="guestRules">'+art(config.survival?5:0)+'<h3>'+matchLabel(config)+'</h3><p>破产线 '+money(config.floor??0)+(config.survival?' · 获胜线 '+money(config.ceiling):'')+'</p><p>'+difficulty[config.difficulty]+'　·　'+config.speed+' 倍速</p></div>';
 panel('lobby',host?'等候开局 · 房主':'等候房主开局','<div class="prep"><section class="crewPane">'+roomBar()+chooser(model,room.seat,blocked)+'<div class="people">'+Array.from({length:6},(_,i)=>{
  const p=row[i];return p?'<div>'+face(i,p.model)+'<b>'+esc(p.name)+'</b><small class="sub">'+(p.bot?'机器人':i===room.seat?'我':i===room.host?'房主':'已加入')+'</small></div>':'<div class="empty">等待加入</div>';
 }).join('')+'</div></section><section class="rulesPane">'+rules+'</section></div>',
 host?[['离开',home],['开始比赛',()=>{if(limitsValid())send({type:'start',config});},true]]:[['退出房间',home]],'ONLINE TABLE');
 $('panel').scrollTop=scroll;
 $('invite').onclick=copyLink;
 bindModels(model,room.seat,k=>{write('self',k);selfModel=k;send({type:'model',model:k});});
 if(host)bindConfig(n,()=>send({type:'config',config}));
}
function send(m){if(socket?.readyState===1)socket.send(JSON.stringify(m));}
function connect(m){
 if(!s)panel('connecting','正在连接','<p>正在连接金湾商会…</p>');
 local=false;
 const url=new URL('ws',location.href);url.protocol=url.protocol==='https:'?'wss:':'ws:';
 const c=socket=new WebSocket(url),deadline=setTimeout(()=>{if(c.readyState===0)c.close();},10000);
 c.onopen=()=>{if(socket===c)send(m);};
 c.onclose=e=>{
  clearTimeout(deadline);if(socket!==c)return;
  if(e.code!==4001&&room&&reconnect++<6){
   toast('连接断开，尝试回到原席位…');
   retry=setTimeout(()=>connect({type:'resume',code:room.code,token:room.token}),minRetry());return;
  }
  home();toast(e.code===4001?'这个席位已在另一处上线':'连接失败，请稍后重试或使用本机模式');
 };
 c.onmessage=e=>{
  if(socket!==c)return;
  const v=JSON.parse(e.data);
  if(v.type==='error'){if(mode==='connecting'||reconnect)home();toast(v.text);return;}
  if(v.type==='alert')return toast(v.text);
  if(v.type==='chat'){
   const line=room.names[v.i]+'　'+v.text;chat.push(line);chat=chat.slice(-30);toast(line,5100);return;
  }
  if(v.type!=='room')return;
  reconnect=0;const prev=room;room=v;config=v.config;until=Date.now()+v.timeout;
  history.replaceState(null,'',location.pathname);write('key-'+v.code,v.token);
  if(!v.state){
   if(config.revision!==currentRevision)config=options(newTable(config),v.names.length);
   clearTimeout(motionTimer);s=null;rolling=false;show('game',false);show('home',true);
   if(prev&&prev.names.length<v.names.length)play('join');lobby();return;
  }
  if(!s||mode==='connecting'||mode==='lobby')close();
  if(v.state.phase==='over'){
   write('recent',read('game',null)?'local':null);write('session',null);
  }else{
   write('session',{code:v.code,token:v.token});write('recent','net');
  }
  if(s&&prev?.rev===v.rev){if(s.timed){s.remainingMs=v.state.remainingMs;timer.sync(s.remainingMs);paintClock();}if(!rolling)render();return;}
  const action=s?v.last:null;
  update(v.state,action,v.delay);
 };
}
function minRetry(){return Math.min(3000,700*reconnect);}
function pause(){
 panel('pause','比赛菜单','<p>'+matchLabel(config)+' · '+difficulty[config.difficulty]+' · '+(local?'本机自动存档。菜单打开时比赛暂停。'+(s.timed?'剩余 '+mmss(timer.left())+'。':''):'联机比赛仍在进行，超时由机器人接管。')+'</p>',
 [['继续比赛',close,true],['玩法',help],['切换全屏',fullscreen],['切换昼夜',lighting],['保存并离开',home],[trend(s),analysisPanel]]);
}
function lighting(){
 nightMode=nightMode==='auto'?(night?'day':'night'):nightMode==='night'?'day':'auto';
 write('lighting',nightMode);displayTime();board?.set(s,null,config.speed,night);
 toast({auto:'自动昼夜',night:'灯火夜湾',day:'晴日海湾'}[nightMode]);
}
function displayTime(){
 night=nightMode==='auto'?Math.floor((s.round-1)/4)%2===1:nightMode==='night';
 $('day').innerHTML=icon(night?'moon':'sun');sound.setMusic(night?'night':'day');
}
function setSpeed(){
 if(!local&&s)return toast('联机节奏由房主在开局前设置');
 if(rolling)return;
 config.speed=config.speed%3+1;if(!s.daily)write('cfg',{...read('cfg'),speed:config.speed});$('speed').textContent=config.speed+'×';queueBot();
}
const myTurn=()=>s&&s.phase!=='over'&&!rolling&&(local?!s.players[actor(s)].bot:room.seat===actor(s));
const me=()=>local?(myTurn()?actor(s):0):room.seat;
const arcade=createArcade({state:()=>s,player:me,mode:()=>mode,panel,close,mine:myTurn,act,play,toast});
const hazards={
 robbery:[4,'遭遇打劫','掉落金币 · 送医 1～3 回合'],theft:[0,'遭窃'],hospital:[1,'住院','跳过一次行动'],
 jail:[2,'监禁','跳过两次行动'],reverse:[3,'掉头','行进方向反转']
};
let incidentTimer,viewMode='auto',watchSeat;
function riskText(kind){
 if(kind==='theft')return '损失 '+money(coins(s,220))+' 金币';
 if(kind==='robbery'&&s.droppedGold)return '经过可捡 '+money(s.droppedGold)+' 金币';
 return hazards[kind]?.[2];
}
function warnOnLanding(){
 const move=s.move,t=tilesFor(s)[move.to],p=s.players[move.i],h=hazards[t?.kind];
 if(!p||(!h&&!p.out&&!move.pickedUp&&!move.barrier))return;
 let label=p.out?'破产':h?.[1]||(move.barrier?'路障拦停':'拾取金币');
 let note=p.out?'余额已触及破产线':riskText(t.kind);
 if(move.blocked){
  label=move.blocked==='guard'?'保镖卡生效':'保释卡生效';
  note=move.blocked==='guard'?'成功阻止打劫 · 无需住院':'免于监禁 · 收益照常';
  play('card');
 }
 if(move.barrier&&!move.blocked&&!move.loss&&!p.out){
  note=(h?'路障拦停':'在'+t.name+'停下')+' · 实走 '+move.steps+' 格'+(note?' · '+note:'');
 }
 if(move.loss)note=(move.barrier?'路障拦停 · ':'')+'掉落 '+money(move.loss)+' 金币'+(move.stay?' · 送医休息 '+move.stay+' 回合':' · 触及破产线');
 if(move.pickedUp)note='捡到 '+money(move.pickedUp)+' 金币'+(note?' · '+note:'');
 const el=$('incident');
 el.classList.remove('interactive');el.classList.toggle('ambush',!!move.loss);
 el.classList.toggle('windfall',!!move.blocked||!!move.pickedUp&&!h&&!p.out);
 el.innerHTML=(move.blocked?token(move.blocked==='guard'?4:5):h?incidentIcon(h[0]):move.barrier?token(6):art(p.out?6:5))+'<span><b>'+esc(p.name)+' · '+label+'</b>'+note+'</span>';
 show('incident',true);
 clearTimeout(incidentTimer);incidentTimer=setTimeout(()=>show('incident',false),move.loss?3100:2300);
}
function announceCard(action){
 const ev=s.interaction;
 if(action?.a!=='item'||!ev||action.k!==ev.k||action.i!==ev.i||s.phase==='over')return;
 const el=$('incident');
 el.classList.remove('ambush','windfall');el.classList.add('interactive');
 el.innerHTML=token(ev.k)+'<span><b>'+esc(s.players[ev.i].name)+' · '+items[ev.k].name+'</b>'+esc(s.message)+'</span>';
 show('incident',true);clearTimeout(incidentTimer);
 incidentTimer=setTimeout(()=>show('incident',false),2400);
}
function setOrbit(open){
 show('orbitTools',open);
 $('orbit').setAttribute('aria-expanded',open);
}
function onCamera(yaw,pitch){
 $('needle').style.transform='rotate('+(-yaw)+'deg)';
 $('degrees').textContent=yaw+'°';$('incline').textContent=pitch+'°';
 $('bearing').value=yaw;$('pitch').value=pitch;
}
function onView(v,seat){
 viewMode=v;watchSeat=seat;
 $('zoom').querySelector('span').textContent=v==='reset'?'近景':'全图';
 $('zoom').title=v==='reset'?'回到近景':'查看全图';
 $('follow').textContent=v==='follow'?'锁定 '+(seat+1):v==='free'?'自由':'跟随';
}
function camera(){
 panel('camera','跟随视角','<p>镜头可以随行动切换，也可以一直停在你选择的角色附近。拖动平移，双指转动或缩放。鼠标右键拖动也能旋转，点「旋转」调节俯角和方位。</p><div id="tracks" class="list"></div>',[['返回棋盘',close]],'CAMERA');
 const track=(label,v,i)=>{
  const chosen=v===viewMode&&(v!=='follow'||watchSeat===i);
  $('tracks').append(btn(label,()=>{board?.view(v,i);close();},chosen?'gold':''));
 };
 track('跟随当前行动','auto');
 s.players.forEach((p,j)=>{if(!p.out)track(face(j)+'席位 '+(j+1)+' · '+esc(p.name)+(j===me()?'（我）':''),'follow',j);});
}
const debt=p=>Math.max(-p.cash,0);
const interest=p=>Math.ceil(debt(p)*3/100);
function loans(p){
 return '<p>银行借款 '+money(debt(p))+'　预计本轮利息 '+money(interest(p))+'　已付利息 '+money(p.interestPaid||0)+'</p>';
}
function ledger(){
 const p=s.players[me()];
 panel('bank','银行账单','<div class="list">'+rankOrder(s).map((i,j)=>{
  const u=s.players[i];
  return '<div class="line">'+face(i)+'<strong>'+(j+1)+'　'+esc(u.name)+'</strong><span class="spacer"></span><b>'+(u.out?'已破产':debt(u)?'欠款 '+money(debt(u)):'现金 '+money(u.cash))+'</b></div>';
 }).join('')+'</div><h3>'+esc(p.name)+'</h3>'+loans(p)+
  '<p>强制扣费超出现金时自动借款。每轮结算时按剩余欠款收取 3% 利息，向上取整。所有收入自动还贷，下一回合掷骰前可主动卖股。</p><p>现金 ≤ '+money(s.floor)+' 时立即破产。'+(s.survival?'净值达到 '+money(s.ceiling)+' 可获胜。':'')+'</p>',[[trend(s),analysisPanel],['返回棋盘',close,true]],'BANK STATEMENT');
}
function deed(t,l){
 const level=l.owner>=0?l.level:1;
 return '<section class="deed"><div class="deedModel"></div><div><b id="styleTitle">'+t.grade+' · 建筑预览</b><p id="levelRent"></p><div>'+[1,2,3].map(k=>'<button data-level="'+k+'" aria-pressed="'+(level===k)+'">'+k+' 级</button>').join('')+'</div></div></section>';
}
function preview(t,l){
 const stage=document.querySelector('.deedModel');
 const change=k=>{
  displayCase(stage,{tile:t,level:k,seat:l.owner>=0?l.owner:me()});
  const title=$('styleTitle');
  title.dataset.level=k;
  import('./models.js').then(({houseTitle})=>{
   if(title.isConnected&&+title.dataset.level===k)title.textContent=t.grade+' · '+houseTitle(t,k);
  }).catch(()=>{});
  $('levelRent').textContent=k+' 级预计租金　'+money(rent(s,t.id,k));
  for(const b of document.querySelectorAll('[data-level]')){
   b.setAttribute('aria-pressed',+b.dataset.level===k);
   b.onclick=()=>change(+b.dataset.level);
  }
 };
 change(l.owner>=0?l.level:1);
}
const roadblock=id=>s.blocks?.find(b=>b.id===id);
function routeMap(tiles,pos){
 if(!tiles[0].xy)return '';
 const points=tiles.map(t=>t.xy),w=Math.max(...points.map(a=>a[0])),h=Math.max(...points.map(a=>a[1]));
 const stops={start:'起',bank:'银',hospital:'医',jail:'监',robbery:'劫',reverse:'↶'};
 const marks=tiles.map(t=>{
  const [x,y]=t.xy,here=t.id===pos;
  const block=roadblock(t.id),special=block?'障':stops[t.kind],owner=s.lots[t.id].owner;
  const color=block?'#ed6727':special?t.color:owner>=0?colors[owner]:'#b0dfe1';
  const label=here?'<circle r=".71" fill="#fffdd7" stroke="#eb9f32" stroke-width=".15"/><circle r=".33" fill="#f07624"/>':
   '<rect x="-.44" y="-.44" width=".88" height=".88" rx=".18" fill="'+color+'"/>'+
   (special?'<text y=".29" text-anchor="middle" font-size=".82" font-weight="bold" fill="#fff">'+special+'</text>':'');
  return '<g transform="translate('+x+' '+y+')" data-stop="'+t.id+'"><title>'+esc(t.name)+'</title>'+label+'</g>';
 }).join('');
 const where=tiles.find(t=>t.kind==='robbery');
 const legend=s.droppedGold>0?'第 '+(where.id+1)+' 格 · 可捡 '+money(s.droppedGold)+' 金币':'橙点是当前位置，点格子查看详情';
 return '<div class="routeMap"><svg viewBox="-1 -1 '+(w+2)+' '+(h+2)+'" aria-label="本局路线">'+
 '<polygon points="'+points.map(a=>a.join(',')).join(' ')+'" stroke="#f4dc91" stroke-width=".33" fill="#0b6669" fill-opacity=".52"/>'+marks+
 '</svg><div><b>'+esc(tiles[0].routeName)+'</b><small>'+legend+'</small><button data-inspect="'+where.id+'">'+incidentIcon(4)+'打劫格　›</button></div></div>';
}
function route(full=false){
 const tiles=tilesFor(s),pos=s.players[s.turn].pos;
 const caption=routeTitle(tiles.length,s.edition===3),dir=s.players[s.turn].direction??1;
 const notice=s.survival?'净值目标 '+money(s.ceiling)+'。':s.timed?'倒计时结束后打完本轮。':'共 '+s.rounds+' 轮。';
 panel('route',caption+' · '+tiles.length+' 格',
  routeMap(tiles,pos)+'<p>当前位置　'+tiles[pos].name+(dir<0?' · 逆行　':' · 正向　')+notice+'</p>'+
  '<div class="mapSwitch"><button id="ahead" aria-pressed="'+!full+'">前方 12 格</button><button id="whole" aria-pressed="'+full+'">整圈路线</button><b id="routeClock"></b></div>'+
  '<div id="itinerary"></div>',[['返回棋盘',close,true]],'FORTUNE BAY　 /　 ROUTE');
 for(const el of document.querySelectorAll('[data-stop],[data-inspect]')){
  el.onclick=()=>town(Number(el.dataset.stop??el.dataset.inspect),()=>route(full));
 }
 $('ahead').onclick=()=>route();$('whole').onclick=()=>route(true);
 const marks={start:0,bank:2,fair:1,festival:3,event:4,gift:5,tax:6,exchange:8,expo:11,raffle:14,works:10};
 for(let j=0;j<(full?tiles.length:12);j++){
  const id=full?j:(pos+dir*(j+1)+tiles.length)%tiles.length,t=tiles[id],lot=s.lots[id];
  const owned=lot.owner>=0,delta=((id-pos)*dir+tiles.length)%tiles.length;
  const info=t.kind==='land'?(owned?jailed(s,s.players[lot.owner])?'服刑免租':(lot.owner===s.turn?'自有':'租金')+' '+money(rent(s,id)):'售价 '+money(t.price)):
   ({start:'航运收入',bank:'银行红利',fair:'道具与金币',festival:'花车巡游',event:'港湾事件',gift:'随机道具',tax:'缴纳费用',exchange:'获赠股票',expo:'街区奖励',raffle:'抽奖券 ×2',works:'免费翻修'})[t.kind]??riskText(t.kind)??t.desc;
  const who=owned?face(lot.owner):t.kind==='land'?'<i class="landPin" style="--ink:'+t.color+'"></i>':hazards[t.kind]?incidentIcon(hazards[t.kind][0]):art(marks[t.kind]??7);
  const block=roadblock(id);
  const b=btn('<small>'+(delta?'+'+delta:'当前')+'</small>'+who+'<span>'+t.name+'<em>'+(block?'路障 · '+(block.owner+1)+' 号':info)+'</em></span>',()=>town(id,()=>route(full)),!delta?'here':'');
  if(block)b.classList.add('barred');
  b.dataset.tile=id;$('itinerary').append(b);
 }
 if(s.timed&&s.phase!=='over')$('routeClock').textContent=timer.left()?mmss(timer.left()):'最后一轮';
}
function town(id,back){
 const t=tilesFor(s)[id],l=s.lots[id];
 const owns=l.owner>=0,block=roadblock(id);
 const warning=block?'<p class="roadAlert">'+esc(s.players[block.owner].name)+'设置的路障。'+(s.players.length===1?'经过时在此停下。':'首位经过的对手在此停下，设置者可通行。')+'随后触发此格并撤下路障。</p>':'';
 const can=myTurn()?choices(s).filter(m=>['upgrade','offer','sell'].includes(m.a)&&m.k===id||m.a==='buy'&&id===s.players[s.turn].pos):[];
 panel('tile',t.name,warning+(t.grade?deed(t,l):hazards[t.kind]?'<div class="hazardGuide">'+incidentIcon(hazards[t.kind][0])+'</div>':'')+'<p>'+esc(t.desc)+'</p>'+(s.charter&&t.kind==='jail'?'<p>保释卡可自动免除监禁。服刑期间停收租金、股息和游客收入，仍需支付贷款利息。</p>':'')+(s.charter&&t.kind==='robbery'?'<p>随身携带保镖卡即可自动阻止打劫，免于住院。</p>':'')+(t.kind==='robbery'&&s.droppedGold?'<p class="pickGold">当前散落 '+money(s.droppedGold)+' 金币，经过时可拾取。</p>':'')+(t.kind==='land'?'<div class="list"><div class="line">业主<b>'+(!owns?'尚未出售':esc(s.players[l.owner].name)+' · '+l.level+' 级')+'</b></div>'+
  '<div class="line">市值<b>'+money(owns?value(s,id):t.price)+'</b></div><div class="line">租金<b>'+(jailed(s,s.players[l.owner])?'业主服刑中 · 免租':money(rent(s,id)))+'</b></div></div>':''),
 [...can.map(c=>[esc(c.label)+(c.a==='buy'?'':' · '+esc(c.desc.match(/\d+(?=\D*$)/)?.[0]||'')),()=>confirmAction(c),c.a!=='sell']),...(typeof back==='function'?[['查看路线',back]]:[]),['返回棋盘',close]],'BAY GUIDE　 /　 '+String(id+1).padStart(2,'0'));
 if(t.grade)preview(t,l);
}
function showList(title,rows,empty,id='inspect',head='',actions=[]){
 panel(id,title,head+(rows.length?'<div class="list" id="listing"></div>':'<p>'+empty+'</p>'),actions);
 for(const row of rows){
  const [label,desc,fn]=row;
  $('listing').append(btn('<b>'+esc(label)+'</b><small>'+esc(desc)+'</small>',fn));
 }
}
function portfolio(i,manage=false){
 const p=s.players[i],list=choicesFor(i),tiles=tilesFor(s);
 const rows=s.lots.flatMap((l,id)=>l.owner===i?[[tiles[id].name+' · '+l.level+' 级',(jailed(s,p)?'服刑免租':'租金 '+rent(s,id))+'　'+(list.some(m=>m.a==='upgrade'&&m.k===id)?'可翻修':'净值 '+value(s,id))+'　›',()=>town(id)]]:[]);
 showList(esc(p.name)+'的地产',rows,'掷骰后落在未出售的地产上即可购买。',manage?'asset':'inspect','<p>现金 '+money(p.cash)+'　净值 '+money(worth(s,i))+'　共 '+rows.length+' 处</p><p>持股市值 '+money(stockValue(s,i))+'　累计股息 '+money(p.dividends)+'　已实现盈亏 '+money(p.realized)+'</p>'+(jailed(s,p)?'<p>服刑期间暂停收租、股息和游客收入，欠款照常计息。</p>':'')+(s.edition===3?loans(p):'')+(p.restarts?'<p>重整 '+p.restarts+' 次　净值扣除 '+money(p.penalty)+'</p>':'')+(manage?'<p>点击地名查看租金、翻修或出售。每回合掷骰前可翻修一次。</p>':''));
}
function choicesFor(i){return myTurn()&&actor(s)===i?choices(s):[];}
function subMenu(a){
 const i=me();
 if(a==='item')return inventory(s,i,choicesFor(i),panel,confirmAction);
 const list=choicesFor(i).filter(c=>c.a===a);
 showList(a==='sell'?'变卖地产':'收购地产',list.map(c=>[c.label,c.desc+'　›',()=>confirmAction(c)]),
 '掷骰前可向其他人收购一处买得起的地产。当前没有可发出的报价。','deals',a==='sell'?'<p>出售后将收回地产净值的 70%。</p>':'<p>商会按市值和街区持有量定价。卖家可以选择是否接受。</p>');
}
function confirmAction(c){
 const current=s;
 const card=c.a==='item'&&c.k>=6;
 panel('confirm',esc(c.label),(card?token(c.k):'')+'<p>'+esc(c.desc)+'</p>',[['取消',card?()=>subMenu('item'):close],['确定',()=>{
  if(current!==s){close();return toast('回合已经变化');}
  close();act(c);
 },true]]);
}
function news(){
 const history=s.log.slice().reverse().map(m=>'<div class="line log">'+esc(m)+'</div>').join('');
 panel('log','商会动态','<div class="list">'+history+'</div>',[[trend(s),analysisPanel],...(local?[]:[['房间消息',radio]])]);
}
function radio(){
 if(!room)return;
 const submit=()=>{const text=$('msg').value.trim();if(text)send({type:'chat',text});close();};
 panel('radio','房间消息','<div class="bar"><b class="code">'+room.code+'</b><small>在线 '+room.online.filter(Boolean).length+' / '+room.names.length+'</small></div><p>比赛中仅原席位能重新连接。</p>'+
 chat.slice(-5).map(t=>'<p>'+esc(t)+'</p>').join('')+'<div class="row"><input maxlength="60" placeholder="和同桌聊两句" id="msg"></div>',[['发送消息',submit,true]]);
 $('msg').focus();$('msg').onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)submit();};
}
function graph(state){
 const initial=state.revision===currentRevision?opening:1800;
 const step=coins(state,500);
 const axis=n=>Math.abs(n)>=100000?Number((n/10000).toFixed(1))+'万':n;
 let data=state.history?.slice()||[state.players.map(()=>initial)];
 if(state.phase!=='over')data.push(state.players.map((_,i)=>score(state,i)));
 if(data.length>340)data=Array.from({length:340},(_,i)=>data[Math.round(i*(data.length-1)/339)]);
 const limit=Math.max(...data.flat(),initial+step),base=Math.floor(Math.min(...data.flat(),initial-step)/step)*step;
 const top=Math.ceil(limit/step)*step;
 const point=(v,k)=>[43+339*k/Math.max(1,data.length-1),115-(v-base)*99/(top-base)];
 const lines=state.players.map((p,i)=>{
  const pts=data.map((r,k)=>point(r[i],k)),[x,y]=pts.at(-1);
  return '<polyline points="'+pts.map(q=>q.join(',')).join(' ')+'" stroke="'+colors[i]+'" stroke-width="3.4" stroke-linejoin="round" fill="none"/><circle cx="'+x+'" cy="'+y+'" r="4.4" fill="'+colors[i]+'" stroke="#fff"/>';
 }).join('');
 return '<svg class="graph" viewBox="0 0 395 145" role="img" aria-label="从开局到当前的'+trend(state)+'"><path d="M43 16H385M43 65H385M43 115H385" stroke="#8cbfcc66" stroke-dasharray="5 5"/><g fill="#d5e7ee" font-size="11"><text x="0" y="20">'+axis(top)+'</text><text y="119">'+axis(base)+'</text><text x="42" y="138">开局</text><text x="380" y="138" text-anchor="end">第 '+state.round+' 轮</text></g>'+lines+'</svg>';
}
function ranks(){
 const order=rankOrder(s);
 return '<div class="list standings">'+(s.phase==='over'?s.ranking:order).map((i,j)=>{
  const p=s.players[i],stock=stockValue(s,i),net=worth(s,i);
  const bill=s.liquidation?.[i];
  const profit=p.realized+stock-p.stocks.reduce((sum,h)=>sum+h.cost,0);
  return '<details '+(s.players.length===1||bill&&j===0?'open':'')+'><summary class="line">'+face(i)+'<strong>'+(j+1)+'　'+esc(p.name)+'</strong><span class="spacer"></span><b>'+(p.out?'破产':money(score(s,i)))+'</b></summary>'+
   '<div class="breakdown">'+(bill&&!p.out?'<div class="receipt">'+
    [['原有现金',bill.cash],['股票',bill.stock],['地产',bill.land],['道具',bill.goods],['抽奖券',bill.tickets],['最终现金',bill.total]].map(([title,n])=>
    '<div>'+title+'<b>'+money(n)+'</b></div>').join('')+'</div>':
    '<span>现金 '+money(p.cash)+'</span><span>地产 '+money(net-p.cash-stock+(p.penalty||0))+'</span><span>股票 '+money(stock)+'</span>')+
   (p.interestPaid?'<span>累计利息 '+money(p.interestPaid)+'</span>':'')+(p.restarts?'<span>重整 '+p.restarts+' 次　净值 −'+money(p.penalty)+'</span>':'')+'<span>股市总盈亏 <b class="'+(profit<0?'down':'up')+'">'+(profit>0?'+':'')+money(profit)+'</b>　含股息 '+money(p.dividends)+'</span></div></details>';
 }).join('')+'</div>';
}
function analysisPanel(){
 panel('stats',trend(s),graph(s)+(s.charter?'<p>现金排行 · '+(s.survival?'吃鸡获胜线按净值判断':'终局时卖出资产，按变现后的现金排名')+'</p>':'')+ranks(),[['返回棋盘',close,true]],'MARKET REPORT');
}
function final(){
 const won=s.winner>=0&&(local?!s.players[s.winner].bot:s.winner===room.seat);
 play(won?'win':'lose');
 const replay=local?()=>{const day=s.daily;home();if(day)daily();else setup();}:()=>send({type:'again'});
 let summary=s.survival?'<p class="dailyBest">吃鸡模式　·　'+s.round+' 轮　·　获胜线 '+money(s.ceiling)+'</p>':s.timed?'<p class="dailyBest">20 分钟商战　·　完成 '+s.round+' 轮　·　'+s.lots.length+' 格</p>':'';
 if(s.daily){
  const key=dailyKey(s.daily,s),best=Math.max(read(key,0),score(s,0));
  write(key,best);summary='<p class="dailyBest">'+s.daily+'　个人最佳　'+money(best)+'</p>'+medals(score(s,0),s);
 }
 if(s.liquidation)summary+='<p class="settled">已自动变现　·　股票按收盘价，地产七折，道具半价，余券每张 '+ticketResale+'。点开名字查看账单。</p>';
 const report=s.charter?'<h3 class="cashTitle">现金排行</h3>'+ranks()+'<h3 class="cashTitle">现金走势</h3>'+graph(s):graph(s)+ranks();
 panel('final',esc(s.title),'<p>'+esc(s.message)+'</p>'+summary+report,
  [['回到标题',home],...(local||room.host===room.seat?[['再来一局',replay,true]]:[])],'FINAL STANDINGS');
 if(won&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
  const sparks=document.createElement('div');sparks.className='celebrate';
  for(let j=0;j<77;j++){
   const confetti=document.createElement('i');
   Object.assign(confetti.style,{left:(Math.random()*105-8)+'%',background:j%2?'#ffce5b':colors[j%6],animationDelay:Math.random()*1.7+'s',animationDuration:2+Math.random()*1.8+'s'});
   sparks.append(confetti);
  }
  $('curtain').append(sparks);setTimeout(()=>sparks.remove(),5800);
 }
}
// Bot delays and animations can be accelerated. Match time always advances at 1×.
const closing=voyageClock();
function frozen(){
 return !board||document.hidden||['pause','help','stats'].includes(mode);
}
function holdClock(){
 if(!local||!s?.timed||s.phase==='over')return;
 timer.running(!frozen());
 if(finalTurnKey)closing.running(!frozen());
}
function rememberTime(){
 if(!local||!s?.timed||s.phase==='over')return;
 s.remainingMs=Math.ceil(timer.left());
 if(finalTurnKey)s.wrapMs=Math.ceil(closing.left());
}
function saveLocal(){
 if(!s||!local||s.phase==='over')return;
 rememberTime();write(slotName(s),{s,config});timedCheckpoint=performance.now();
}
function panelTime(){
 const left=timer.left();
 if(left>0)return '第 '+s.round+' 轮　·　比赛剩余 '+mmss(left);
 const available=local?closing.left():Math.max(0,until-Date.now());
 return '最后一轮'+(myTurn()?'　·　收尾 '+Math.ceil(available/1000)+' 秒':'');
}
function paintClock(){
 if(!s?.timed||s.phase==='over')return;
 const left=timer.left(),stage=left===0?'last':left<=60000?'minute':'play';
 const label=left?mmss(left):'最后一轮';
 if($('countdown').textContent!==label){
  $('countdown').textContent=label;
  if(mode==='route'&&$('routeClock'))$('routeClock').textContent=label;
  $('voyage').style.setProperty('--arc',(left/voyageMs*360).toFixed(2)+'deg');
 }
 if(stage!==clockStage){
  $('voyage').dataset.stage=stage;
  if(stage==='last'&&local)toast('20 分钟已到，打完本轮结算。每位玩家有 12 秒收尾。',4200);
  if(stage==='minute'&&clockStage==='play')toast('还剩一分钟，时间到后打完当前轮。',3200);
  clockStage=stage;
 }
 if(mode&&$('panelClock'))$('panelClock').textContent=panelTime();
 if(!local||left>0)return;
 if(finalTurnKey!==String(s.turn)){
  finalTurnKey=String(s.turn);
  closing.sync(s.wrapTurn===s.turn?s.wrapMs:12000,!frozen());
  s.wrapTurn=s.turn;
 }
 if(myTurn()&&$('time'))$('time').textContent=Math.ceil(closing.left()/1000)+'s';
}
function clockTick(){
 if(!s?.timed||s.phase==='over')return;
 paintClock();
 if(!local||frozen())return;
 if(performance.now()-timedCheckpoint>5000)saveLocal();
 if(finalTurnKey&&!closing.left()&&mode&&!rolling&&!myTurn())close();
 if(finalTurnKey&&!closing.left()&&myTurn()){
  if(mode)close();
  const action=botMove(s);if(action)advance(action);
 }
}
function queueBot(lastAction){
 clearTimeout(botTimer);
 if(!local||!s||rolling||mode||s.phase==='over'||document.hidden||!s.players[actor(s)].bot)return;
 botTimer=setTimeout(()=>{
  if(mode||!s||rolling||!local||document.hidden)return;
  const move=botMove(s);if(move)advance(move);
 },timeForBot(s.phase,lastAction)/config.speed);
}
function advance(m){
 rememberTime();
 const i=actor(s),next=structuredCloneSafe(s);
 if(apply(next,i,m))update(next,{...m,i});
}
function structuredCloneSafe(value){return JSON.parse(JSON.stringify(value));}
function act(c){
 if(!myTurn()||!c)return;
 if(local)advance(c);
 else send({type:'action',rev:room.rev,a:c.a,k:c.k,target:c.target});
}
function fallBack(){
 show('flat',true);show('world',false);show('tilt',false);show('orbit',false);
 const root=$('flat');
 let snapshot;
 function draw(){
  if(!snapshot)return;
  const tiles=tilesFor(snapshot),n=tiles.length;
  const seat=viewMode==='follow'&&!snapshot.players[watchSeat]?.out?watchSeat:snapshot.turn;
  const focus=snapshot.players[seat],all=viewMode==='reset';
  root.className='nearby'+(all?' entire':'');
  root.replaceChildren();
  for(let j=0;j<(all?n:9);j++){
   const id=all?j:(focus.pos+(j-1)*(focus.direction||1)+n)%n,t=tiles[id],lot=snapshot.lots[id];
   const tokens=snapshot.players.flatMap((p,k)=>p.pos===id&&!p.out?[face(k)]:[]).join('');
   const value=roadblock(id)?'路障 · '+(roadblock(id).owner+1)+' 号':lot.owner>=0?'⌂ '+lot.level+' 级 · '+(jailed(snapshot,snapshot.players[lot.owner])?'免租':'租 '+rent(snapshot,id)):t.price?'售价 '+t.price:t.kind==='robbery'&&snapshot.droppedGold?'可捡 '+money(snapshot.droppedGold):'';
   const h=hazards[t.kind],pic=h?incidentIcon(h[0]):'';
   const b=btn('<small>'+(id===focus.pos?'当前位置':all?'第 '+(id+1)+' 格':j===0?'后方':'前方 '+(j-1))+'</small><b>'+t.name+'</b><span>'+value+'</span><span>'+tokens+'</span>'+pic,()=>town(id));
   b.style.setProperty('--lot',lot.owner>=0?colors[lot.owner]:t.color);
   b.classList.toggle('current',id===focus.pos);b.classList.toggle('barred',!!roadblock(id));root.append(b);
  }
 }
 return {set(state){snapshot=state;draw()},resize(){},frame(){},view(v,i){
  if(v==='tilt')return;
  onView(v==='in'?'auto':v,i);draw();
 }};
}
function ensureBoard(){
 if(board)return;
 show('loading',true);
 loadingBoard??=import('./board.js').then(mod=>mod.createBoard($('world'),{select:town,play,onView,onCamera})).catch(e=>{
  console.warn(e);toast('此浏览器无法启用 3D，已切换至简明棋盘',5000);return fallBack();
 });
 loadingBoard.then(b=>{
  board=b;show('loading',false);
  if(!s)return;
  b.resize();b.set(s,null,config.speed,night);b.frame(performance.now());holdClock();
 });
}
function update(next,action,delay){
 const old=s;s=hydrate(next);
 if(!old){clockStage='';finalTurnKey='';}
 if(s.timed&&(!local||!old))timer.sync(s.remainingMs,!local||!frozen());
 clearTimeout(botTimer);clearTimeout(motionTimer);clearTimeout(diceTimer);
 if(local){
  if(s.phase==='over')write(slotName(s),null);else saveLocal();
  if(!s.daily)write('recent',s.phase==='over'?null:'local');
 }
 if(!old){
  show('game',true);show('home',false);show('loading',false);setOrbit(false);
  ensureBoard();board?.resize();board?.view('auto');onView('auto');show('incident',false);
 }
 if(['confirm','deals','bag','asset','tile','inspect','route','bank','camera'].includes(mode))close();
 if(!local&&actor(s)===room.seat&&actor(old||s)!==room.seat&&mode&&!['final','radio'].includes(mode))close();
 displayTime();
 rolling=action?.a==='roll';
 board?.set(s,action,config.speed,night);
 const actionSound={invest:'tradeBuy',divest:'tradeSell',item:'card',buyItem:'tradeBuy',sellItem:'tradeSell',offer:'trade',accept:'trade',reject:'click',buy:'buy',upgrade:'build',sell:'rent',bankrupt:'lose'};
 if(actionSound[action?.a])play(actionSound[action.a]);
 if(old&&old.market.round!==s.market.round&&s.phase!=='over')play('news');
 arcade.refresh(s,action);
 if(rolling){
  setOrbit(false);show('incident',false);render(old);
  $('ticker').textContent='';show('float',false);
  const speed=config.speed;
  diceTimer=setTimeout(()=>{if(!s||!rolling)return;$('float').textContent=s.dice.join(' + ')+' = '+(s.dice[0]+s.dice[1])+(s.move.barrier?' · 路障 '+s.move.steps+' 格':'');show('float',true);},770/speed);
  motionTimer=setTimeout(()=>{
   rolling=false;show('float',false);
   if(s.card)play('card');else if(s.players[s.move.i].cash<old.players[s.move.i].cash)play('rent');
   render();arcade.refresh(s);warnOnLanding();if(s.phase==='over')final();else queueBot();
  },delay??timeForRoll(s)/speed);
 }else{
  show('float',false);render();announceCard(action);
  if(s.phase==='over')final();else{
   if(old&&actor(old)!==actor(s)&&myTurn())play('turn');
   queueBot(action);
  }
 }
}
function render(snapshot=s){
 if(!s)return;
 const i=rolling?s.move.i:actor(s),p=snapshot.players[i],mine=myTurn(),tiles=tilesFor(s);
 arcade.toolbar(snapshot);
 $('round').textContent=(s.daily?'挑战 · ':'')+'第 '+s.round+(s.timed||s.survival?'':' / '+s.rounds)+' 轮';
 show('voyage',s.timed&&s.phase!=='over');
 $('game').classList.toggle('timed',!!s.timed);
 $('game').classList.toggle('network',!local);
 paintClock();
 $('speed').textContent=config.speed+'×';show('room',!local);
 if(!local)$('room').innerHTML=icon('chat')+room.code;
 $('rank').title='查看'+trend(s);
 const area=$('players');area.replaceChildren();
 snapshot.players.forEach((u,j)=>{
  const role=u.out?'已破产':u.bot?'机器人':local?'玩家 '+(j+1):j===room.seat?'我':room.online[j]?'在线':'离线托管';
  const b=btn(face(j)+'<span class="meta"><b>'+esc(u.name)+'</b><small>'+role+'　·　'+snapshot.lots.filter(l=>l.owner===j).length+' 处</small></span>'+
   (u.skip||u.out||jailed(snapshot,u)?'<em class="status">'+(u.out?'破产':u.skip?u.status+' '+u.skip:'服刑中')+'</em>':'')+'<span class="values"><b class="'+(u.cash<0?'negative':'')+'">'+money(u.cash)+'</b><small>'+money(worth(snapshot,j))+'</small></span>',()=>portfolio(j,j===me()),(i===j?'active ':'')+(u.out?'out':''),'player-'+j);
  area.append(b);
 });
 if(i>=0&&area.scrollWidth>area.clientWidth)area.scrollLeft=Math.max(0,$('player-'+i).offsetLeft-area.offsetLeft-8);
 show('credit',s.edition===3);
 if(s.edition===3){
  const u=snapshot.players[me()];
  $('credit').classList.toggle('inDebt',debt(u)>0);
  $('credit').textContent=(u.out?'已破产':debt(u)?'欠款 '+money(debt(u))+' · 预计利息 '+money(interest(u)):'银行')+'　破产线 '+money(s.floor)+' ↗';
 }
 show('solo',!!s.goal||s.survival);
 if(s.survival&&!s.goal){
  const best=Math.max(0,...snapshot.players.map((u,j)=>u.out?0:worth(snapshot,j)));
  $('solo').innerHTML='领先净值　'+money(best)+' / '+money(s.ceiling)+'<meter min="0" max="'+s.ceiling+'" value="'+best+'"></meter>';
 }
 if(s.goal){
  const cash=s.charter&&!s.survival,amount=cash?snapshot.players[0].cash:worth(snapshot,0);
  $('solo').innerHTML=(cash?'现金目标':'净值目标')+'　'+money(amount)+' / '+money(s.goal)+'<meter min="0" max="'+s.goal+'" value="'+Math.max(0,amount)+'"></meter>';
 }
 const graphVisible=s.players.length<4&&innerHeight>710&&innerWidth>850;
 show('portfolioGraph',graphVisible);
 if(graphVisible){
  $('portfolioGraph').innerHTML='<div class="chartLine">'+trend(s)+'<b>查看详情 ↗</b></div>'+graph(snapshot);
  $('portfolioGraph').onclick=analysisPanel;
 }
 $('feed').innerHTML=snapshot.log.slice(-3).map(m=>'<div>'+esc(m)+'</div>').join('');
 const t=$('turn');t.replaceChildren();
 if(i<0){t.append(btn('查看结算',final,'gold'));return;}
 const actTitle=rolling?'正在掷骰…':s.phase==='roll'?p.bot?'正在经营':mine?'请行动':'思考中':s.title;
 t.innerHTML='<h3>'+face(i)+esc(p.name)+(p.direction<0?' ↶ 逆行':'')+' · '+esc(actTitle)+'<span id="time"></span></h3><p></p><div class="act"></div>';
 let msg=rolling?'两枚骰子决定这次的航程。':s.message;
 if(s.phase==='roll'&&!rolling){
  msg=s.used.item||s.used.shop||s.used.resale||s.used.upgrade||s.used.offer||s.used.stock||s.used.spin?s.log.at(-1):
  p.bot?'机器人正在规划本轮投资。':mine&&p.tickets?'有 '+p.tickets+' 张抽奖券。掷骰前可以抽奖和买卖股票。':s.goal?'每轮结束按地产等级获得游客收入。':'掷骰前可以使用道具、翻修或收购地产。';
  if(p.compass||p.remote){
   const n=p.remote||6,{to,steps,barrier}=previewMove(s,i,n);
   msg=(p.remote?'遥控骰子':'引航灯')+' · '+n+' 点'+(barrier?'，路障拦停，实走 '+steps+' 格':'')+' → '+tiles[to].name;
  }
 }
 t.querySelector('p').textContent=msg;
 const dest=t.querySelector('.act');
 $('ticker').textContent='';
 if(!rolling){
  if(!mine&&s.phase!=='roll')$('ticker').textContent=s.title+' · '+(p.bot?'机器人决策中':'等待回应');
  else if(!mine&&s.phase==='roll'&&s.log.length>1)$('ticker').textContent=s.log.at(-1);
  if(mine){
   const list=choices(s);
   if(s.phase==='debt'&&list.some(c=>['sell','divest'].includes(c.a))){
    if(list.some(c=>c.a==='divest'))dest.append(btn('卖股还债',()=>arcade.market(),'gold','do-liquidate'));
    if(list.some(c=>c.a==='sell'))dest.append(btn('变卖地产',()=>subMenu('sell'),dest.childElementCount?'':'gold','do-sell'));
   }else for(const c of list){
    if(['offer','upgrade','sell','item','sellItem','buyItem','invest','divest','spin'].includes(c.a))continue;
    const label=c.a==='roll'?art(15)+c.label:c.a==='buy'?'买入　'+money(tiles[p.pos].price):c.label;
    dest.append(btn(label,()=>act(c),['reject','skip'].includes(c.a)?'':'gold','do-'+c.a));
   }
  }
 }
}

$('daily').onclick=daily;
$('local').onclick=()=>{chosenSeat=0;nHumans=1;config=newTable(read('cfg'));setup();};
$('create').onclick=()=>{config=newTable(read('cfg'));newNet();};$('join').onclick=()=>newNet(true);$('resume').onclick=resume;
$('instructions').onclick=help;$('rules').onclick=help;$('pause').onclick=pause;
$('speed').onclick=setSpeed;$('day').onclick=()=>{if(!rolling)lighting();};
$('log').onclick=news;$('bag').onclick=()=>subMenu('item');$('trade').onclick=()=>subMenu('offer');
$('asset').onclick=()=>portfolio(me(),true);$('room').onclick=radio;
$('rank').onclick=analysisPanel;$('round').onclick=()=>route();$('voyage').onclick=()=>route();
$('tilt').onclick=()=>board?.view('tilt');
$('orbit').onclick=()=>setOrbit($('orbitTools').hidden);
$('hideOrbit').onclick=()=>setOrbit(false);
$('north').onclick=()=>board?.view('north');
$('orbitLeft').onclick=()=>board?.view('left');
$('orbitRight').onclick=()=>board?.view('right');
$('pitch').oninput=e=>board?.view('pitch',+e.target.value);
$('bearing').oninput=e=>{
 const yaw=parseFloat($('degrees').textContent);
 board?.view('rotate',(+e.target.value-yaw+540)%360-180);
};
$('world').addEventListener('pointerdown',()=>setOrbit(false));
$('zoom').onclick=()=>board?.view(viewMode==='reset'?'in':'reset');
$('follow').onclick=camera;$('credit').onclick=ledger;
addEventListener('keydown',e=>{
 if(e.key==='Escape'&&!$('orbitTools').hidden)return setOrbit(false);
 if(e.key==='Escape'){if(mode)dismiss();else if(s)pause();return;}
 if(mode||e.repeat||!s)return;
 if(e.code==='KeyQ'||e.code==='KeyE'||e.code==='KeyR')return board?.view(({KeyQ:'left',KeyE:'right',KeyR:'north'})[e.code]);
 if(e.code==='KeyS')return arcade.market();
 if(e.code==='KeyL')return arcade.carnival();
 if(e.code==='Space'&&myTurn()){
  e.preventDefault();const c=choices(s).find(c=>['roll','end'].includes(c.a));if(c)act(c);
 }
});
document.addEventListener('visibilitychange',()=>{
 if(!local)return;holdClock();
 if(document.hidden)saveLocal();else queueBot();
});
addEventListener('pagehide',saveLocal);
let last=0;
function draw(t){
 requestAnimationFrame(draw);
 if(!board||!s||document.hidden||mode||t-last<(rolling?14:31))return;
 last=t;board.frame(t);
}
requestAnimationFrame(draw);
setInterval(()=>{
 clockTick();
 const clock=$('time');if(!clock||!s||local||rolling||!myTurn())return;
 clock.textContent=Math.max(0,Math.ceil((until-Date.now())/1000))+'s';
},300);
setupHome();
const pin=new URLSearchParams(location.search).get('room');
if(pin)newNet(true,/^[0-9]{4}$/.test(pin)?pin:'');

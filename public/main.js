import {voyageClock,mmss,voyageMs} from './voyage.js';
import {art,createArcade} from './arcade.js';
import {hydrate,stockValue,actor,create,apply,choices,botMove,tilesFor,items,sellPrice,rent,worth,value} from './rules.js';
import {lineup,guild,colors,options,newTable,difficulty,timeForBot,timeForRoll} from './table.js';
import {createSound} from './sound.js';
import {icon} from './icons.js';
const $=id=>document.getElementById(id);
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const face=i=>'<span class="face" style="--c:'+colors[i]+';--x:'+i%3*50+'%;--y:'+Math.floor(i/3)*100+'%"></span>';
const read=(id,fb)=>{try{return JSON.parse(localStorage.getItem('fortune-'+id))??fb;}catch{return fb;}};
const write=(id,val)=>{try{localStorage.setItem('fortune-'+id,JSON.stringify(val));}catch{toast('请启用浏览器存储以保留进度');}};
const show=(id,v)=>$(id).hidden=!v;
const money=n=>n.toLocaleString('zh-CN');
const sound=createSound(),play=k=>sound.play(k);
let mute=read('mute',false),nightMode=read('lighting','auto');
let s=null,board,loadingBoard,room=null,socket=null,mode='',local=false,night=false,zoomed=false;
let notifyTimer,botTimer,motionTimer,opening,rolling=false,until=0,reconnect=0,retry;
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
 mode=id;show('curtain',true);holdClock();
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
function medals(score){
 return '<div class="medals">'+[6050,7100,8000].map((target,i)=>
   '<span class="'+(score>=target?'earned':'')+'"><i aria-hidden="true">★</i>'+['铜牌','银牌','金牌'][i]+'<b>'+money(target)+'</b></span>').join('')+'</div>';
}
function daily(){
 const date=new Date(Date.now()+8*3600e3).toISOString().slice(0,10);
 const cfg=options({rounds:12,difficulty:'normal',bots:0,speed:2});
 const dayGame=create(lineup([names[0]],cfg),{...cfg,seed:Math.imul(Number(date.replaceAll('-','')),0x9e3779b1)>>>0});
 dayGame.daily=date;
 const start=()=>{config=cfg;local=true;close();update(dayGame);};
 const slot=read('challenge',null),best=read('daily-'+date,0);
 const resume=slot?.s?.daily===date;
 panel('daily','每日挑战','<div class="dailyCard">'+art(0)+'<div>今日目标净值<b>'+money(dayGame.goal)+'</b><span>个人最佳　'+(best?money(best):'暂无')+'</span></div></div>'+medals(best)+
  '<p>独自经营 12 轮，积累现金、地产和股票。每天北京时间零点更新，同一天的起局相同，你的选择会改变后续事件。</p>'+
  '<p>可以反复挑战。每日进度与最佳成绩保存在本机，普通对局单独存档。</p>',
  resume?[['继续第 '+slot.s.round+' 轮',()=>resumeLocal('challenge'),true],['重新挑战',start]]:[['开始挑战',start,true]],'DAILY VOYAGE　 /　 '+date);
}
function setupHome(){
 const recent=read('recent',null);
 const resume=!!recent&&(recent==='local'?!!read('game',null):!!read('session',null));
 show('resume',resume);$('local').classList.toggle('gold',!resume);
 $('hub').hidden=location.pathname==='/';
}
function home(){
 saveLocal();
 clearTimeout(retry);clearTimeout(botTimer);clearTimeout(motionTimer);clearTimeout(opening);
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
 local=true;config=options({...slot.config,mapSize:slot.s.lots.length,timed:slot.s.timed},slot.s.players.filter(p=>!p.bot).length);close();update(slot.s);
}
function help(){
 panel('help','商会手册','<p>每人本金 1,800 金币。每人行动一次算一轮，按现金、地产与股票市值之和扣除重整费用后排名。</p>'+
 '<h3>20 分钟商战</h3><p>倒计时结束后打完这一轮，剩余玩家各有 12 秒收尾，超时由机器人代打。调倍速只会加快动画和机器人。本机暂停菜单、查阅手册或切出页面时停表，联机要等所有人离开才停表。计时局无力偿债可重整，获得 600 周转金并扣 600 净值。限轮局中只剩一家商会时提前结算。</p>'+
 '<h3>环湾航线</h3><p>新地图一圈 56 格，40 处地产。经过对岸银行会领半程补给和抽奖券。证交所送股票，博览会按进驻街区数奖励，券亭送抽奖券，工坊帮你翻修。点顶部轮数可按路线查看地格。经典地图与每日挑战仍为 32 格。</p>'+
 '<h3>独自经营</h3><p>一名真人、零个机器人即可挑战目标。每轮根据地产等级获得游客收入。计时局的等级补贴最多按 12 级计算。</p>'+
 '<h3>掷骰与收租</h3><p>每次经过起航港可领 460 加每级地产 35 和一张抽奖券。停在无主地时可以购买，经过别人的地并在此停留要付租。点击任一地格可查看详情。</p>'+
 '<h3>金湾交易所</h3><p>掷骰前可买入或卖出一次。计时局每家公司最多买到 50 股，赠股可超出。每轮结束，四家公司按关联街区建设进度和港口新闻更新股价，轮流派息。持股按市价计入净值。欠款时可以分笔卖出股票还债。</p>'+
 '<h3>海港嘉年华</h3><p>开局、每次经过起航港和每五轮庆典各得一张抽奖券。掷骰前每轮可抽一次。八种奖励机会均等，道具已满时折现 120 金币。</p>'+
 '<h3>翻修与收购</h3><p>掷骰前可各用一次道具、翻修和收购。地产最高三级，同街区多持有一块，租金增加 25%，集齐额外增加 20%。收购需卖家同意。变卖给商会可收回净值的 70%。</p>'+
 '<h3>玩法与存档</h3><p>本机模式可以在同一台设备轮流操作。联机时由房主开局，回合操作限时 65 秒，收购答复限时 25 秒。超时或掉线会由机器人临时代打。全员离开后暂停对局，可在原浏览器继续。</p>'+
 '<p>空格掷骰或结束回合，S 打开股市，L 打开抽奖，滚轮放大后拖动查看。按 Esc 打开菜单或返回。</p>',[['知道了',close,true]],'HOW TO PLAY');
}
function stepper(label,key,v,lo,hi){
 return '<div class="row"><strong>'+label+'</strong><div><button aria-label="减少'+label+'" id="'+key+'Minus" '+(v===lo?'disabled':'')+'>−</button><em id="'+key+'Value">'+v+'</em><button aria-label="增加'+label+'" id="'+key+'Plus" '+(v===hi?'disabled':'')+'>＋</button></div></div>';
}
function tabs(label,key,values,labels){
 const selected=key==='rounds'&&config.timed?'time':config[key];
 return '<div class="row"><strong>'+label+'</strong><div>'+values.map((v,i)=>'<button data-opt="'+key+'" data-v="'+v+'" class="'+(v===selected?'picked':'')+'">'+labels[i]+'</button>').join('')+'</div></div>';
}
const matchLabel=cfg=>(cfg.mapSize===56?'环湾 56 格':'经典 32 格')+' · '+(cfg.timed?'20 分钟':cfg.rounds+' 轮');
function settings(n){
 const maps=[[56,0,'环湾航线','56 格 · 40 处地产'],[32,13,'经典海港','32 格 · 20 处地产']];
 return '<div class="routes">'+maps.map(([v,j,title,detail])=>'<button data-opt="mapSize" data-v="'+v+'" aria-pressed="'+(config.mapSize===v)+'">'+art(j)+'<span>'+title+'<small>'+detail+'</small></span></button>').join('')+'</div>'+
  tabs('赛制','rounds',['time',12,20,32],['20 分钟','12 轮','20 轮','32 轮'])+
  '<div class="matchNote">'+(config.timed?'到点打完本轮再结算。倍速不影响 20 分钟计时。':'完成指定轮数或只剩一人时结算。')+'</div>'+
  stepper('机器人','bots',config.bots,0,6-n)+
  '<div class="row"><small>共 '+(n+config.bots)+' / 6 席'+(n+config.bots===1?'　单人目标挑战':'')+'</small><div><button id="none">不添加</button><button id="fill">补满 6 席</button></div></div>'+
  tabs('难度','difficulty',Object.keys(difficulty),Object.values(difficulty))+
  tabs('动画','speed',[1,2,3],['常速','2 倍','3 倍']);
}
function bindConfig(n,refresh){
 const change=(key,v)=>{
  const next=key==='rounds'?{timed:v==='time',rounds:v==='time'?config.rounds:v}:{[key]:v};
  const scroll=$('panel').scrollTop;
  config=options({...config,...next},n);refresh();
  $('panel').scrollTop=scroll;
 };
 $('none').onclick=()=>change('bots',0);$('fill').onclick=()=>change('bots',6-n);
 $('botsMinus').onclick=()=>change('bots',config.bots-1);$('botsPlus').onclick=()=>change('bots',config.bots+1);
 document.querySelectorAll('[data-opt]').forEach(b=>b.onclick=()=>change(b.dataset.opt,Number(b.dataset.v)||b.dataset.v));
}
function setup(){
 config=options(config,nHumans);
 panel('setup','本机开局',stepper('真人','human',nHumans,1,6)+
  '<div class="nameRow">'+Array.from({length:nHumans},(_,i)=>'<div class="person">'+face(i)+'<input class="nick" aria-label="玩家 '+(i+1)+'" maxlength="8" value="'+esc(names[i])+'" placeholder="'+guild[i]+'会长"></div>').join('')+'</div>'+
  settings(nHumans)+(nHumans>1?'<p>本机玩家轮流操作，同一局共用这台设备。</p>':''),
  [...(read('game',null)?[['继续本机存档',()=>resumeLocal()]]:[]),['开始比赛',()=>{
    write('names',names);write('cfg',config);
    local=true;close();update(create(lineup(Array.from({length:nHumans},(_,i)=>names[i]),config),config));
  },true]],'LOCAL GAME');
 document.querySelectorAll('.nick').forEach((el,i)=>el.oninput=()=>names[i]=el.value);
 $('humanMinus').onclick=()=>{nHumans--;setup();};$('humanPlus').onclick=()=>{nHumans++;setup();};
 bindConfig(nHumans,setup);
}
function newNet(join=false,code=''){
 const submit=()=>{
  const name=$('nickname').value.trim();write('nick',name);
  if(join){
   const id=$('pin').value.trim().toUpperCase();if(!/^[A-Z2-9]{5}$/.test(id))return toast('请输入 5 位房间码');
   connect({type:'join',code:id,name,token:read('key-'+id,null)});
  }else connect({type:'create',config:{...config,bots:0},name});
 };
 panel('net',join?'加入房间':'创建房间','<p>你的商会昵称</p><div class="nameRow">'+face(0)+'<input id="nickname" maxlength="8" placeholder="留空使用默认昵称" value="'+esc(read('nick',''))+'"></div>'+
 (join?'<p>房间码</p><div class="nameRow"><input maxlength="5" id="pin" autocapitalize="characters" placeholder="输入五位房间码" value="'+esc(code)+'"></div>':'<p>创建后可以邀请朋友，并在开局前选择是否用机器人补位。每个房间最多 6 位玩家。</p>'),
 [[join?'加入房间':'创建房间',submit,true],...(join&&!code&&read('session',null)?[['重连上次的房间',()=>connect({type:'resume',...read('session',null)})]]:[])],'ONLINE TABLE');
 $(join?'pin':'nickname').focus();$('panel').onkeydown=e=>{if(mode==='net'&&e.key==='Enter'&&!e.isComposing)submit();};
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
 const host=room.host===room.seat,n=room.names.length,row=lineup(room.names,config);
 panel('lobby',host?'等候开局 · 房主':'等候房主开局',roomBar()+'<div class="people">'+Array.from({length:6},(_,i)=>{
  const p=row[i];return p?'<div>'+face(i)+'<b>'+esc(p.name)+'</b><small class="sub">'+(p.bot?'机器人':i===room.seat?'我':i===room.host?'房主':'已加入')+'</small></div>':'<div class="empty">等待加入</div>';
 }).join('')+'</div>'+(host?settings(n):'<p>'+matchLabel(config)+'　·　'+difficulty[config.difficulty]+'　·　'+config.speed+' 倍速</p>'),
 host?[['离开',home],['开始比赛',()=>send({type:'start',config}),true]]:[['退出房间',home]],'ONLINE TABLE');
 $('invite').onclick=copyLink;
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
 [['继续比赛',close,true],['玩法',help],['切换全屏',fullscreen],['切换昼夜',lighting],['保存并离开',home],['净值走势',analysisPanel]]);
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
function route(full=false){
 const tiles=tilesFor(s),pos=s.players[s.turn].pos;
 const caption=tiles.length===56?'环湾航线':'经典海港';
 const notice=s.timed?'倒计时结束后打完本轮。':'完成 '+s.rounds+' 轮或只剩一位商人时结算。';
 panel('route',caption+' · '+tiles.length+' 格',
  '<p>当前位置　'+tiles[pos].name+'　'+notice+'</p>'+
  '<div class="mapSwitch"><button id="ahead" aria-pressed="'+!full+'">前方 12 格</button><button id="whole" aria-pressed="'+full+'">整圈路线</button><b id="routeClock"></b></div>'+
  '<div id="itinerary"></div>',[['返回棋盘',close,true]],'FORTUNE BAY　 /　 ROUTE');
 $('ahead').onclick=()=>route();$('whole').onclick=()=>route(true);
 const marks={start:0,bank:2,fair:1,festival:3,event:4,gift:5,tax:6,exchange:8,expo:11,raffle:14,works:10};
 for(let j=0;j<(full?tiles.length:12);j++){
  const id=full?j:(pos+j+1)%tiles.length,t=tiles[id],lot=s.lots[id];
  const owned=lot.owner>=0,delta=(id-pos+tiles.length)%tiles.length;
  const info=t.kind==='land'?(owned?(lot.owner===s.turn?'自有':'租金')+' '+money(rent(s,id)):'售价 '+t.price):
   ({start:'航运收入',bank:'银行红利',fair:'道具与金币',festival:'花车巡游',event:'港湾事件',gift:'随机道具',tax:'缴纳费用',exchange:'获赠股票',expo:'街区奖励',raffle:'抽奖券 ×2',works:'免费翻修'})[t.kind];
  const who=owned?face(lot.owner):t.kind==='land'?'<i class="landPin" style="--ink:'+t.color+'"></i>':art(marks[t.kind]??7);
  const b=btn('<small>'+(delta?'+'+delta:'当前')+'</small>'+who+'<span>'+t.name+'<em>'+info+'</em></span>',()=>town(id,()=>route(full)),!delta?'here':'');
  b.dataset.tile=id;$('itinerary').append(b);
 }
 if(s.timed&&s.phase!=='over')$('routeClock').textContent=timer.left()?mmss(timer.left()):'最后一轮';
}
function town(id,back){
 const t=tilesFor(s)[id],l=s.lots[id];
 const owns=l.owner>=0;
 const can=myTurn()?choices(s).filter(m=>['upgrade','offer','sell'].includes(m.a)&&m.k===id||m.a==='buy'&&id===s.players[s.turn].pos):[];
 panel('tile',t.name,'<p>'+esc(t.desc)+'</p>'+(t.kind==='land'?'<div class="list"><div class="line">业主<b>'+(!owns?'尚未出售':esc(s.players[l.owner].name)+' · '+l.level+' 级')+'</b></div>'+
  '<div class="line">市值<b>'+money(owns?value(s,id):t.price)+'</b></div><div class="line">租金<b>'+money(rent(s,id))+'</b></div></div>':''),
 [...can.map(c=>[esc(c.label)+(c.a==='buy'?'':' · '+esc(c.desc.match(/\d+(?=\D*$)/)?.[0]||'')),()=>confirmAction(c),c.a!=='sell']),...(typeof back==='function'?[['查看路线',back]]:[]),['返回棋盘',close]],'BAY GUIDE　 /　 '+String(id).padStart(2,'0'));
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
 const rows=s.lots.flatMap((l,id)=>l.owner===i?[[tiles[id].name+' · '+l.level+' 级','租金 '+rent(s,id)+'　'+(list.some(m=>m.a==='upgrade'&&m.k===id)?'可翻修':'净值 '+value(s,id))+'　›',()=>town(id)]]:[]);
 showList(esc(p.name)+'的地产',rows,'掷骰后落在未出售的地产上即可购买。',manage?'asset':'inspect','<p>现金 '+money(p.cash)+'　净值 '+money(worth(s,i))+'　共 '+rows.length+' 处</p><p>持股市值 '+money(stockValue(s,i))+'　累计股息 '+money(p.dividends)+'　已实现盈亏 '+money(p.realized)+'</p>'+(p.restarts?'<p>重整 '+p.restarts+' 次　净值扣除 '+money(p.penalty)+'</p>':'')+(manage?'<p>点击地名查看租金、翻修或出售。每回合掷骰前可翻修一次。</p>':''));
}
function choicesFor(i){return myTurn()&&actor(s)===i?choices(s):[];}
function subMenu(a){
 const i=me(),p=s.players[i],list=choicesFor(i).filter(c=>c.a===a);
 if(a==='item'){
  const effects=[p.compass?'引航灯已点亮':'',p.coupon?'下次翻修半价':'',p.shield?'防潮堤保护中':''].filter(Boolean);
  const rows=Array.from(new Set(p.items)).map(k=>{
   const c=list.find(m=>m.k===k);
   return [items[k].name+' ×'+p.items.filter(j=>j===k).length,items[k].desc+(c?'　使用 ›':''),()=>c?confirmAction(c):toast('仅在自己的回合掷骰前使用，每回合限一件')];
  });
  showList('随身道具',rows,'市集和宝箱里可能藏着新道具。','bag','<p>'+(effects.join('　·　')||'每回合掷骰前可以使用一件道具。')+'</p>');return;
 }
 showList(a==='sell'?'变卖地产':'收购地产',list.map(c=>[c.label,c.desc+'　›',()=>confirmAction(c)]),
 '掷骰前可向其他人收购一处买得起的地产。当前没有可发出的报价。','deals',a==='sell'?'<p>出售后将收回地产净值的 70%。</p>':'<p>商会按市值和街区持有量定价。卖家可以选择是否接受。</p>');
}
function confirmAction(c){
 const current=s;
 panel('confirm',esc(c.label),'<p>'+esc(c.desc)+'</p>',[['取消',close],['确定',()=>{
  if(current!==s){close();return toast('回合已经变化');}
  close();act(c);
 },true]]);
}
function news(){
 const history=s.log.slice().reverse().map(m=>'<div class="line log">'+esc(m)+'</div>').join('');
 panel('log','商会动态','<div class="list">'+history+'</div>',[['净值走势',analysisPanel],...(local?[]:[['房间消息',radio]])]);
}
function radio(){
 if(!room)return;
 const submit=()=>{const text=$('msg').value.trim();if(text)send({type:'chat',text});close();};
 panel('radio','房间消息','<div class="bar"><b class="code">'+room.code+'</b><small>在线 '+room.online.filter(Boolean).length+' / '+room.names.length+'</small></div><p>比赛中仅原席位能重新连接。</p>'+
 chat.slice(-5).map(t=>'<p>'+esc(t)+'</p>').join('')+'<div class="row"><input maxlength="60" placeholder="和同桌聊两句" id="msg"></div>',[['发送消息',submit,true]]);
 $('msg').focus();$('msg').onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)submit();};
}
function graph(state){
 let data=state.history?.slice()||[state.players.map(()=>1800)];
 if(state.phase!=='over')data.push(state.players.map((_,i)=>worth(state,i)));
 if(data.length>340)data=Array.from({length:340},(_,i)=>data[Math.round(i*(data.length-1)/339)]);
 const limit=Math.max(...data.flat(),2000),base=Math.floor(Math.min(...data.flat(),1500)/500)*500;
 const top=Math.ceil(limit/500)*500;
 const point=(v,k)=>[43+339*k/Math.max(1,data.length-1),115-(v-base)*99/(top-base)];
 const lines=state.players.map((p,i)=>{
  const pts=data.map((r,k)=>point(r[i],k)),[x,y]=pts.at(-1);
  return '<polyline points="'+pts.map(q=>q.join(',')).join(' ')+'" stroke="'+colors[i]+'" stroke-width="3.4" stroke-linejoin="round" fill="none"/><circle cx="'+x+'" cy="'+y+'" r="4.4" fill="'+colors[i]+'" stroke="#fff"/>';
 }).join('');
 return '<svg class="graph" viewBox="0 0 395 145" role="img" aria-label="从开局到当前的净值变化"><path d="M43 16H385M43 65H385M43 115H385" stroke="#8cbfcc66" stroke-dasharray="5 5"/><g fill="#d5e7ee" font-size="13"><text x="0" y="20">'+top+'</text><text y="119">'+base+'</text><text x="42" y="138">开局</text><text x="380" y="138" text-anchor="end">第 '+state.round+' 轮</text></g>'+lines+'</svg>';
}
function ranks(){
 const order=s.players.map((_,i)=>i).sort((a,b)=>worth(s,b)-worth(s,a));
 return '<div class="list standings">'+(s.phase==='over'?s.ranking:order).map((i,j)=>{
  const p=s.players[i],stock=stockValue(s,i),net=worth(s,i);
  const profit=p.realized+stock-p.stocks.reduce((sum,h)=>sum+h.cost,0);
  return '<details '+(s.players.length===1?'open':'')+'><summary class="line">'+face(i)+'<strong>'+(j+1)+'　'+esc(p.name)+'</strong><span class="spacer"></span><b>'+(p.out?'破产':money(net))+'</b></summary>'+
   '<div class="breakdown"><span>现金 '+money(p.cash)+'</span><span>地产 '+money(net-p.cash-stock+(p.penalty||0))+'</span><span>股票 '+money(stock)+'</span>'+
   (p.restarts?'<span>重整 '+p.restarts+' 次　净值 −'+money(p.penalty)+'</span>':'')+'<span>股市总盈亏 <b class="'+(profit<0?'down':'up')+'">'+(profit>0?'+':'')+money(profit)+'</b>　含股息 '+money(p.dividends)+'</span></div></details>';
 }).join('')+'</div>';
}
function analysisPanel(){
 panel('stats','净值走势',graph(s)+ranks(),[['返回棋盘',close,true]],'MARKET REPORT');
}
function final(){
 const won=s.winner>=0&&(local?!s.players[s.winner].bot:s.winner===room.seat);
 play(won?'win':'lose');
 const replay=local?()=>{const day=s.daily;home();if(day)daily();else setup();}:()=>send({type:'again'});
 let summary=s.timed?'<p class="dailyBest">20 分钟商战　·　完成 '+s.round+' 轮　·　'+s.lots.length+' 格</p>':'';
 if(s.daily){
  const key='daily-'+s.daily,best=Math.max(read(key,0),worth(s,0));
  write(key,best);summary='<p class="dailyBest">'+s.daily+'　个人最佳　'+money(best)+'</p>'+medals(worth(s,0));
 }
 panel('final',esc(s.title),'<p>'+esc(s.message)+'</p>'+summary+graph(s)+ranks(),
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
function queueBot(){
 clearTimeout(botTimer);
 if(!local||!s||rolling||mode||s.phase==='over'||document.hidden||!s.players[actor(s)].bot)return;
 botTimer=setTimeout(()=>{
  if(mode||!s||rolling||!local||document.hidden)return;
  const move=botMove(s);if(move)advance(move);
 },timeForBot(s.phase)/config.speed);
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
 else send({type:'action',rev:room.rev,a:c.a,k:c.k});
}
function fallBack(){
 show('flat',true);show('world',false);show('view',false);
 return {set(state){
  const root=$('flat'),tiles=tilesFor(state),side=tiles.length/4,n=side+1;
  root.style.gridTemplateColumns=root.style.gridTemplateRows='repeat('+n+',minmax(0,1fr))';
  root.innerHTML='<div style="grid-area:2 / 2 / '+n+' / '+n+'">金湾商会</div>';
  root.dataset.size=tiles.length;
  tiles.forEach((t,id)=>{
   const v=n-id%side,[x,y]=[[v,n],[1,v],[n+1-v,1],[n,n+1-v]][Math.floor(id/side)];
   const owner=state.lots[id].owner;
   const tokens=state.players.flatMap((p,j)=>p.pos===id&&!p.out?[j+1]:[]).join(' ');
   const b=btn(t.name+'<br>'+(tokens?'● '+tokens:owner>=0?'属 '+(owner+1):t.price||''),()=>town(id));
   b.style.gridArea=y+' / '+x;b.style.background=owner>=0?colors[owner]:t.color;root.append(b);
  });
 },resize(){},frame(){},view(){}};
}
function ensureBoard(){
 if(board)return;
 show('loading',true);
 loadingBoard??=import('./board.js').then(mod=>mod.createBoard($('world'),{select:town,play})).catch(e=>{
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
 clearTimeout(botTimer);clearTimeout(motionTimer);clearTimeout(opening);
 if(local){
  if(s.phase==='over')write(slotName(s),null);else saveLocal();
  if(!s.daily)write('recent',s.phase==='over'?null:'local');
 }
 if(!old){
  show('game',true);show('home',false);show('loading',false);
  ensureBoard();board?.resize();board?.view('reset');zoomed=false;
 }
 if(['confirm','deals','bag','asset','tile','inspect','route'].includes(mode))close();
 if(!local&&actor(s)===room.seat&&actor(old||s)!==room.seat&&mode&&!['final','radio'].includes(mode))close();
 displayTime();
 rolling=action?.a==='roll';
 board?.set(s,action,config.speed,night);
 const actionSound={invest:'tradeBuy',divest:'tradeSell',item:'card',offer:'trade',accept:'trade',reject:'click',buy:'buy',upgrade:'build',sell:'rent',bankrupt:'lose'};
 if(actionSound[action?.a])play(actionSound[action.a]);
 if(old&&old.market.round!==s.market.round&&s.phase!=='over')play('news');
 arcade.refresh(s,action);
 if(rolling){
  render(old);
  $('ticker').textContent='';show('float',false);
  const speed=config.speed;
  opening=setTimeout(()=>{if(!s||!rolling)return;$('float').textContent=s.dice.join(' + ')+' = '+s.move.steps;show('float',true);},770/speed);
  motionTimer=setTimeout(()=>{
   rolling=false;show('float',false);
   if(s.card)play('card');else if(s.players[s.turn].cash<old.players[s.turn].cash)play('rent');
   render();arcade.refresh(s);queueBot();
  },delay??timeForRoll(s)/speed);
 }else{
  show('float',false);render();
  if(s.phase==='over')final();else{
   if(old&&actor(old)!==actor(s)&&myTurn())play('turn');
   queueBot();
  }
 }
}
function render(snapshot=s){
 if(!s)return;
 const i=actor(s),p=s.players[i],mine=myTurn(),tiles=tilesFor(s);
 arcade.toolbar(snapshot);
 $('round').textContent=(s.daily?'挑战 · ':'')+'第 '+s.round+(s.timed?'':' / '+s.rounds)+' 轮';
 show('voyage',s.timed&&s.phase!=='over');
 $('game').classList.toggle('timed',!!s.timed);
 $('game').classList.toggle('network',!local);
 paintClock();
 $('speed').textContent=config.speed+'×';show('room',!local);
 if(!local)$('room').innerHTML=icon('chat')+room.code;
 const area=$('players');area.replaceChildren();
 snapshot.players.forEach((u,j)=>{
  const role=u.out?'已破产':u.bot?'机器人':local?'玩家 '+(j+1):j===room.seat?'我':room.online[j]?'在线':'离线托管';
  const b=btn(face(j)+'<span class="meta"><b>'+esc(u.name)+'</b><small>'+role+'　·　'+snapshot.lots.filter(l=>l.owner===j).length+' 处</small></span>'+
   '<span class="values"><b>'+money(u.cash)+'</b><small>'+money(worth(snapshot,j))+'</small></span>',()=>portfolio(j,j===me()),(i===j?'active ':'')+(u.out?'out':''),'player-'+j);
  area.append(b);
 });
 if(i>=0&&area.scrollWidth>area.clientWidth)area.scrollLeft=Math.max(0,$('player-'+i).offsetLeft-area.offsetLeft-8);
 show('solo',s.goal>0);
 if(s.goal)$('solo').innerHTML='单人目标　'+money(worth(snapshot,0))+' / '+money(s.goal)+'<meter min="0" max="'+s.goal+'" value="'+worth(snapshot,0)+'"></meter>';
 const graphVisible=s.players.length<4&&innerHeight>710&&innerWidth>850;
 show('portfolioGraph',graphVisible);
 if(graphVisible){
  $('portfolioGraph').innerHTML='<div class="chartLine">净值走势<b>查看详情 ↗</b></div>'+graph(snapshot);
  $('portfolioGraph').onclick=analysisPanel;
 }
 $('feed').innerHTML=snapshot.log.slice(-3).map(m=>'<div>'+esc(m)+'</div>').join('');
 const t=$('turn');t.replaceChildren();
 if(i<0){t.append(btn('查看结算',final,'gold'));return;}
 const actTitle=rolling?'正在掷骰…':s.phase==='roll'?p.bot?'正在经营':mine?'请行动':'思考中':s.title;
 t.innerHTML='<h3>'+face(i)+esc(p.name)+' · '+esc(actTitle)+'<span id="time"></span></h3><p></p><div class="act"></div>';
 let msg=rolling?'两枚骰子决定这次的航程。':s.message;
 if(s.phase==='roll'&&!rolling){
  msg=p.compass?'引航灯已开启，本次前进 6 格。':s.used.item||s.used.upgrade||s.used.offer||s.used.stock||s.used.spin?s.log.at(-1):
  p.bot?'机器人正在规划本轮投资。':mine&&p.tickets?'有 '+p.tickets+' 张抽奖券。掷骰前可以抽奖和买卖股票。':s.goal?'每轮结束按地产等级获得游客收入。':'掷骰前可以使用道具、翻修或收购地产。';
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
    if(['offer','upgrade','sell','item','invest','divest','spin'].includes(c.a))continue;
    const label=c.a==='roll'?art(15)+c.label:c.a==='buy'?'买入　'+tiles[p.pos].price:c.label;
    dest.append(btn(label,()=>act(c),['reject','skip'].includes(c.a)?'':'gold','do-'+c.a));
   }
  }
 }
}

$('daily').onclick=daily;
$('local').onclick=()=>{nHumans=1;config=newTable(read('cfg'));setup();};
$('create').onclick=()=>{config=newTable(read('cfg'));newNet();};$('join').onclick=()=>newNet(true);$('resume').onclick=resume;
$('instructions').onclick=help;$('rules').onclick=help;$('pause').onclick=pause;
$('speed').onclick=setSpeed;$('day').onclick=()=>{if(!rolling)lighting();};
$('log').onclick=news;$('bag').onclick=()=>subMenu('item');$('trade').onclick=()=>subMenu('offer');
$('asset').onclick=()=>portfolio(me(),true);$('room').onclick=radio;
$('rank').onclick=analysisPanel;$('round').onclick=()=>route();$('voyage').onclick=()=>route();
$('tilt').onclick=()=>board?.view('tilt');
$('zoom').onclick=()=>{zoomed=!zoomed;board?.view(zoomed?'in':'reset');};
addEventListener('keydown',e=>{
 if(e.key==='Escape'){if(mode)dismiss();else if(s)pause();return;}
 if(mode||e.repeat||!s)return;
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
if(pin)newNet(true,pin.slice(0,5).toUpperCase());

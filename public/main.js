import {islands,dock,neighbors,locations,resources} from './atlas.js';
import {distance,clamp,worldPos,prompt,closest,notes,tuneFor,items,upgrades,offerings,currentGoal,goalText,bearing,diff} from './voyage.js';
import {createSound} from './sound.js';
import {createChart} from './chart.js';
import {createBook} from './logbook.js';
import {tracked} from './contracts.js';
import {courses,raceHud} from './regatta.js';
import {createDecor} from './decor-ui.js';

const $=id=>document.getElementById(id);
const touch=matchMedia('(pointer:coarse)').matches;
const snd=createSound();
const paths={
 sail:'M12 2v15H3l9-15M15 7l6 10h-6zM2 20q5 3 10 0 5 3 10 0',
 crew:'M15 21v-2a6 6 0 00-12 0v2M9 11a4 4 0 100-8 4 4 0 000 8M16 4a3.5 3.5 0 010 7m1 3q5 1 5 7',
 book:'M12 21c-3-3-6-3-10-3V4q5-1 10 2 5-3 10-2v14q-6-1-10 3V6M6 8l3 1m-3 3 3 1m6-4 4-1m-4 5 4-1',
 compass:'M21 12a9 9 0 11-18 0 9 9 0 0118 0M1 12h4m14 0h4M12 1v4m0 14v4M16 8l-2.5 5.5L8 16l2.5-5.5z',
 map:'M2 6l7-3 6 3 7-3v15l-7 3-6-3-7 3zM9 3v15m6-12v15',
 bag:'M5 20h14a2 2 0 002-2l-1-9Q19 5 15 5H9Q5 5 4 9L3 18a2 2 0 002 2M9 5V3h6v2M4 12h16m-12-2v5m8-5v5',
 camera:'M3 7h4l2-3h6l2 3h4q1 0 1 2v9q0 2-2 2H4q-2 0-2-2V9q0-2 1-2M16.5 13a4.5 4.5 0 11-9 0 4.5 4.5 0 019 0',
 menu:'M4 6h16M4 12h16M4 18h16',
 talk:'M3 4h18v13H9l-6 4zM7 10h2m2 0h2m2 0h2',
};
const icon=k=>'<svg aria-hidden="true" class="ico" viewBox="0 0 24 24"><path d="'+paths[k]+'"/></svg>';
for(const el of document.querySelectorAll('[data-ico]'))el.insertAdjacentHTML('afterbegin',icon(el.dataset.ico));
const nav=[['map','航图','M'],['book','委托','J'],['bag','工坊','B'],['crew','同行','F'],['camera','摄影','P'],['menu','菜单','Esc']];
$('nav').innerHTML=nav.map(([id,name,k])=>`<button id="nav-${id}" title="${name}（${k}）">${icon(id)}<small>${name}</small></button>`).join('');
const read=(k,f)=>{try{return JSON.parse(localStorage.getItem('beyond-'+k))??f;}catch{return f;}};
const write=(k,v)=>{try{localStorage.setItem('beyond-'+k,JSON.stringify(v));}catch{toast('浏览器禁止本地存储，请保管你的航程密钥');}};
let records=read('saves',[]),muted=read('mute',false),quality=read('quality','auto'),help=read('help',true);
let socket,state,code,seat=0,token,frame,mode='',toastTimer,marker=-1,sceneLoading,photo=false,autoResume,tries=0,forcePhoto=false,grade=0,disconnected=false;
let lastAudio=0,lastStep=0,lastWhale=-2,lastMessage=-1,openClock=0,queued='',lastSaved=0;
let steering={x:0,y:0},keys=new Set(),lastPacket='',lastMove=0,pendingTune=false;
const cssFilters=['none','saturate(1.38) contrast(1.06)','sepia(.4) saturate(1.16) contrast(1.09)','grayscale(1) contrast(1.2)'];
const chart=createChart($('chart'),{onClose:closePane,onRoute:route,onPin:pin});
const book=createBook($('book'),{onClose:closePane,onPin:pin,onAction:m=>send({type:'action',...m})});
const decor=createDecor($('decor'),{onClose:closePane,onAction:m=>send({type:'action',...m})});
snd.setMusic('title');snd.mute(muted);
const musicStart=()=>snd.unlock();
document.addEventListener('pointerdown',musicStart,{once:true});
document.addEventListener('keydown',musicStart,{once:true});
document.addEventListener('click',e=>{if(e.target.closest('button'))snd.play('click');});
function toast(text,ms=2900){
 if(!text)return;
 clearTimeout(toastTimer);$('toast').textContent=text;$('toast').hidden=false;
 toastTimer=setTimeout(()=>$('toast').hidden=true,ms);
}
function title(){
 $('start').innerHTML=icon('sail')+(records.length?'继续旅程':'开启旅程');
 $('lounge').hidden=location.pathname==='/';
}
function closePane(){
 if(mode==='tune'&&state?.players[seat].doing>=0){act('cancel');pendingTune=true;}
 mode='';$('dialog').hidden=true;chart.close();book.close();decor.close();neutral();
}
function modal(id,tag,name,body,buttons=[]){
 chart.close();book.close();decor.close();mode=id;neutral();
 $('dialog').hidden=false;
 $('card').innerHTML='<button id="dismiss" class="x" aria-label="关闭">×</button><div class="kicker">'+tag+'</div><h2>'+name+'</h2>'+body+'<div class="act"></div>';
 $('card').scrollTop=0;$('dismiss').onclick=closePane;
 buttons.forEach(([title,fn,accent],i)=>{
  const b=document.createElement('button');b.textContent=title;b.className=accent?'gold':'';
  b.id='btn-'+id+'-'+i;b.onclick=fn;$('card').querySelector('.act').append(b);
 });
}
function enter(id,fn){
 $(id).focus();$(id).onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)fn();};
}
function saves(){
 const buttons=records.map((item,j)=>[item.label+' · '+new Date(item.date).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}),()=>connect('resume',item.token),j===0]);
 buttons.push(['新建旅程',()=>connect('create')],['用密钥恢复',restoreBox]);
 modal('saves','TRAVEL ARCHIVE','航程存档','<p>服务器会在航行中自动保存。两位船员拥有各自的航程密钥。换设备前，在同行菜单里抄好你的密钥。</p>',buttons);
}
function restoreBox(){
 const go=()=>{const v=$('secret').value.trim();if(!/^[a-zA-Z0-9_-]{30}$/.test(v))return toast('请输入完整的 30 位航程密钥');connect('resume',v);};
 modal('restore','TRAVEL ARCHIVE','恢复旅程','<input id="secret" placeholder="输入自己的航程密钥" autocomplete="off">',[['恢复',go,true]]);
 enter('secret',go);
}
function join(prefill=''){
 const go=()=>{const v=$('room').value.trim();if(!/^[0-9]{4}$/.test(v))return toast('请输入四位数字房间码');connect('join',v);};
 modal('join','JOIN THE CREW','加入同行','<p>向已进入游戏的搭档索取四位数字房间码。</p><input id="room" maxlength="4" placeholder="房间码" inputmode="numeric" pattern="[0-9]{4}" autocomplete="off">',[['登船',go,true]]);
 $('room').oninput=e=>{e.target.value=e.target.value.replace(/[^0-9]/g,'');};
 $('room').value=prefill;enter('room',go);
}
function options(){
 const list=['eco','auto','fine'],names=['轻量','均衡','精细'];
 modal('settings','PREFERENCES','设置','<p>精细画质可以保留更高的渲染分辨率。设备发热或帧率偏低时，使用轻量模式关闭实时阴影。</p>',[
  ['画质 · '+names[list.indexOf(quality)],()=>{quality=list[(list.indexOf(quality)+1)%3];write('quality',quality);frame?.setQuality(quality);options();}],
  ['声音 · '+(muted?'关':'开'),()=>{muted=!muted;snd.mute(muted);write('mute',muted);options();}],
  ['按键提示 · '+(help?'开':'关'),()=>{help=!help;write('help',help);options();}],
  ['切换全屏',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{toast('请使用浏览器的全屏功能');}}],
  ['航行指南',instructions],['完成',closePane,true]]);
}
function instructions(){
 modal('help','PILOT HANDBOOK','航行指南',`
  <p>先按 E 自动靠港，再按 E 下船。在村口找海图师阿岚，依次收集材料、敲响四座风塔，最后抵达穹顶神殿。可以独自出发，或在「同行」邀请另一人。</p>
  <h3>掌舵</h3><p>W / S 前进或后退，A / D 转向，空格升高，Q 下降。Shift 加速。M 选岛后自动航行，移动可取消。E 停靠或登岛，H 交接船舵。自动飞行途中可在甲板上走动。</p>
  <h3>落地</h3><p>WASD 行走，Shift 奔跑，空格跳跃，再按一次滑翔。靠近光标按 E 互动，R 回船。岛内地图可标记素材。B 打开工坊，J 接委托。打开菜单时，世界仍在运行。</p>
  <h3>飞行试炼</h3><p>在工坊或按 G 选择赛道，手动驾驶穿过发光的门。搭档可在甲板上按 E 引导顺风。首通奖励的星砂能在工坊换取船上摆件。</p>
  <h3>视角与触控</h3><p>拖动画面转向，滚轮缩放，C 切换甲板视角，P 摄影。横屏触控使用摇杆、升降、加速与画面右下方的互动键。</p>`,[['知道了',closePane,true]]);
}
function menu(){
 modal('menu','BEYOND THE CLOUDS','航行菜单','<p>飞船与两位船员的位置、物资和建设进度共同保存。'+(lastSaved?'最近保存于 '+new Date(lastSaved).toLocaleTimeString('zh-CN')+'。':'')+'</p>',[
 ['继续航行',closePane,true],['现在保存',()=>send({type:'save'})],['航行指南',instructions],['设置',options],['保存并返回标题',leave]]);
}
function copy(value){
 const manual=()=>{
  let e=$('copy');if(!e){e=document.createElement('input');e.id='copy';e.readOnly=true;$('card').append(e);}
  e.value=value;e.select();toast(document.execCommand('copy')?'已复制':'长按选中的文字复制');
 };
 if(navigator.clipboard?.writeText)navigator.clipboard.writeText(value).then(()=>toast('已复制')).catch(manual);else manual();
}
function invite(){
 const url=new URL(location.pathname,location.href);url.searchParams.set('room',code);
 modal('crew','THE CREW','邀请同行','<p>分享邀请码，搭档可以直接登船。重新开启航程后请使用新的房间码。</p><div class="code">'+code+'</div><p>我的位置 · '+['橙衣旅人','青衣旅人'][seat]+'　搭档'+(state.online[1-seat]?'在线':'暂未登船')+'</p>',[
  ['复制邀请链接',()=>copy(url.href),true],['发送消息',message],['我的航程密钥',()=>modal('key','PRIVATE KEY','我的航程密钥','<p>仅在换设备时使用。密钥能直接接管你的角色，请勿发给其他人。请只用四位数字房间码邀请朋友。</p>',[['复制自己的密钥',()=>copy(token),true],['返回',invite]])]]);
}
function message(){
 const go=()=>{send({type:'note',text:$('msg').value});closePane();};
 modal('msg','RADIO','给搭档传话','<input id="msg" placeholder="我在风铃港等你" maxlength="64">',[['发送',go,true]]);
 enter('msg',go);
}
function workshop(){
 const s=state,l=s.level,p=s.players[seat],deck=p.land<0;
 modal('craft','AIRSHIP WORKSHOP','云雀号  ·  '+['初航','逐风','花园','金翼'][l],
  '<div class="shelf">'+resources.map((name,j)=>'<b>'+name+'<em id="qty'+j+'">'+s.bag[j]+'</em></b>').join('')+'</div>'+
  (l<3?'<h3>下一阶段　'+upgrades[l][0]+'</h3><p>'+items(upgrades[l][1])+'</p><p>'+upgrades[l][2]+'</p>':'<p>船体已完成全部升级。下一次远航，去找回散落各岛的信吧。</p>')+
  '<p>吃烤云鲤能让两位旅人加速两分钟。风铃港有位商人正在为一只小狐狸寻找新家。</p>',
  [...(l<3?[[deck?'建造升级':'先回到甲板',()=>{act(deck?'build':'board');closePane();},true]]:[]),
   ['甲板布置',()=>{closePane();mode='decor';decor.open(state,seat);}],
   ['飞行试炼',races],['烤云鲤 ×1',()=>{act('cook');closePane();}],
   ...(deck?[[s.lamps?'熄掉船灯':'点亮船灯',()=>{act('lamps');closePane();}],
    ...(l>=2?[[s.grove>s.time?'花圃 · '+Math.ceil(s.grove-s.time)+' 秒':'收获花圃',()=>{act('crop');closePane();}]]:[]),
    ...(seat!==s.ship.pilot?[[p.pose?'站起来':'坐下观景',()=>{act('rest');closePane();}]]:[])]:[]),
   ['旅程记录',journal]]);
}
function challenge(op,id){
 send({type:'action',a:'race',op,id});
}
function races(){
 const s=state,active=s.race;
 modal('trials','SKY REGATTA','飞行试炼',
  '<p>掌舵手动穿环，经过首环开始计时。搭档可以在甲板上引导顺风，扩大当前光环。使用自动导航会结束试炼。</p>'+
  courses.map(c=>'<h3>'+c.name+'　·　'+c.gates.length+' 环</h3><p>'+c.description+'　'+(s.raceBest?.[c.id]?'最佳 '+s.raceBest[c.id].toFixed(2)+' 秒':'首通奖励 '+c.reward+' 星砂')+'</p>').join(''),
  active?[[s.ship.pilot===seat?'退出试炼':'回到赛道',()=>{if(s.ship.pilot===seat)challenge('cancel');closePane();}],['继续飞行',closePane,true]]:
   courses.map(c=>[c.name,()=>selectCourse(c),s.ship.docked===c.island]));
}
function selectCourse(c){
 const s=state,b=s.ship,other=b.pilot!==seat&&s.online[b.pilot];
 const canSail=fn=>()=>{
  if(other)return toast('请先让掌舵的搭档交接船舵');
  if(s.players[seat].land>=0)act('board');
  if(b.pilot!==seat)act('helm');
  fn();closePane();
 };
 const start=canSail(()=>challenge('start',c.id));
 const travel=canSail(()=>act('route',c.island));
 modal('course','SKY REGATTA',c.name,
  '<p>'+c.description+' 首环距飞船约 '+Math.round(distance(b,c.gates[0]))+' 米。</p><p>从'+islands[c.island].name+'的码头出发，先向'+(c.id===2?'左':'右')+'转至箭头指向正前方，再加速爬升。光环两面都能穿过。</p>'+
  (b.docked===c.island?'':'<p>也可以先自动飞往出发岛，停靠后从工坊或按 G 开始挑战。</p>'),
  [['返回',races],...(b.docked===c.island?[]:[['飞往'+islands[c.island].name,travel]]),['开始试炼',start,true]]);
}
function use(){
 if(state?.race&&state.players[seat].land<0&&state.ship.pilot>=0&&state.online[state.ship.pilot]){
  if(state.ship.pilot===seat)return races();
  return challenge('assist');
 }
 act('use');
}
function journal(){
 const s=state,k=currentGoal(s);
 modal('journal','SONG OF THE WIND','风之回响',
  '<p>很久以前，群岛间回荡的风铃会为天鲸引路。直到一场大风暴吹散了它的歌声。</p><h3>'+goalText(s)+'</h3>'+
  (k>=0?'<p>'+islands[k].story+'</p>':'<p>天鲸已归来。你依然可以探索群岛、接取委托或与搭档合影。</p>')+
  (offerings[k]?'<p>修复所需　'+items(offerings[k])+'</p>':'')+
  '<div class="line">探索 '+s.visits.length+' / 15　 ·　风塔 '+s.lit.length+' / 4　 ·　宝箱 '+s.chests.length+' / 15</div>'+
  '<h3>漂流信笺　'+s.letters.length+' / 9</h3>'+s.letters.map(j=>'<p>'+islands[j].name+'　'+islands[j].story+'</p>').join(''),
  [['查看航图',atlas,true],['委托簿',jobs],['指引主线',()=>{marker=-1;closePane();}]]);
}
function tune(){
 const p=state.players[seat],o=locations[p.doing];if(!o)return;
 const seq=tuneFor(o.island);
 modal('tune','WIND CHIME',o.name,'<p>用材料修好风塔，让四枚音符按顺序响起。</p><p>'+items(offerings[o.island])+'</p><div class="notes">'+seq.map((k,j)=>'<span style="color:'+(j<p.tune.length?'#ffce74':'#aef4ef')+'">'+notes[k]+'</span>').join(' ')+'</div>',
  notes.map((note,j)=>[note,()=>{snd.play('note'+j);act('note',j);}]));
}
function atlas(){closePane();mode='chart';chart.open(state,seat);}
function jobs(){closePane();mode='book';book.open(state,seat);}
function pin(id){marker=id;closePane();toast('已标记 · '+locations[id].name);}
function route(k){
 const land=state.players[seat].land>=0;
 if(land)act('board');
 if(!land||state.ship.docked!==k)act('route',k);
 if(marker>=0&&locations[marker]?.island!==k)marker=-1;
 closePane();
}
function togglePhoto(){
 photo=!photo;neutral();$('hud').hidden=photo;$('shutter').hidden=!photo;frame.ctrl.photo=photo;
 if(!photo){frame.ctrl.zoom=1;frame.ctrl.locked=true;grade=0;$('world').style.filter='';}
}
function savePhoto(){
 const src=$('world'),image=document.createElement('canvas');
 image.width=src.width;image.height=src.height;
 const c=image.getContext('2d');c.filter=cssFilters[grade];c.drawImage(src,0,0);
 image.toBlob(blob=>{
  if(!blob)return;
  const url=URL.createObjectURL(blob),el=document.createElement('a');el.href=url;el.download='云海彼端-'+Date.now()+'.jpg';el.click();
  setTimeout(()=>URL.revokeObjectURL(url),15000);
 },'image/jpeg',.95);
}
function send(m){if(socket?.readyState===1)socket.send(JSON.stringify(m));}
function act(a,k){send({type:'action',a,k});}
function remember(){
 const p=state.players[seat],b=state.ship;
 const label=islands[p.land]?.name||islands[b.docked]?.name||'飞行中';
 const row={label:label+'　'+state.lit.length+'/4 塔',date:Date.now(),token,code};
 records=[row,...records.filter(r=>r.token!==token)].slice(0,24);write('saves',records);
 try{sessionStorage.setItem('crew-'+code,token);}catch{}
}
function leave(){
 clearTimeout(autoResume);
 if(state)remember();
 if(photo)togglePhoto();
 closePane();send({type:'leave'});const old=socket;socket=null;old?.close();state=null;token='';marker=-1;tries=0;
 $('front').hidden=false;$('game').hidden=true;$('loading').hidden=true;
 history.replaceState(null,'',location.pathname);
 snd.ambient({wind:0,night:0,rain:0,engine:0,water:0});snd.setMusic('title');title();
}
function connect(op,value){
 closePane();$('loading').hidden=false;$('loadText').textContent=tries?'航路重连中':'正在展开航图';
 if(!sceneLoading)sceneLoading=import('./director.js').then(m=>frame=m.director($('world'),quality));
 sceneLoading.catch(e=>{console.error(e);sceneLoading=null;leave();toast('无法初始化 3D 画面，请使用支持 WebGL 的浏览器',7500);});
 const url=new URL('ws',location.href);url.protocol=location.protocol==='https:'?'wss:':'ws:';
 const c=socket=new WebSocket(url);
 const timer=setTimeout(()=>{if(c.readyState===0)c.close();},8500);
 c.onopen=()=>{
  clearTimeout(timer);
  let previous;
  try{previous=sessionStorage.getItem('crew-'+value);}catch{}
  send(op==='create'?{type:op}:op==='join'?{type:op,code:value,token:previous}:{type:op,token:value});
 };
 c.onclose=e=>{
  clearTimeout(timer);
  if(socket!==c)return;
  if(e.code===4001||!token||++tries>16){leave();toast(e.code===4001?'该角色已在别处上线':'无法连接服务器，请稍后继续旅程');return;}
  disconnected=true;$('loading').hidden=false;$('loadText').textContent='航路重连中';
  autoResume=setTimeout(()=>connect('resume',token),Math.min(3400,600*tries));
 };
 c.onmessage=e=>{
  if(socket!==c)return;
  const m=JSON.parse(e.data);
  if(m.type==='error'){leave();return toast(m.message,4500);}
  if(m.type==='warning')return toast(m.message);
  if(m.type==='note'){snd.play('bell');return toast('搭档　'+m.text,6000);}
  if(m.type==='saved'){lastSaved=m.saved;remember();return toast('航程已保存');}
  if(m.type==='room'){
   const entering=!state||disconnected;
   code=m.code;token=m.token;seat=m.seat;tries=0;disconnected=false;
   if(!entering&&state.online[1-seat]!==m.state.online[1-seat])toast(m.state.online[1-seat]?'搭档已登船':'搭档暂时离开');
   if(entering){
    marker=-1;lastWhale=m.state.whale;lastMessage=m.state.players[seat].serial;pendingTune=false;
    history.replaceState(null,'',location.pathname);
    sceneLoading.then(()=>{
     if(socket!==c)return;
     frame.snap();frame.ctrl.close=false;frame.ctrl.locked=true;
     requestAnimationFrame(()=>{
      if(socket!==c)return;
      $('game').hidden=false;$('front').hidden=true;$('loading').hidden=true;
      if(op==='create')toast('欢迎登上云雀号　·　'+(touch?'点击右下角自动航行':'按 E 自动飞往风铃港'),4400);
     });
    }).catch(()=>{});
   }
   state=m.state;lastSaved=m.saved;remember();
   if(mode==='crew')invite();return;
  }
  if(m.type!=='frame'||!state)return;
  const prev=state,p=m.state.players[seat];state=m.state;lastSaved=m.saved;
  if(p.serial!==lastMessage){
   lastMessage=p.serial;toast(p.tip);snd.play(p.fx);
   if(marker>=0&&closest(state,seat)?.id===marker&&p.fx!=='error')marker=-1;
  }
  if(p.doing<0)pendingTune=false;
  if(p.doing>=0&&!pendingTune&&(mode!=='tune'||prev.players[seat].tune.length!==p.tune.length))tune();
  if(mode==='tune'&&p.doing<0)closePane();
  if(prev.guide!==state.guide)journal();
  if(prev.finished!==state.finished&&state.finished){
   setTimeout(()=>{if(!state?.finished)return;
    modal('final','FINALE   /   THE SKY REMEMBERS','鲸歌重返云海','<p>风铃港的孩子们又听见了鲸歌。每当那道蓝色的背影飞过，人们就会想起你们曾点亮的四座风塔。</p><p>本次航程探索了 '+state.visits.length+' 座岛，寻找其余宝箱和信件的旅程还在继续。</p>',[['继续远航',closePane,true],['查看委托簿',jobs]]);
   },3800);
  }
  if(lastWhale!==state.whale){lastWhale=state.whale;snd.play('whale');}
  if(mode==='craft')state.bag.forEach((n,j)=>$('qty'+j).textContent=n);
  if(mode==='chart')chart.update(state,seat);if(mode==='book')book.update(state,seat);
  if(mode==='decor')decor.update(state,seat);
 };
}
title();
$('start').onclick=()=>records.length?connect('resume',records[0].token):connect('create');
$('join').onclick=()=>join();$('records').onclick=saves;$('how').onclick=instructions;$('prefs').onclick=options;
for(const [k,fn] of Object.entries({map:atlas,book:jobs,bag:workshop,crew:invite,camera:togglePhoto,menu}))$('nav-'+k).onclick=fn;
$('pin').onclick=journal;$('goal').onclick=()=>state.race?races():journal();
$('use').onclick=use;$('jump').onclick=()=>act('jump');
$('helm').onclick=()=>act('helm');$('radio').onclick=message;
$('photoExit').onclick=togglePhoto;$('photoMode').onclick=()=>frame.ctrl.close=!frame.ctrl.close;
$('grading').onclick=()=>{$('world').style.filter=cssFilters[grade=(grade+1)%cssFilters.length];};
$('photoMinus').onclick=()=>changeZoom(1.19);$('photoPlus').onclick=()=>changeZoom(.84);$('shoot').onclick=()=>forcePhoto=true;
const incoming=new URLSearchParams(location.search).get('room');
if(incoming)join(/^[0-9]{4}$/.test(incoming)?incoming:'');
function neutral(){
 keys.clear();steering.x=steering.y=0;
 $('joystick').firstElementChild.style.transform='';document.querySelectorAll('button.down').forEach(e=>e.classList.remove('down'));
 if(state){send({type:'move'});lastPacket='';}
}
function move(){
 if(!state||!frame||mode||photo||disconnected||document.hidden)return;
 const is=k=>Number(keys.has(k)),t=performance.now();
 const x=clamp(is('KeyD')+is('ArrowRight')-is('KeyA')-is('ArrowLeft')+steering.x,-1,1);
 const y=clamp(is('KeyW')+is('ArrowUp')-is('KeyS')-is('ArrowDown')+steering.y,-1,1);
 const packet=JSON.stringify({type:'move',x,y,az:Math.round((frame.ctrl.az||0)*1000)/1000,up:is('Space')+is('rise')-is('KeyQ')-is('fall'),boost:!!(is('ShiftLeft')||is('ShiftRight')||is('run'))});
 if(t-lastMove<32||packet===lastPacket&&t-lastMove<420)return;
 if(socket?.readyState===1){socket.send(packet);lastPacket=packet;lastMove=t;}
}
setInterval(move,40);
addEventListener('blur',neutral);
document.addEventListener('visibilitychange',()=>{if(document.hidden){neutral();send({type:'save'});}});
window.addEventListener('pagehide',()=>{if(state)remember();});
window.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&!e.repeat){
  if(mode)return closePane();if(photo)return togglePhoto();if(state)menu();return;
 }
 if(mode||!state||!frame||e.metaKey||e.ctrlKey||e.altKey||e.repeat)return;
 if(e.code==='KeyP')return togglePhoto();
 if(e.code==='KeyC'){frame.ctrl.close=!frame.ctrl.close;return;}
 if(photo)return;
 if(['KeyA','KeyD','KeyW','KeyS','KeyQ','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Space','ShiftLeft','ShiftRight'].includes(e.code)){
  e.preventDefault();keys.add(e.code);
  if(e.code==='Space'&&state.ship.pilot!==seat)act('jump');
  move();return;
 }
 const fn={KeyM:atlas,KeyJ:jobs,KeyB:workshop,KeyG:races,KeyF:invite,KeyT:message,KeyE:use,KeyH:()=>act('helm'),KeyR:()=>act('board'),KeyL:journal}[e.code];
 if(fn){e.preventDefault();fn();}
});
addEventListener('keyup',e=>{if(keys.delete(e.code))move();});
const stick=$('joystick');
function point(e){
 const b=stick.getBoundingClientRect(),x=(e.clientX-b.left-b.width/2)/(b.width*.38),y=(e.clientY-b.top-b.height/2)/(b.height*.38);
 const l=Math.max(1,Math.hypot(x,y));
 steering.x=x/l;steering.y=-y/l;
 stick.firstElementChild.style.transform='translate('+x*74/l+'%,'+y*74/l+'%)';move();
}
stick.onpointerdown=e=>{e.preventDefault();stick.setPointerCapture(e.pointerId);point(e);};
stick.onpointermove=e=>{if(stick.hasPointerCapture(e.pointerId))point(e);};
stick.onlostpointercapture=()=>{steering.x=steering.y=0;stick.firstElementChild.style.transform='';move();};
for(const el of document.querySelectorAll('[data-down]')){
 el.onpointerdown=e=>{e.preventDefault();el.setPointerCapture(e.pointerId);keys.add(el.dataset.down);el.classList.add('down');move();};
 el.onlostpointercapture=()=>{keys.delete(el.dataset.down);el.classList.remove('down');move();};
}
let drag=null;
const world=$('world');
world.oncontextmenu=e=>e.preventDefault();
world.onpointerdown=e=>{
 if(!frame||!state||mode)return;
 world.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY];frame.ctrl.locked=false;
};
world.onpointermove=e=>{
 if(!world.hasPointerCapture(e.pointerId)||!drag)return;
 const k=frame.ctrl;
 k.yaw=diff(k.yaw-(e.clientX-drag[0])*.006,0);
 k.pitch=clamp(k.pitch+(e.clientY-drag[1])*.005,-.24,1.17);
 drag=[e.clientX,e.clientY];
};
world.onlostpointercapture=()=>{drag=null;if(frame)frame.ctrl.locked=true;};
function changeZoom(r){if(frame)frame.ctrl.zoom=clamp(frame.ctrl.zoom*r,photo?.46:.74,photo?3:1.52);}
world.onwheel=e=>{e.preventDefault();changeZoom(e.deltaY>0?1.1:.9);};
function setText(id,v){if($(id).textContent!==v)$(id).textContent=v;}
function labelAt(id,v,h){
 const pos=frame.project(v,h),node=$(id);
 const ok=pos.front&&pos.x>62&&pos.x<innerWidth-62&&pos.y>innerHeight*.2&&pos.y<innerHeight*.89;
 node.hidden=!ok;
 if(ok){node.style.left=pos.x+'px';node.style.top=pos.y+'px';}
 return ok;
}
function hud(t,climate){
 const s=state,b=s.ship,p=s.players[seat],helm=b.pilot===seat,land=p.land>=0;
 const place=islands[p.land]||islands[b.docked];
 const h=worldPos(s,seat),j=tracked(s);
 const destination=locations[marker]||locations[j?.site];
 const goal=currentGoal(s);
 const id=b.auto?b.target:destination?.island??j?.island??(goal<0?b.target:goal);
 const island=islands[id]||islands[0];
 let mark=destination?.island===id?destination:neighbors[id]?.find(o=>['tower','gate','guide'].includes(o.kind));
 if(!land||p.land!==id)mark=null;
 const race=land?null:raceHud(s,seat);
 const dest=race?.target||mark||dock(island);
 const dist=Math.round(distance(h,dest)),az=frame.ctrl.az||0,head=(-az*180/Math.PI%360+360)%360;
 const to=diff(bearing(h,dest),az);
 const arrows=['↑','↖','←','↙','↓','↘','→','↗'];
 const sign=arrows[(Math.round(to*4/Math.PI)+8)%8];
 const way=race?'光环':mark?mark.name:island.name;
 const hh=String(Math.floor(s.clock)).padStart(2,'0')+':'+String(Math.floor((s.clock%1)*60)).padStart(2,'0');
 setText('zone',place?.name||(b.auto?'驶向'+island.name:'风起空域'));
 setText('metric',hh+'　'+['晴朗','多云','阵雨','雷暴'][s.weather]+'　'+Math.round(h.y)+' m');
 setText('objective',race?.label||j?.label||goalText(s));
 setText('task',sign+'　'+way+' · '+dist+' m');
 setText('heading',['北','东北','东','东南','南','西南','西','西北'][Math.round(head/45)%8]+'　'+Math.round(head)+'°');
 if(mark&&dist<180&&dist>5){labelAt('target',mark,4.8);setNode($('target').firstElementChild,way+' '+dist+'m');}
 else if(!land&&(race||b.docked<0)&&dist>36&&dist<1450){labelAt('target',dest,race?40:18);setNode($('target').firstElementChild,way+' '+dist+'m');}
 else $('target').hidden=true;
 if(s.online[1-seat]){
  const partner=worldPos(s,1-seat);
  if(distance(h,partner)>3&&distance(h,partner)<110){labelAt('other',partner,2.55);setText('other','搭档');}
  else $('other').hidden=true;
 }else $('other').hidden=true;
 setText('radio',(s.online[1-seat]?'同行中':'邀请')+' · '+code);
 $('radio').onclick=s.online[1-seat]?message:invite;
 const doing=closest(s,seat);
 const command=race&&s.online[b.pilot]?race.assist||'试炼详情':prompt(s,seat);
 setText('use',(touch?'':'E　')+command);
 setText('helm',(touch?'':land?'R　':'H　')+(land?'回船':helm?'离舵':'掌舵'));
 $('vertical').hidden=!helm;$('jump').hidden=helm;
 setText('jump',p.air?'翼':'跳');
 setText('hint',!help?'':helm?'W S  前后　 A D  转向　 空格 / Q  升降　 Shift  加速　 M  航图':land?'WASD  移动　 Shift  奔跑　 空格  跳跃 / 滑翔　 E  互动　 M  航图':'WASD  走动　 拖动  转向　 B  工坊　 H  掌舵');
 const speed=helm?Math.round(Math.abs(b.v))+' m/s':'';
 const info=p.fish?(s.time<p.fish?'收起动作，等待咬钩…':'鱼漂下沉！马上收线'):p.land<0?b.auto?'自动航行　·　'+Math.round(Math.abs(b.v))+' m/s':b.docked>=0?'已靠港　·　'+islands[b.docked].name:speed:doing?doing.name:!s.guide&&p.land===0?'跟随金色标记寻找阿岚':'';
 setText('status',race?race.status+'　·　'+Math.round(Math.abs(b.v))+' m/s':info);
 if(t-lastAudio>.25){
  const score=climate.wind>2.6?'storm':place?.biome==='ruin'||place?.biome==='glow'?'ruins':climate.night>.58?'night':place?'village':'sailing';
  snd.setMusic(score);snd.ambient({wind:Math.min(1,climate.wind*.32+Math.abs(b.v)*.009),night:climate.night,rain:s.weather>=2?.82:0,engine:land?0:.15+Math.abs(b.v)*.01,water:land?.24:0});
  lastAudio=t;
 }
 if(p.speed>.5&&!p.air&&t-lastStep>(p.speed>7?.24:.38)){snd.play('step');lastStep=t;}
 if(climate.thunder)snd.play('thunder');
}
function setNode(node,v){if(node.textContent!==v)node.textContent=v;}
let lastDraw=0;
function loop(ms){
 requestAnimationFrame(loop);
 if(!frame||!state||disconnected||document.hidden||mode||ms-lastDraw<(quality==='eco'?30:12))return;
 lastDraw=ms;
 const climate=frame.render(state,seat,ms*.001);
 if(!photo)hud(ms*.001,climate);
 if(forcePhoto){forcePhoto=false;savePhoto();}
}
requestAnimationFrame(loop);

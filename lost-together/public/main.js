import {lobby} from './lobby.js';
import {view} from './scene.js';
import {tick,input,near,label,make,restore,saved,station,tasks,sites,names,missing,isFish} from './island.js';
const $=id=>document.getElementById(id);
const {draw,project}=view($('world'));
const held=new Map(),masks=[0,0];
let s=make(),last=0,elapsed=0,saveAt=0,prior='',ending=0;
const app=lobby({title:'荒岛余生',english:'LOST TOGETHER',subtitle:'第一章　·　珊瑚湾',style:'island',
  localLabel:'同屏双人',roles:['橙帽','蓝帽'],
  guide:'跟随橘色菱形完成营地任务，两人共享背包。靠近闪光的木堆、石堆和棕叶，按一次互动即可采集。<br>橙帽 WASD 移动、E 互动。蓝帽方向键移动、回车互动。联机两套键位均可。手机拖动圆盘，用「拾」互动。<br>青色菱形是钓点，抛竿后等提示再按一次收竿。造好木筏后，两人都在船边按互动。<br>同屏与联机分别自动存档。再次同屏或由原房主建房可续玩。通关后可重新开始。',
  scene(on){
    $('journey').hidden=!on;
    s=make();ending=elapsed=saveAt=0;prior='';held.clear();masks.fill(0);
    if(on)touch();
  },
  localStart(save){s=restore(save)??make();},
  localReset(){s=make();ending=saveAt=0;prior='';},
  render(next){
    if(!next.won)ending=0;
    s=next;
  }
});
if(location.pathname.split('/').filter(Boolean).length)$('home').insertAdjacentHTML('beforeend','<a id="back" href="../">← 回大厅</a>');
function update(){
  const next=[0,0];
  for(const [who,key] of held.values())next[app.local?who:app.seat]|=key;
  next.forEach((m,i)=>{
    if(m===masks[i])return;
    masks[i]=m;
    if(app.local)input(s,i,m);
    else app.action(m);
  });
}
function use(i){
  if(!app.active)return;
  app.tone(6,.18,.05);
  if(app.local)input(s,i,'use');else app.action('use');
}
const map={KeyA:[0,1],KeyD:[0,2],KeyW:[0,4],KeyS:[0,8],ArrowLeft:[1,1],ArrowRight:[1,2],ArrowUp:[1,4],ArrowDown:[1,8]};
addEventListener('keydown',e=>{
  if(!app.active||e.repeat||e.altKey||e.ctrlKey||e.metaKey)return;
  if(e.code==='KeyE'||e.code==='Space'||e.code==='Enter'){
    e.preventDefault();use(+(e.code==='Enter'));return;
  }
  if(map[e.code]){e.preventDefault();held.set(e.code,map[e.code]);update();}
});
addEventListener('keyup',e=>{if(held.delete(e.code))update();});
addEventListener('blur',()=>{held.clear();update();});
function touch(){
  const el=$('touch');
  el.innerHTML='';el.className=app.local?'dual':'';
  for(let i=0;i<(app.local?2:1);i++){
    const pad=document.createElement('div'),button=document.createElement('button');
    pad.className='stick'+(i?' second':'');button.className='use'+(i?' second':'');
    button.textContent='拾';pad.innerHTML='<i></i>';el.append(pad,button);
    button.onpointerdown=e=>{e.preventDefault();use(i);};
    const move=e=>{
      if(!pad.hasPointerCapture(e.pointerId)||!app.active)return;
      const r=pad.getBoundingClientRect(),x=(e.clientX-r.left)/r.width-.5,z=(e.clientY-r.top)/r.height-.5;
      const d=Math.hypot(x,z),m=66/Math.max(.36,d);
      pad.firstChild.style.transform='translate('+x*m+'%,'+z*m+'%)';
      const k=d<.09?0:(Math.abs(x)>d*.4?(x>0?2:1):0)|(Math.abs(z)>d*.4?(z>0?8:4):0);
      held.set(e.pointerId,[i,k]);update();
    };
    pad.onpointerdown=e=>{e.preventDefault();pad.setPointerCapture(e.pointerId);move(e);};
    pad.onpointermove=move;
    pad.onlostpointercapture=e=>{pad.firstChild.style.transform='';held.delete(e.pointerId);update();};
  }
}
function store(){
  if(!app.playing||(!app.local&&app.seat))return;
  const key=app.local?'island-local':'island-online';
  try{
    if(s.won)localStorage.removeItem(key);
    else localStorage.setItem(key,JSON.stringify(saved(s)));
  }catch{}
}
addEventListener('pagehide',store);
function pin(id,text,x,y,z,clamp=false){
  const p=project(x,y,z),el=$(id);
  el.textContent=text;
  el.style.left=Math.max(9,Math.min(91,50+p.x*50))+'%';
  el.style.top=Math.max(clamp?23:10,Math.min(89,50-p.y*50))+'%';
}
function hud(){
  const stamp=Math.floor(s.time%135/135*24+9)%24;
  $('day').textContent='第 '+(Math.floor(s.time/135)+1)+' 天 · '+String(stamp).padStart(2,'0')+' 时';
  $('quest').textContent=tasks[s.stage]+'　'+(missing(s).join(' ')||'前往橙标');
  $('bag').textContent='背包　'+names.map((n,i)=>n+' '+s.bag[i]).join('　');
  const site=sites[station[s.stage]];
  pin('target','◆ '+site[2],site[0],3.35,site[1],true);
  const [a,b]=s.people;
  const stacked=Math.abs(a.x-b.x)<1.5&&Math.abs(a.z-b.z)<1.1;
  $('target').hidden=s.people.some(p=>near(s,p)===station[s.stage]);
  s.people.forEach((p,i)=>{
    let hint=app.local?(i?'蓝帽':'橙帽'):i===app.seat?'我':'搭档';
    const n=near(s,p);
    if(p.ready)hint='等待搭档';
    else if(p.job!==-1)hint=isFish(p.job)?(s.time>=p.done?'快收竿！':'等待上钩…'):label(s,p.job)+'…';
    else if(p.until>s.time&&p.notice)hint=p.notice;
    else if(n>=0)hint=label(s,n);
    pin('tag'+i,hint,p.x,2.88+(stacked&&!i?1.18:0),p.z);
  });
  const e=s.bag.join(',')+'-'+s.stage;
  if(e!==prior){
    if(prior){app.tone(12,.31,.09);app.tone(19,.55,.07,.11);}
    prior=e;saveAt=0;
  }
  if(performance.now()>saveAt){store();saveAt=performance.now()+1500;}
  $('controls').textContent=app.local?'橙帽　WASD 移动 · E 互动　　　 蓝帽　方向键移动 · 回车互动':'WASD 或方向键移动　·　E 互动　　你是'+(app.seat?'蓝帽':'橙帽');
}
function frame(now){
  requestAnimationFrame(frame);
  const dt=Math.min(.12,(now-last)/1000);last=now;
  if(!app.active&&held.size){held.clear();update();}
  if(app.active&&app.local){
    elapsed+=dt;
    while(elapsed>=1/60){tick(s);elapsed-=1/60;}
  }
  draw(s,now/1000,dt,!app.playing);
  if(!app.playing)return;
  if(!s.won){$('journey').hidden=false;hud();return;}
  $('journey').hidden=true;
  if(!ending){ending=now;store();app.tone(16,1,.09);}
  if(now-ending>2600&&!app.won)app.finish('顺风起航','<p>从珊瑚湾出发，两人一起回家。</p><p>岛上生活了 '+(1+Math.floor(s.time/135))+' 天 · 用时 '+Math.floor(s.time)+' 秒</p>');
}
requestAnimationFrame(frame);

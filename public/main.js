import {lobby} from './lobby.js';
import {painter} from './ocean.js';
import {make,input,view,tick,status,stations,lockTime} from './dive.js';
const $=id=>document.getElementById(id);
const draw=painter($('world'));
let local,frame,previous,stamp=0,bank=0,time=0,live=false,painted=0;
const down=new Map(),buttons=[...document.querySelectorAll('[data-key]')];
const stick=$('stick');
let pointer;
const app=lobby({title:'深渊同行',style:'dive',english:'INTO THE DEEP',subtitle:'第一潜　·　蓝鲸遗音',
  roles:['驾驶员','工程师'],localLabel:'同屏双人',
  guide:'沿着鲸歌搜寻三处遗物，最后返回左侧回收舱。房主驾驶，搭档负责工程。<br><br>驾驶员用 WASD / 方向键或左侧摇杆移动。靠近金色标记后按住空格或「悬停」稳住艇身。<br><br>工程师按 J 发声呐（14 电），跟随金箭头，进入 39 米内可锁定坐标。进入金圈且低速时按住 K 抓取 2.4 秒。<br><br>粉色水母会引发短暂断电。声呐能暂时让水母平静，L 打开加速护盾（28 电）。电池自动恢复。手机可按右侧按钮操作。',
  scene:on=>{$('bridge').hidden=!on;reset();},localStart:reset,localReset:reset,render:show});
if(location.pathname!=='/'&&location.pathname!=='/index.html')
  $('home').insertAdjacentHTML('beforeend','<a id="gate" href="../">‹　游戏大厅</a>');

function reset(){
  live=false;release();local=make();frame=null;previous=null;bank=0;
  if(app.local)show(view(local));
}
function show(s){
  if(!s)return;
  if(previous&&s.t<previous.t){previous=null;release();}
  frame=s;
  if(previous){
    if(s.echo>previous.echo){
      app.tone(15,1.8,.054);app.tone(15,1.6,.027,.3);
    }
    if(s.surge>previous.surge)for(let j=0;j<5;j++)app.tone(-16+j*3,.56,.054,j*.035);
    if(s.hit>previous.hit){app.tone(-17,.82,.13);app.toast('水母放电　·　按 L 打开加速护盾');}
    if(s.found&&!previous.found){app.tone(10,.6);app.tone(15,.6,.13,.1);}
    if(s.stage>previous.stage&&!s.won){
      app.toast('已回收　'+stations[s.stage-1].sample+(s.stage===3?'　·　向左返航':''));
      [3,7,10,14].forEach((n,i)=>app.tone(n,1.34,.08,i*.15));
    }
  }
  previous=s;
  $('driver').hidden=!app.local&&app.seat===1;
  $('engineer').hidden=!app.local&&app.seat===0;
  $('role').textContent=app.local?'同屏　/　双人潜航':app.seat?'02　/　工程师':'01　/　驾驶员';
  if(s.won){
    app.finish('鲸歌归航','<p>三段声纹在甲板上重新拼合。<br>海面下，鲸群回应了你们的呼唤。</p><br><p>航程 '+Math.floor(s.t/60)+' 分 '+Math.floor(s.t%60)+' 秒　·　触电 '+s.shocks+' 次</p>');
    return;
  }
  const {goal,distance,steady,inZone,pulse,shock,boost}=status(s);
  const m=Math.round(distance/10);
  $('progress').textContent=s.stage<3?'回收档案　'+s.stage+' / 3':'回收完成　·　返航';
  $('station').textContent=goal.name+'　'+(pulse<4||s.found?m+' m':'— m');
  $('depth').textContent=Math.round(1630+s.y*.1)+' m';
  $('power').textContent='电量 '+Math.floor(s.energy)+'%';
  $('charge').style.width=s.energy+'%';$('charge').style.background=s.energy<25?'#ff7d8a':'';
  $('next').textContent=shock?'电流干扰　·　推进中断':
    !s.found&&pulse>=4?'工程师按 J 发声呐，定位'+goal.name:
    !inZone?'跟随金色箭头，'+(s.found?'驶入金圈':'靠近至 39 米内锁定'):
    !steady?'驾驶员按住空格或「悬停」减速':
    s.work>0&&s.keys[1]&2?'保持悬停　·　'+(s.stage===3?'对接':'回收')+' '+Math.floor(s.work/lockTime*100)+'%':
    '稳住艇身，工程师按住 K '+(s.stage===3?'对接':'抓取');
  $('work').style.width=s.work/lockTime*100+'%';
  for(const [i,el] of buttons.entries()){
    const e=i?1:0,key=+el.dataset.key;
    const cool=i===1?4-pulse:i===3?5-s.t+s.surge:0;
    el.classList.toggle('held',!!(s.keys[e]&key)||(i===3&&boost));
    el.classList.toggle('cool',cool>0);
    const label=cool>0?Math.ceil(cool)+' s':['空格','J','按住 K','L'][i];
    if(el.lastChild.textContent!==label)el.lastChild.textContent=label;
  }
}
const bindings={KeyW:4,ArrowUp:4,KeyS:8,ArrowDown:8,KeyA:1,ArrowLeft:1,KeyD:2,ArrowRight:2,Space:16,KeyJ:1,KeyK:2,KeyL:4};
function send(){
  const keys=[0,0];
  for(let [seat,key] of down.values())keys[seat]|=key;
  if(app.local){for(let i=0;i<2;i++)input(local,i,keys[i]);}
  else if(app.playing)app.action(keys[app.seat]);
}
function release(){
  pointer=null;stick.lastChild.style.transform='';
  if(down.size){down.clear();send();}
}
window.addEventListener('keydown',e=>{
  if(!app.active||!bindings[e.code])return;
  e.preventDefault();
  if(e.repeat)return;
  const seat=['KeyJ','KeyK','KeyL'].includes(e.code)?1:0;
  if(!app.local&&seat!==app.seat)return;
  down.set(e.code,[seat,bindings[e.code]]);send();
});
window.addEventListener('keyup',e=>{if(down.delete(e.code))send();});
window.addEventListener('blur',release);
function steer(e){
  if(pointer!==e.pointerId||!app.active)return;
  const r=stick.getBoundingClientRect();
  const dx=e.clientX-r.x-r.width/2,dy=e.clientY-r.y-r.height/2,len=Math.hypot(dx,dy);
  const scale=Math.min(1,r.width*.34/(len||1));
  stick.lastChild.style.transform='translate('+dx*scale+'px,'+dy*scale+'px)';
  const key=len<r.width*.09?0:(Math.abs(dx)>len*.4?(dx>0?2:1):0)|(Math.abs(dy)>len*.4?(dy>0?8:4):0);
  if(down.get(pointer)?.[1]!==key){down.set(pointer,[0,key]);send();}
}
stick.onpointerdown=e=>{
  if(!app.active||pointer!=null)return;
  stick.setPointerCapture(e.pointerId);pointer=e.pointerId;steer(e);
};
stick.onpointermove=steer;
for(const [i,b] of buttons.entries()){
  b.onpointerdown=e=>{
    if(!app.active)return;
    b.setPointerCapture(e.pointerId);down.set(e.pointerId,[i?1:0,+b.dataset.key]);send();
  };
}
for(const el of [stick,...buttons])el.onlostpointercapture=el.onpointerup=el.onpointercancel=e=>{
  if(e.pointerId===pointer){pointer=null;stick.lastChild.style.transform='';}
  if(down.delete(e.pointerId))send();
};
document.addEventListener('contextmenu',e=>{if(app.playing)e.preventDefault();});
function play(now){
  requestAnimationFrame(play);
  const dt=Math.min(.12,(now-stamp)/1000);stamp=now;
  if(live&&!app.active)release();
  live=app.active;
  if(live||!app.playing)time+=dt;
  if(live&&app.local){
    bank+=dt;
    while(bank>=1/60){tick(local);bank-=1/60;}
    show(view(local));
  }
  if(now-painted<20||document.hidden)return;
  painted=now;draw(app.playing?frame:null,frame&&app.playing?frame.t:time);
}
requestAnimationFrame(play);

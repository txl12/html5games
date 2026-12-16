import {lobby} from './lobby.js';
import {world} from './planet.js';
import {make,input,tick,count,target,sites,goals} from './garden.js';
const $=id=>document.getElementById(id),roles=['日光狐','月露兔'];
const storage='little-planet-v1';
const saved=()=>Number(localStorage.getItem(storage))||0;
const map=world($('world'));
let state=make(),spin=0,night=false,last=0,acc=0,keys=new Set(),held=[],pressed=[];
const ui=lobby({
  title:'双人星球',subtitle:'第一章　·　苏醒的群岛',english:'OUR LITTLE PLANET',style:'planet',
  localLabel:'同屏双人',roles,saved,
  guide:`<p>日光狐收集橙色日光，月露兔收集蓝色露水。两人各接住一颗就组成一对。收齐后一起停在中心金环内的同色光点上，直到家园建成。</p>
  <p>键盘同屏分别用 WASD 和方向键。触屏拖动对应摇杆，或直接点亮同色光点。联机时可用任意一组方向键。</p>
  <p>每建成一处便自动保存。下次同屏或创建房间从本机存档继续，加入房间以房主的进度为准。</p>`,
  scene(play){
    $('journey').hidden=!play;$('hint').hidden=play;
    keys.clear();pressed=[];held=[];status();
    if(!play){state=make();last=0;}
  },
  localStart(){state=make(saved());render(state);},
  localReset(){localStorage.removeItem(storage);state=make();last=0;render(state);},
  render
});
if(location.pathname!=='/'){
  $('home').insertAdjacentHTML('afterbegin','<a id="lobby" href="../">← 游戏大厅</a>');
}
$('home').insertAdjacentHTML('beforeend','<div id="slot"></div>');
$('toolbar').insertAdjacentHTML('afterbegin','<button id="night" title="切换昼夜" aria-label="切换昼夜">☾</button>');
$('night').onclick=()=>{night=!night;$('night').textContent=night?'☼':'☾';};
function status(){
  $('slot').textContent=saved()===5?'✦  五座岛屿已复苏 · 可再次启程':saved()?'✦  已保存 '+saved()+'/5 · 下次从'+sites[saved()]+'继续':'';
}
status();
const keysFor=[['KeyA','KeyD','KeyS','KeyW'],['ArrowLeft','ArrowRight','ArrowDown','ArrowUp']];
function send(i,v){
  if(!ui.active)return;
  if(ui.local)input(state,i,v);else if(i===ui.seat)ui.action(v);
}
for(let i=0;i<2;i++){
  const wrap=document.createElement('div');
  wrap.innerHTML='<b></b><div class="stick"><i></i></div><small></small>';
  $('pad').append(wrap);
  const stick=wrap.querySelector('.stick');
  function drag(e){
    const r=stick.getBoundingClientRect();
    const x=e.clientX-r.x-r.width/2,y=e.clientY-r.y-r.height/2;
    const d=Math.max(r.width*.35,Math.hypot(x,y));
    held[i]=[x/d,-y/d];keysChanged();
    stick.firstChild.style.transform='translate('+x/d*68+'%,'+y/d*68+'%)';
  }
  stick.onpointerdown=e=>{if(!ui.active)return;stick.setPointerCapture(e.pointerId);drag(e);};
  stick.onpointermove=e=>{if(stick.hasPointerCapture(e.pointerId))drag(e);};
  stick.onlostpointercapture=()=>{
    stick.firstChild.style.transform='';held[i]=null;keysChanged();
  };
}
function keysChanged(){
  for(let i=0;i<2;i++){
    if(!ui.local&&ui.seat!==i)continue;
    const delta=(a,b)=>Number(keys.has(b))-Number(keys.has(a));
    const groups=ui.local?[keysFor[i]]:keysFor;
    const d=held[i]||[0,2].map(k=>Math.sign(groups.reduce((n,g)=>n+delta(g[k],g[k+1]),0)));
    pressed[i]=d;
  }
}
for(const type of ['keydown','keyup'])window.addEventListener(type,e=>{
  if(!keysFor.flat().includes(e.code)||!ui.active)return;
  e.preventDefault();
  if(e.repeat)return;
  if(type==='keydown')keys.add(e.code);else keys.delete(e.code);
  keysChanged();
});
window.addEventListener('blur',()=>{keys.clear();held=[];keysChanged();});
const screen=$('world');
screen.onpointerdown=e=>{
  if(!ui.playing){screen.setPointerCapture(e.pointerId);return;}
  if(!ui.active)return;
  const [x,y]=map.pick(e.clientX,e.clientY);
  const d=i=>{const [a,b]=target(state,i);return Math.hypot(x-a,y-b);};
  const seat=ui.local?Number(d(1)<d(0)):ui.seat;
  if(d(seat)<.23)send(seat,['go',...target(state,seat)]);
  else send(seat,['go',x,y]);
};
screen.onpointermove=e=>{if(!ui.playing&&screen.hasPointerCapture(e.pointerId))spin+=e.movementX*.009;};
let hud='';
function render(s){
  state=s;
  const n=count(s),done=s.pair===n;
  const key=[ui.local,ui.seat,s.stage,s.lit,s.pair,!!s.build].join('/');
  if(key!==hud){
    $('site').textContent='0'+(s.stage+1)+' / 05　'+sites[s.stage];
    $('goal').textContent=goals[s.stage];
    $('tip').textContent=s.build?'✦　'+sites[s.stage]+' 已复苏　✦':done?'一起停在金环内的同色光点上':`收集同色光点　${s.pair} / ${n} 对`;
    for(let i=0;i<2;i++){
      const root=$('pad').children[i];
      const own=ui.local||i===ui.seat;
      root.classList.toggle('idle',!own);
      root.querySelector('b').textContent=(ui.local?'':own?'你 · ':'')+roles[i]+(s.lit[i]?' ✓':'');
      root.querySelector('small').textContent=!own?'搭档':ui.local&&i?'方向键':'W A S D';
    }
    hud=key;
  }
  $('bar').value=s.build?100:(s.pair*2+s.lit.filter(Boolean).length+s.charge/69)/(2*n+3)*100;
  const code=s.stage*100+s.pair*10+s.lit.filter(Boolean).length+(s.build?5:0);
  if(code!==last){
    if(s.build)[0,7,12,16].forEach((x,i)=>ui.tone(x+5,1,.084,i*.12));
    else if(code>last)ui.tone(12+s.pair*3,.61,.066);
    last=code;
    if((ui.local||ui.seat===0)&&(s.stage||s.build||saved())){
      const progress=s.stage+Number(!!s.build);
      if(progress!==saved())localStorage.setItem(storage,String(progress));
    }
  }
  if(s.won)ui.finish('星球已苏醒','<p>11 对日光与露水，5 座岛屿。<br>你们在星海深处共同建起了家园。</p>');
}
let previous=0,frameTime=0;
$('note').addEventListener('click',()=>ui.action(['move',0,0]));
function loop(now){
  const elapsed=Math.min(.15,(now-previous)/1000);previous=now;
  if(ui.active){
    if(now-frameTime>36){
      pressed.forEach((d,i)=>{if(d){send(i,['move',...d]);pressed[i]=null;}});
      frameTime=now;
    }
    if(ui.local){
      acc+=elapsed;
      while(acc>=1/60){tick(state);acc-=1/60;}
      render(state);
    }
  }else{keys.clear();held=[];pressed=[];if(ui.local&&ui.playing)state.moves.fill(null);}
  if(!document.hidden)map.draw(state,now/1000,!ui.playing,spin,night);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

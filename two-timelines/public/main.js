import {createScene} from './scene.js';
import {lobby} from './lobby.js';
import {make,input,view,ray,points} from './rules.js';
const $=id=>document.getElementById(id);
const draw=createScene($('world'));
let era=0,shown,state,open=false,pulse=0,last=0;
const titles=['电报机','黄铜星盘','棱镜灯'];
const coords=[[20.625,61],[61.875,41],[82.5,68]];
const years=['1926','2026'];
const names=['日','月','星','云'];
const marks=['··','·━','━·','━━'];
const story=[
  '午夜前，停摆百年的电报机吐出一张纸条。另一端，有人正在等你的回信。',
  '纸带背面写着一行小字。让两座星盘指向同一颗星，我就能看见你。',
  '两束光只差最后一段路。把它引向右侧的水晶，让两个年代短暂相遇。',
  '隔着整整一百年的夜空，你们看见了同一道光。'
];
const app=lobby({title:'双生纪元',style:'stars',english:'TWO TIMELINES',subtitle:'第一章  ·  落星天文台',
  roles:['1926 年的观测员','2026 年的观测员'],localLabel:'同屏轮流玩',
  guide:'你们身处同一座天文台，相隔一百年。点击发光的仪器，互换线索，依次修复电报机、星盘和棱镜灯。<br><br>联机时可点击右上角信封传话。同屏模式下，点击上方年份按钮交换视角，两人轮流操作。',
  localStart:reset,localReset:reset,render:show,scene:playing=>{
    $('journey').hidden=!playing;open=false;$('desk').hidden=true;shown=null;era=0;pulse=.68;
  }});
function reset(){state=make();open=false;shown=null;show(view(state,0),0);}
function action(kind,n,delta){
  if(!app.active)return;
  const m={stage:shown.stage,kind,n,delta};
  if(app.local){if(input(state,era,m))show(view(state,era),era);}
  else app.action(m);
  if(typeof n==='number')app.tone([3,7,10,14,15,19][n],.52,.06);
}
function displayDesk(value){
  open=value;$('desk').hidden=!open;
  if(open)desk();
}
$('spot').onclick=()=>{if(app.active&&shown.stage<3)displayDesk(true);};
$('swap').onclick=()=>{if(app.active){pulse=.72;show(view(state,1-era),1-era);app.tone(7,1.3);}};
$('desk').onclick=e=>{if(e.target===$('desk'))displayDesk(false);};
function show(next,seat){
  const prev=shown,change=prev?.stage!==next.stage;
  if(prev&&!change&&seat===era&&next.errors>prev.errors)app.toast('信号不符，请再次核对搭档的线索');
  if(change){
    displayDesk(false);
    if(prev){pulse=1;[3,7,10,15].forEach((n,i)=>app.tone(n,1,.09,i*.16));}
  }
  shown=next;era=seat;
  const k=shown.stage;
  document.body.dataset.era=era;
  $('year').innerHTML=years[era]+'<small> 落星天文台　·　'+Math.min(3,k+1)+' / 3</small>';
  $('swap').hidden=!app.local||k===3;
  $('swap').textContent='切换至 '+years[1-era]+'　⇄';
  $('story').textContent=story[k];$('spot').hidden=k===3;
  if(k===3){
    const end=shown;
    setTimeout(()=>{
      if(end===shown&&app.playing)app.finish('一百年后的回信','<p>“收到。今晚的星星，和你说的一样亮。”</p><br><p>落星天文台　·　三个仪器已点亮</p>');
    },1500);
    return;
  }
  $('spot').style.left=coords[k][0]+'%';$('spot').style.top=coords[k][1]+'%';
  $('spot').lastElementChild.textContent='查看'+titles[k];
  if(open)desk();
}
function desk(){
  const s=shown,k=s.stage,done=s.ready[era],other=s.ready[1-era];
  let content='',hint='',can=true;
  if(k===0){
    hint='把纸带上的四组信号告诉搭档。按搭档读出的信号，从左到右译出四个字。';
    content=`<div class="paper"><small>给 ${years[1-era]} 的纸带</small><div>${s.tele.map(n=>'<b>'+marks[n]+'</b>').join('')}</div></div>
      <div class="letters">${Array.from({length:4},(_,j)=>names[s.letters[j]]||'＿').join('　')}</div>
      <div class="keys">${names.map((v,i)=>`<button data-key="${i}">${v}<small>${marks[i]}</small></button>`).join('')}
      <button id="back">⌫<small>退格</small></button></div>`;
    can=s.letters.length===4;
  }else if(k===1){
    hint='互报刻度。按搭档给的数字，从左往右校准。转动一环时，右侧各环也会跟着转。';
    content=`<div class="target">${years[1-era]} 的目标刻度　<b>${s.dials.map(n=>n+1).join(' · ')}</b></div>
      <div class="dials">${s.hands.map((n,i)=>`<div><div class="face" style="--a:${n*45}deg"><i></i><b>${n+1}</b></div>
      <button data-dial="${i}" data-dir="-1" aria-label="逆转第${i+1}环">↶</button><button data-dial="${i}" data-dir="1" aria-label="顺转第${i+1}环">↷</button></div>`).join('')}</div>`;
  }else{
    const {path,lit}=ray(s.mirrors);
    can=lit;
    hint=lit?'光路已贯通。两位观测员分别点亮棱镜，让时光重叠。':'你负责'+(era?'蓝色圆形':'金色方形')+'镜片。点击转向，接力把左边的光引向右边的菱形水晶。';
    content=`<div class="beam ${lit?'lit':''}"><svg viewBox="0 0 600 400"><polyline points="${path.map(([x,y])=>[50+x*100,50+y*100].join(',')).join(' ')}"/></svg>
      <span class="source">✹</span><span class="sink">◆</span>
      ${points.map(([x,y],i)=>`<button style="left:${(x+.5)/6*100}%;top:${(y+.5)/4*100}%" data-glass="${i}" class="glass g${i%2}" aria-label="转动镜片${i+1}" ${i%2!==era||other?'disabled':''}><i style="transform:rotate(${s.mirrors[i]?45:-45}deg)"></i></button>`).join('')}</div>`;
  }
  const el=$('apparatus');
  el.innerHTML=`<button id="close" title="回到天文台">×</button>
    <h2>${titles[k]} <small> / 0${k+1}</small></h2><p>${hint}</p>
    <fieldset ${done?'disabled':''}>${content}</fieldset>
    <footer><small>${other?'✦ 搭档已就绪':app.local?'上方可切换年份':'◇ 搭档正在观测'}</small>
    <button class="primary" id="send" ${!can||done?'disabled':''}>${done?(app.local?'请切换年份':'等待搭档'):['发送回信','锁定星盘','点亮棱镜'][k]}</button></footer>`;
  $('close').onclick=()=>displayDesk(false);
  $('send').onclick=()=>action('send');
  if(k===0)$('back').onclick=()=>action('back');
  for(const el of document.querySelectorAll('[data-key]'))el.onclick=()=>action('key',+el.dataset.key);
  for(const el of document.querySelectorAll('[data-dial]'))el.onclick=()=>action('dial',+el.dataset.dial,+el.dataset.dir);
  for(const el of document.querySelectorAll('[data-glass]'))el.onclick=()=>action('mirror',+el.dataset.glass);
}
function loop(ms){
  requestAnimationFrame(loop);
  if(ms-last<30||document.hidden)return;
  draw(era,ms/1000,shown?.stage||0,pulse);pulse=Math.max(0,pulse-(ms-last)*.001);last=ms;
}
requestAnimationFrame(loop);

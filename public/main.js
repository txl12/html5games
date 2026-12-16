import {gallery} from './gallery.js';
import {lobby} from './lobby.js';
import {make,input,view,role,pieces,galleries,turns} from './rules.js';

const $=id=>document.getElementById(id);
const draw=gallery($('world'));
let game,s,seat=0,picked=-1,power=false,waiting=false,revealedAt=0,lastFrame=0;
const night=n=>n<turns?'第一夜':'第二夜';
const roles=['1P','2P'];
const app=lobby({
  title:'午夜博物馆',style:'museum',english:'AFTER HOURS',subtitle:'月下珍藏　·　双人对决',
  localLabel:'同屏轮流玩',roles:['1P · 怪盗','2P · 馆长'],
  guide:'两人各自暗选一座展厅，同时揭晓。怪盗和馆长选中同一厅，馆长得 2 分。否则怪盗拿到展品标出的分数。<br><br>每晚各有一次特殊行动。怪盗可以让本次得分翻倍，馆长可以同时巡视相邻的下一厅，最右边之后回到最左边。<br><br>每晚四回合，第二晚交换身份，两晚总分高者胜。同屏时请轮流查看屏幕。',
  render:present,localStart:reset,localReset:reset,scene:on=>{
    $('journey').hidden=!on;s=null;waiting=false;seat=0;choose(-1);
    $('curtain').hidden=true;
  }
});
if(location.pathname!=='/'){
  const back=document.createElement('a');back.href='../';back.textContent='‹　游戏大厅';$('home').append(back);
}
function choose(i){
  picked=i;power=false;
}
function reset(){
  game=make();seat=0;s=null;pass(0);
}
function pass(i){
  seat=i;choose(-1);waiting=false;
  $('curtain').hidden=false;$('pass').textContent=roles[i]+' · '+role(game.turn,i)+' 请接手';
  present(view(game,i),i);
}
$('ready').onclick=()=>{$('curtain').hidden=true;};
function act(m){
  if(!app.active||waiting)return;
  m.turn=s.turn;
  if(!app.local){waiting=true;app.action(m);return;}
  if(!input(game,seat,m))return;
  if(m.action==='play'){
    if(!game.reveal)return pass(1);
    present(view(game,seat),seat);
  }else{
    input(game,1-seat,m);
    if(game.won)present(view(game,seat),seat);
    else pass(0);
  }
}
function pick(i){
  if(!s||!app.active||!$('curtain').hidden||s.reveal||s.locked[seat]||waiting)return;
  picked=i;app.tone([3,7,12][i],.42,.09);paint();
}
for(let i=0;i<3;i++){
  const b=document.createElement('button');
  b.className='hall';b.id='hall'+i;
  b.style.left=[21.875,50,78.125][i]+'%';b.onclick=()=>pick(i);
  $('halls').append(b);
}
$('power').onclick=()=>{
  if(!app.active||waiting||s.reveal||s.locked[seat]||s.used[seat])return;
  power=!power;app.tone(power?15:5,.4);paint();
};
$('commit').onclick=()=>{
  if(s.reveal){
    if(performance.now()-revealedAt<780)return;
    act({action:'next'});
  }else if(picked>=0&&!s.locked[seat])act({action:'play',hall:picked,power});
};
addEventListener('keydown',e=>{
  if(e.repeat||!app.active||!s||!$('curtain').hidden)return;
  if(['1','2','3'].includes(e.key))pick(+e.key-1);
  if(e.code==='Space'&&!s.reveal){e.preventDefault();$('power').click();}
  if(e.key==='Enter'){e.preventDefault();$('commit').click();}
});
function present(next,i){
  const fresh=!s||s.turn!==next.turn||s.won&&!next.won;
  if(fresh){choose(-1);waiting=false;}
  const justRevealed=next.reveal&&(!s?.reveal||fresh);
  s=next;seat=i;
  if(s.locked[i]||s.seen[i]||!app.active)waiting=false;
  if(s.own){picked=s.own.hall;power=s.own.power;}
  if(justRevealed){
    revealedAt=performance.now();
    [0,3,7].forEach((n,j)=>app.tone(n,.3,.07,j*.1));
    const id=s.turn;
    setTimeout(()=>{
      if(s?.turn!==id||!s.reveal)return;
      const base=s.reveal.blocked?-5:4;
      [0,7,12].forEach((n,j)=>app.tone(n+base,.65,.09,.08*j));
      paint();
    },805);
  }
  if(s.won){
    const [a,b]=s.scores,title=a===b?'旗鼓相当':(a>b?'1P':'2P')+' 赢得对决';
    const caught=s.log.filter(r=>r.blocked).length;
    return app.finish(title,'<div class="result">1P　'+a+'　 /　 '+b+'　2P</div><p>两夜共八回合，馆长拦下了 '+caught+' 次行动。</p>');
  }
  paint();
}
function paint(){
  if(!s)return;
  const info=s.reveal,isCat=role(s.turn,seat)==='怪盗';
  const preview=info&&performance.now()-revealedAt<780;
  const spent=s.used[seat],locked=s.locked[seat];
  $('score').innerHTML=[0,1].map(i=>`<span class="${!app.local&&seat===i?'me':''}">${roles[i]} · ${role(s.turn,i)}　<b>${s.scores[i]}</b></span>`).join('');
  $('round').innerHTML=night(s.turn)+'　<em>'+(s.turn%4+1)+' / 4</em>';
  for(let i=0;i<3;i++){
    const el=$('hall'+i),match=info&&!preview;
    const lit=match?info.a.hall===i||info.b.hall===i:!info&&picked===i;
    const extended=match?info.b.power&&i===(info.b.hall+1)%3:!info&&power&&!isCat&&picked>=0&&i===(picked+1)%3;
    el.classList.toggle('lit',!!(lit||extended));
    el.disabled=!!info||locked;
    el.setAttribute('aria-pressed',String(!!(lit||extended)));
    el.innerHTML='<span>'+galleries[i]+'　<b>'+s.values[i]+' 分</b></span>';
    el.setAttribute('aria-label',galleries[i]+pieces[i]+s.values[i]+'分');
  }
  const brief=$('brief'),commit=$('commit'),skill=$('power');
  skill.hidden=!!info;skill.disabled=spent||locked;skill.setAttribute('aria-pressed',String(power));
  const special=isCat?'双倍得分':'加巡下一厅';
  skill.innerHTML=(power?'✦ ':'✧ ')+special+'<small>'+(power?'本轮使用':spent?'本夜已用':'每夜一次')+'</small>';
  commit.disabled=!!(info?(preview||s.seen[seat]):picked<0||locked);
  if(info){
    const a=galleries[info.a.hall],b=galleries[info.b.hall],win=roles[info.winner];
    const r=info.b.power?'、'+galleries[(info.b.hall+1)%3]:'';
    brief.innerHTML=preview?'<strong>午夜钟响 · 揭晓选择</strong>':
      '<strong>'+(info.blocked?'馆长拦下了怪盗':'怪盗带走了'+pieces[info.a.hall])+'　'+win+' +'+info.gain+'</strong><small>怪盗去了'+a+(info.a.power?'（双倍）':'')+'　馆长巡视了'+b+r+'</small>';
    commit.textContent=s.seen[seat]?'等待对方':s.turn===7?'查看结算':s.turn===3?'交换身份':'下一回合';
  }else{
    const me=roles[seat]+' · '+role(s.turn,seat);
    brief.innerHTML='<strong>'+me+'　'+(locked?'已锁定':picked<0?'选择一座展厅':pieces[picked])+'</strong><small>'+
      (locked?'等待另一位玩家选定展厅':isCat?'避开馆长，拿到展品分数':'选中怪盗所在的展厅，得 2 分')+'</small>';
    commit.textContent=locked?'已锁定':s.locked[1-seat]?'确认并揭晓':'锁定选择';
  }
}
function loop(t){
  requestAnimationFrame(loop);
  if(document.hidden||t-lastFrame<23)return;
  lastFrame=t;
  const mode=!app.playing,info=s?.reveal;
  const progress=(t-revealedAt)/1000;
  const selected=mode?-1:info?progress>.68?info.a.hall:-1:picked;
  const extra=!mode&&!info&&picked>=0&&power&&role(s.turn,seat)==='馆长'?(picked+1)%3:-1;
  draw(t/1000,{menu:mode,selected,extra,outcome:info,progress});
}
requestAnimationFrame(loop);

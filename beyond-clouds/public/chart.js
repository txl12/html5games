import {islands,neighbors,locations,dock,towers,resources} from './atlas.js';
import {plan} from './buildings.js';
import {currentGoal,distance,offerings,items} from './voyage.js';

const tau=2*Math.PI,{sin,cos,min,max,round}=Math;
const umber='#765036',blue='#173e4c',red='#a63e29',sand='#ffedb5';
const climate={meadow:'#96af68',forest:'#619276',sakura:'#d28877',glow:'#7ba8ab',
  ruin:'#ae9766',desert:'#deb262',storm:'#7a8291',frost:'#abcacc'};
const hints={
  chest:'打开失落的行李，寻找星砂和星晶。',letter:'在这里拾起一封漂流的信笺。',
  guide:'向海图师阿岚请教风塔的秘密。',fish:'抛竿后等鱼漂沉入云中，及时收线。',
  inn:'在旅店歇一歇，等待下一个清晨或黄昏。',shop:'带两条云鱼来找露露，领养一只云尾狐。',
  gate:'让四座风塔同时吟唱，唤醒天鲸。'
};
const icon={guide:'岚',fish:'鱼',inn:'宿',shop:'铺',letter:'信',tower:'塔',gate:'门',chest:'宝'};
const symbol=p=>p.kind==='gather'?['木','晶','','花'][p.item]:icon[p.kind];
function mission(s,id){
  const k=currentGoal(s);
  return k===id&&neighbors[id].find(n=>['guide','tower','gate'].includes(n.kind));
}
function explored(s,p){
  return ({guide:s.guide,shop:s.fox,gate:s.finished,tower:s.lit.includes(p.island),
    chest:s.chests.includes(p.island),letter:s.letters.includes(p.island)})[p.kind];
}
function parchment(g,w,h){
  const wash=g.createLinearGradient(0,h,w*.72,0);
  ['#b18a58','#ead09a','#f2dcac','#efd2a1','#c39761'].forEach((c,i)=>wash.addColorStop(i/4,c));
  g.fillStyle=wash;g.fillRect(0,0,w,h);
  let seed=39;const rng=()=>((seed=seed*16807%2147483647)/2147483647);
  for(let j=0;j<72;j++){
    const x=w*rng(),y=h*rng(),r=h*(.013+.167*rng());
    const stain=g.createRadialGradient(x,y,0,x,y,r);
    stain.addColorStop(0,j%2?'#9f51251c':'#fff7be57');stain.addColorStop(1,'#b67e3200');
    g.fillStyle=stain;g.fillRect(x-r,y-r,2*r,2*r);
  }
  for(let j=0;j<12500;j++){
    g.fillStyle=j%3?'#83462a15':'#fffbee48';
    g.fillRect(w*rng(),h*rng(),.6+rng()*1.6,.45+rng()*.66);
  }
  g.lineWidth=.6;g.strokeStyle='#83532945';g.fillStyle=umber;
  g.font='italic '+max(8,h*.014)+'px Georgia,serif';g.textAlign='center';g.textBaseline='middle';
  for(let k=1;k<=8;k++){
    const x=w*k/9;
    g.beginPath();g.moveTo(x,20);g.lineTo(x,h-11);g.stroke();
    g.fillText('ABCDEFGH'[k-1],x,12);
  }
  for(let j=1;j<7;j++){
    const y=h*j/7;
    g.beginPath();g.moveTo(20,y);g.lineTo(w-12,y);g.stroke();
    g.fillText(j,12,y);
  }
  for(let j=0;j<120;j++){
    const x=rng()*w,y=rng()*h;g.beginPath();
    for(let k=0;k<3;k++)g.arc(x+k*4,y,2,.2,Math.PI-.2);
    g.stroke();
  }
  g.strokeStyle='#824b313e';g.lineWidth=.49;
  for(const [u,v] of [[.199,.633],[.805,.687]]){
    for(let k=0;k<16;k++){
      const a=k*tau/16;
      g.beginPath();g.moveTo(w*u,h*v);g.lineTo(w*u+cos(a)*w*2,h*v+sin(a)*h*2);g.stroke();
    }
  }
  const d=max(7,h*.008);
  g.strokeStyle='#593624a6';g.strokeRect(d,d,w-2*d,h-2*d);
  g.lineWidth=1.4;g.strokeRect(3,3,w-6,h-6);
  for(const [x,y] of [[d,d],[w-d,d],[d,h-d],[w-d,h-d]]){
    g.beginPath();g.arc(x,y,d*.51,0,tau);g.fill();
  }
}
function compass(g,x,y,r){
  g.save();g.translate(x,y);g.scale(r,r);g.strokeStyle=umber;
  g.lineWidth=.014;
  for(const d of [.91,.78,.66,.46]){
    g.beginPath();g.arc(0,0,d,0,tau);g.stroke();
  }
  for(let i=0;i<64;i++){
    g.rotate(tau/64);
    g.beginPath();g.moveTo(0,.785);g.lineTo(0,i%4?.839:.9);g.stroke();
  }
  for(let k=0;k<8;k++){
    const radius=k%2?.581:1;
    for(const s of [-1,1]){
      g.beginPath();g.moveTo(0,0);g.lineTo(s*.122,-.176);g.lineTo(0,-radius);g.closePath();
      g.fillStyle=s===1?sand:k?blue:red;g.fill();g.stroke();
    }
    g.rotate(Math.PI/4);
  }
  g.fillStyle=red;g.beginPath();g.arc(0,0,.084,0,tau);g.fill();
  g.font='bold .32px Georgia,serif';g.fillStyle=umber;g.fillText('N',0,-1.18);
  g.restore();
}
function leviathan(g,x,y,w){
  g.save();g.translate(x,y);g.scale(w/165,w/165);g.rotate(-.279);
  const path=(d,fill)=>{
    const p=new Path2D(d);if(fill){g.fillStyle=fill;g.fill(p);}g.stroke(p);
  };
  g.lineWidth=1.61;g.strokeStyle='#395856';
  path('M-77 0 Q-82-29-36-29 C18-28 35 17 64-9 Q63-31 83-34 L77-12 Q95-12 100 4 Q77 7 66-3 C42 13-32 46-71 11Z','#719288');
  path('M-74 3 Q-57 16 0 8 Q46-2 63-6 C30 10-56 47-74 3Z','#f4d89c');
  path('M-27 0 Q-14 20 32 27 Q6-2-27 0Z','#4d7772');
  path('M-65-4a3 3 0 1 0 6 0a3 3 0 1 0-6 0','#25393e');
  for(let k=0;k<13;k++){
    const x=k*5-59,y=6*sin(k*4)-16+k*.66;
    g.fillStyle=sand;g.beginPath();g.arc(x,y,1.2,0,tau);g.fill();
  }
  g.restore();
}
function island(g,o,x,y,r,detail){
  g.save();g.translate(x,y);
  const points=(rad,n=100)=>{
    g.beginPath();
    for(let k=0;k<=n;k++){
      const a=k*tau/n;
      const f=r*rad*(1+(detail?.012:.123)*(sin(4*a+o.id)+.67*cos(7*a)+.41*sin(a*13+o.id)));
      g.lineTo(f*cos(a),f*sin(a)*(detail?1:.803));
    }
    g.closePath();
  };
  g.lineWidth=.87;g.strokeStyle='#88553080';
  for(const d of [1.087,1.163,1.232]){
    points(d);g.stroke();
  }
  g.lineWidth=1.4;g.strokeStyle=umber;g.fillStyle='#f9e5ac';points(1);g.fill();g.stroke();
  g.fillStyle=climate[o.biome];points(.919);g.fill();
  g.strokeStyle='#553d2c62';g.lineWidth=.76;
  for(let j=1;j<7;j++){points(.917-j*.108);g.stroke();}
  if(detail){
    g.save();points(.977);g.clip();
    const layout=plan(o),scale=r/o.r;
    if(layout.wet){
      g.beginPath();
      for(const s of [-1,1])for(let k=0;k<90;k++){
        const v=.053+(s===1?k:89-k)/90;
        g.lineTo(scale*(layout.stream(v)+s*layout.bank(v)),v*r);
      }
      g.closePath();g.fillStyle='#78a2a3';g.fill();g.stroke();
    }
    g.lineCap='round';
    for(const tint of ['#8a5b3b','#ffe5a7']){
      g.strokeStyle=tint;
      g.lineWidth=max(scale*3,3)+(tint==='#8a5b3b'?1.73:0);
      g.beginPath();g.moveTo(0,r);g.lineTo(0,-r*.762);
      for(const e of layout.streets){g.moveTo(0,e.z0*scale);g.lineTo(e.x*scale,e.z*scale);}
      g.stroke();
    }
    for(const lot of layout.lots){
      const w=scale*lot.r;
      g.save();g.translate(lot.x*scale,lot.z*scale);g.rotate(lot.dir);
      g.lineWidth=.831;g.strokeStyle=umber;g.fillStyle=lot.kind==='ruin'?'#887456':'#be6c3a';
      g.fillRect(-w,-w,w*2,w*2);g.strokeRect(-w,-w,w*2,w*2);
      g.beginPath();g.moveTo(-w,0);g.lineTo(w,0);g.stroke();g.restore();
    }
    g.restore();
    g.fillStyle=umber;g.fillRect(-r*.041,r*.965,r*.082,r*.171);
    g.fillStyle=blue;g.fillText('码头',r*.193,r*1.084);
  }else{
    g.lineWidth=1;g.strokeStyle='#6a5338';
    for(const k of [1,-1,0]){
      g.save();g.scale(r,r);
      g.lineWidth=.037;
      g.beginPath();g.moveTo(k*.367-.348,.251);
      g.lineTo(k*.367,k!==0?-.264:-.629);g.lineTo(k*.367+.354,.251);
      g.fillStyle=k===0?'#f5df9f':climate[o.biome];
      g.fill();g.stroke();
      g.beginPath();g.moveTo(k*.367,k!==0?-.264:-.629);g.lineTo(k*.367+.354,.251);
      g.lineTo(k*.367-.034,.236);g.lineTo(k*.367+.038,.09);g.closePath();g.fillStyle='#6e5a40b0';g.fill();
      if(k===0){
        g.beginPath();g.moveTo(-.139,-.283);g.lineTo(0,-.657);g.lineTo(.147,-.278);
        g.lineTo(.046,-.337);g.lineTo(.021,-.241);g.lineTo(-.069,-.371);g.closePath();
        g.fillStyle='#fff4ce';g.fill();
      }
      g.restore();
    }
  }
  g.restore();
}

export function createChart(container,options){
  container.setAttribute('role','dialog');
  container.setAttribute('aria-label','群岛航图');
  container.innerHTML=`
    <section class="nautical">
      <header><b>群岛航图</b><small>ATLAS OF THE SKY</small>
        <nav><button data-tab="ocean">群岛全览</button><button data-tab="land">岛内导览</button></nav>
        <button class="exit" aria-label="关闭航图">×</button></header>
      <div class="folio">
        <div class="sea"><canvas></canvas><div class="track"></div><div class="marks"></div>
          <div class="ship"><svg width="100%" height="100%" viewBox="-16 -16 32 32" fill="#edac43" stroke="#142f3c" stroke-linejoin="round" stroke-width="2">
            <path d="M0-15L11 11L0 6L-11 11Z"/><path d="M0-15V6L-11 11Z" fill="#fff5cb"/>
          </svg></div>
          <div class="pin" data-slot="0"></div><div class="pin" data-slot="1"></div>
        </div>
        <aside>
          <div class="memo"><small class="log"></small><h2></h2><b class="lat"></b>
            <p class="story"></p><div class="mission"></div><div class="counts"></div>
          </div>
          <button class="zoom"></button><button class="go"></button>
        </aside>
      </div>
    </section>`;
  const $=k=>container.querySelector(k);
  const sea=$('.sea'),canvas=$('canvas'),marks=$('.marks'),ship=$('.ship'),pins=[...container.querySelectorAll('.pin')];
  let state,seat,id,site,land,w,h,ox,oy,radius,revision='';
  const current=()=>islands[id];
  function point(p){
    if(land)return [ox+radius*(p.x-current().x)/current().r,oy+radius*(p.z-current().z)/current().r];
    return [w*(.5+p.x/4650),h*(.475+p.z/4800)];
  }
  function place(node,p){
    const [x,y]=point(p);
    node.style.left=x+'px';node.style.top=y+'px';
  }
  function shown(){
    revision='';repaint();
  }
  function tab(detail){
    land=detail;
    if(land)site=(mission(state,id)||neighbors[id][0]).id;
    shown();
  }
  $('.exit').onclick=()=>options.onClose();
  $('[data-tab=ocean]').onclick=()=>tab(false);
  $('[data-tab=land]').onclick=()=>tab(true);
  $('.zoom').onclick=()=>tab(!land);
  $('.go').onclick=()=>land?options.onPin(site):options.onRoute(id);

  function repaint(){
    if(container.hidden||!state)return;
    w=sea.clientWidth;h=sea.clientHeight;
    if(!w||!h)return;
    ox=w/2;oy=h*.469;radius=min(w*.418,h*.402);
    const scale=min(2.2,max(1.5,devicePixelRatio));
    canvas.width=w*scale;canvas.height=h*scale;
    const g=canvas.getContext('2d');g.setTransform(scale,0,0,scale,0,0);
    parchment(g,w,h);
    compass(g,w*.106,h*.11,min(w*.053,h*.074));
    marks.replaceChildren();
    const o=current(),goal=currentGoal(state);
    container.classList.toggle('detail',land);
    $('[data-tab=ocean]').classList.toggle('active',!land);
    $('[data-tab=land]').classList.toggle('active',land);
    if(land){
      g.font='bold '+max(10,h*.024)+'px serif';
      island(g,o,ox,oy,radius,true);
      g.fillStyle=umber;g.fillText('岛内地标',w*.127,h*.729);
      g.fillText('点击图标',w*.127,h*.788);
      g.fillText('查看详情',w*.127,h*.84);
    }else{
      leviathan(g,w*.527,h*.864,w*.119);
      g.lineWidth=max(.93,h*.002);g.strokeStyle='#4f554782';g.setLineDash([3,4]);
      for(const route of [[0,1,7,12,2,3,13,6,0],[7,14,4,8,11],[4,0,9,5,13],[8,9,10,5],[1,2,6]]){
        g.beginPath();
        route.forEach(k=>g.lineTo(...point(islands[k])));g.stroke();
      }
      g.setLineDash([]);

      for(const land of islands){
        const [x,y]=point(land);
        island(g,land,x,y,max(10,min(w*.039,h*.052)*(.61+land.r/330)),false);
      }
    }
    const destinations=land?neighbors[id]:islands;
    for(const p of destinations){
      const btn=document.createElement('button');
      btn.type='button';btn.className='station';
      place(btn,p);
      btn.title=p.name;btn.setAttribute('aria-label',p.name);
      const objective=land?mission(state,id)?.id===p.id:p.id===goal;
      const selected=p.id===(land?site:id);
      if(selected)btn.classList.add('chosen');
      if(objective)btn.classList.add('quest');
      if(land?explored(state,p):state.visits.includes(p.id))btn.classList.add('done');
      if(land){
        btn.textContent=symbol(p);
        if(p.kind==='gather')btn.classList.add('resource'+p.item);
      }else{
        btn.innerHTML='<span>'+p.name+'</span>';
      }
      btn.onclick=()=>{
        if(land)site=p.id;
        else if(id===p.id)return tab(true);
        else id=p.id;
        shown();
      };
      marks.append(btn);
    }
    refresh();
  }
  function content(cls,value){
    const el=$(cls);if(el.textContent!==value)el.textContent=value;
  }
  function refresh(){
    const s=state,p=s.players[seat],b=s.ship,o=current(),spot=locations[site];
    const pilot=b.pilot>=0&&s.online[b.pilot]&&b.pilot!==seat;
    const here=p.land===id;
    const q=mission(s,id);
    const range=round(land&&here?distance(p,spot):distance(b,dock(o)));
    content('.log',land?'ISLAND　/　'+o.name:'LOG　/　'+String(id+1).padStart(2,'0')+'　·　'+(s.visits.includes(id)?'已探索':'未探索'));
    content('h2',land?spot.name:o.name);
    content('.lat',land&&here?'距你 '+range+' m':'距码头 '+range+' m　·　海拔 '+o.y+' m');
    let target=land?(spot.kind==='gather'?'可收集 '+resources[spot.item]:hints[spot.kind]||'按顺序敲响风铃，修复风塔。'):o.story;
    const pending=towers.includes(id)&&!s.lit.includes(id);
    let goal=pending?(q?'主线风塔':'未亮风塔')+' · '+items(offerings[id]):
      s.lit.includes(id)?'✦　风塔已点亮':q?'主线 · '+q.name:b.docked===id?'飞空艇正在此处停泊':s.visits.includes(id)?'航迹已记录':'尚未停靠';
    if(land){
      goal=explored(s,spot)?'此地已经探索':q?.id===site?'✦　主线目标':spot.kind==='gather'?
        s.harvest[site]>s.time?'再生中 · '+Math.ceil(s.harvest[site]-s.time)+' 秒':'可采集':here?'可标记此处':'登岛后跟随标记';
      if(spot.kind==='tower'&&pending)target+=' 需要 '+items(offerings[id])+'。';
    }
    content('.story',target);content('.mission',goal);
    content('.counts',land?'木 · 木材　晶 · 星晶　花 · 花种':'已探索 '+s.visits.length+'/15　点亮风塔 '+s.lit.length+'/4');
    content('.zoom',land?'← 返回群岛':'查看岛内地图');
    $('.go').disabled=!land&&pilot&&b.docked!==id;
    content('.go',land?'设为指路标记　→':b.docked===id?here?'回到甲板':'在此下船':
      pilot?'搭档掌舵中':p.land>=0?'回船并启航　→':'确认航线　→');
    const track=$('.track');
    track.hidden=land;
    if(!land){
      const [x,y]=point(b),[u,v]=point(o);
      track.style.left=x+'px';track.style.top=y+'px';
      track.style.width=Math.hypot(v-y,u-x)+'px';
      track.style.transform='rotate('+Math.atan2(v-y,u-x)+'rad)';
    }
    ship.hidden=land&&b.docked!==id;
    if(!ship.hidden){
      if(land){ship.style.left=ox+'px';ship.style.top=(oy+radius*1.12)+'px';}
      else place(ship,b);
      ship.style.transform='translate(-50%,-50%) rotate('+(-b.h)+'rad)';
    }
    pins.forEach((node,i)=>{
      const pl=s.players[i];
      node.hidden=!(s.online[i]&&pl.land>=0&&(!land||pl.land===id));
      if(!node.hidden){place(node,pl);node.textContent=seat===i?'我':'友';}
    });
  }
  function update(s,i=seat){
    state=s;seat=i;
    if(container.hidden)return;
    const next=[s.visits.length,s.lit.length,s.guide,s.finished,s.chests.length,s.letters.length,s.fox].join('/');
    if(next!==revision){revision=next;repaint();}
    else refresh();
  }
  function open(s,i){
    state=s;seat=i;land=false;
    const p=s.players[i];
    id=p.land>=0?p.land:s.ship.auto?s.ship.target:currentGoal(s);
    if(id<0)id=s.ship.docked>=0?s.ship.docked:0;
    site=neighbors[id][0].id;
    container.hidden=false;
    shown();
  }
  new ResizeObserver(repaint).observe(sea);
  return {open,update,close(){container.hidden=true;}};
}

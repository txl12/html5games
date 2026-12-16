import * as T from './three.js';
import {makePiece} from './fittings.js';
import {catalog,slots,collection} from './decor.js';

// One small shared preview context, allocated only on the first visit.
function showcase(canvas){
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true});
  renderer.setPixelRatio(Math.min(1.6,devicePixelRatio));
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(34,1,.015,10);
  const key=new T.DirectionalLight(0xffefcd,2.64),rim=new T.DirectionalLight(0x9edaff,1.4);
  key.position.set(3,6,5);rim.position.set(-3,2,-1);
  scene.add(new T.HemisphereLight(0xfffaf0,0xbad2f4,2.13),key,rim);
  let piece,angle=0,last=0,job=0,turn=0,width=0,height=0;
  canvas.onpointerdown=e=>canvas.setPointerCapture(e.pointerId);
  canvas.onpointermove=e=>{if(canvas.hasPointerCapture(e.pointerId))angle+=e.movementX*.023;};
  function draw(now){
    job=requestAnimationFrame(draw);
    if(now-last<40||document.hidden)return;
    last=now;
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(w!==width||h!==height){
      width=w;height=h;renderer.setSize(w,h,false);
      camera.aspect=w/Math.max(1,h);camera.updateProjectionMatrix();
    }
    piece.update(now/1000,.9,0);
    piece.root.rotation.y=angle+.38*Math.sin(now/1761+turn);
    renderer.render(scene,camera);
  }
  return {
    show(id){
      if(piece)scene.remove(piece.root);
      piece=makePiece(id);piece.update(0,.88,0);scene.add(piece.root);
      const bounds=new T.Box3().setFromObject(piece.root);
      const y=(bounds.min.y+bounds.max.y)*.5;
      angle=-.22;turn+=.71;
      camera.position.set(0,y+.44,2.47);camera.lookAt(0,y,0);
      if(!job)job=requestAnimationFrame(draw);
    },
    stop(){cancelAnimationFrame(job);job=0;}
  };
}

export function createDecor(container,{onAction,onClose}){
  container.setAttribute('role','dialog');
  container.setAttribute('aria-label','云雀号陈设工坊');
  container.innerHTML=`<section class="cabinet">
    <header><h2>陈设工坊</h2><small>THE SKY LARK</small><strong></strong>
    <button class="close-decor" aria-label="关闭工坊">×</button></header>
    <div class="dc-body">
      <div class="dc-view">
        <div class="dc-ring"></div>
        <canvas aria-label="摆件三维预览"></canvas>
        <div class="dc-title"><h3></h3><span>拖动旋转　·　成对安放</span></div>
      </div>
      <div class="dc-shop">
        <nav></nav><div class="dc-pos"></div><div class="dc-list"></div>
        <p class="dc-info"></p><p class="dc-note" role="status"></p>
        <footer><button class="dc-clear">收起摆件</button><button class="dc-buy"></button></footer>
      </div>
    </div>
  </section>`;
  const $=s=>container.querySelector(s);
  let state,seat,selected,slot,d,stamp='',viewer;
  $('.close-decor').onclick=onClose;
  const tabs=slots.map(o=>{
    const b=document.createElement('button');b.textContent=o.name;
    b.onclick=()=>select(o);$('nav').append(b);return b;
  });
  function choose(item){
    selected=item;
    viewer.show(item.id);
    $('h3').textContent=item.name;
    $('.dc-info').textContent=item.story;
    refresh();
  }
  function select(o){
    slot=o;
    tabs.forEach((b,i)=>b.setAttribute('aria-pressed',slots[i]===o));
    const list=$('.dc-list');list.replaceChildren();
    const choices=catalog.filter(item=>item.slot===o.id);
    for(const item of choices){
      const line=document.createElement('button');
      line.dataset.id=item.id;
      const name=document.createElement('b'),price=document.createElement('em');
      name.textContent=item.name;line.append(name,price);line.onclick=()=>choose(item);list.append(line);
    }
    choose(choices.find(item=>item.id===d.fitted[o.id])||choices[0]);
  }
  function refresh(){
    const owned=d.owned.includes(selected.id),previous=d.fitted[slot.id],worn=previous===selected.id;
    const balance=state.bag[4],atSea=state.players[seat].land===-1;
    $('strong').textContent='星砂 '+balance+'　·　收藏 '+d.owned.length+' / '+catalog.length;
    $('.dc-pos').textContent=slot.place+'　·　'+(previous?['橙衣旅人','青衣旅人'][d.by[slot.id]]+' 安放':'尚未装饰');
    for(const b of $('.dc-list').children){
      const item=catalog.find(o=>o.id===b.dataset.id);
      b.setAttribute('aria-pressed',item===selected);
      b.lastChild.textContent=previous===item.id?'已安放':d.owned.includes(item.id)?'已收藏':'✦ '+item.cost;
    }
    const buy=$('.dc-buy');
    const shortage=!owned&&balance<selected.cost;
    buy.disabled=!atSea||worn||shortage;
    buy.textContent=!atSea?'请先回到甲板':worn?'已安放':shortage?'还缺 '+(selected.cost-balance)+' 星砂':
      owned?'免费安放':'制作并安放 · '+selected.cost+' 星砂';
    $('.dc-clear').disabled=!atSea||!previous;
    $('.dc-note').textContent=shortage?'开启岛上宝箱可获得星砂。':'两人共享星砂和收藏，换回已制作的摆件免费。';
  }
  function apply(item){
    onAction({a:'decorate',slot:slot.id,item,expect:d.fitted[slot.id]});
  }
  $('.dc-clear').onclick=()=>apply(null);
  $('.dc-buy').onclick=()=>apply(selected.id);
  function update(s,i=seat){
    if(container.hidden)return;
    state=s;seat=i;
    const key=JSON.stringify([s.decor,s.bag[4],s.players[i].land,i]);
    if(stamp===key)return;
    stamp=key;d=collection(s);
    if(selected)refresh();
  }
  return {
    open(s,i){
      container.hidden=false;stamp='';update(s,i);
      viewer??=showcase($('canvas'));select(slot||slots[0]);
    },
    update,
    close(){container.hidden=true;viewer?.stop();}
  };
}

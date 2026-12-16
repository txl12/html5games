import {contracts,objective,amount} from './contracts.js';
import {islands} from './atlas.js';

const folio=n=>String(n+1).padStart(2,'0');
const ready=(c,r)=>r?.step===c.steps.length&&!r.done;
const stamp=(c,r)=>r?.done?'已复信':ready(c,r)?'待结算':r?'进行中':'可接取';

export function createBook(container,options){
  container.id='book';
  container.hidden=true;
  container.setAttribute('role','dialog');
  container.setAttribute('aria-label','云海委托簿');
  container.innerHTML=`
    <div class="journal">
      <header><h2><span>✦</span> 委托簿</h2><small>SKY POST　/　船队共用</small>
      <strong></strong><button data-op="close" aria-label="关闭委托簿">×</button></header>
      <div class="pages">
        <div class="directory">
          <div class="tabs"><button data-tab="0">全部</button><button data-tab="1">在办</button><button data-tab="2">回信</button></div>
          <nav aria-label="委托目录"></nav>
        </div>
        <article></article>
      </div>
    </div>`;
  const list=container.querySelector('nav'),article=container.querySelector('article');
  let selected=0,tab=0,state,seat,last='';
  function show(s,i){
    if(container.hidden)return;
    state=s;seat=i;
    const records=s.jobs?.records??{},pin=s.jobs?.pin??-1;
    const tag=JSON.stringify([tab,selected,pin,i,s.bag,contracts.map((c,j)=>{
      const r=records[j];return r&&[r.owner,r.step,r.done,Math.floor(r.meters||0)];
    })]);
    if(tag===last)return;
    last=tag;
    const all=contracts.map((_,id)=>id);
    const ids=all.filter(n=>tab===0||tab===1&&records[n]&&!records[n].done||tab===2&&records[n]?.done);
    if(!ids.includes(selected))selected=ids[0]??-1;
    const focus = container.contains(document.activeElement)?document.activeElement.dataset:null;
    const pos=list.scrollTop,scroll=article.querySelector('.letter')?.scrollTop||0;
    container.querySelector('header strong').textContent=all.filter(n=>records[n]?.done).length+' / '+all.length+' 封回信';
    container.querySelectorAll('[data-tab]').forEach(b=>b.classList.toggle('current',+b.dataset.tab===tab));
    list.innerHTML=ids.map(n=>{
      const c=contracts[n],r=records[n];
      return `<button data-id="${n}" class="${n===selected?'current':''}">
        <i>${pin===n?'✦':folio(n)}</i><b>${c.title}</b>
        <small>${c.genre}　·　${stamp(c,r)}</small></button>`;
    }).join('');
    if(selected<0){
      article.innerHTML='<div class="blank">✉<p>'+(tab===1?'暂无在办委托':'还没有收到回信')+'</p><button data-tab="0">查看全部委托</button></div>';
      return;
    }
    const c=contracts[selected],r=records[selected],cur=objective(c,r),settle=ready(c,r);
    const steps=c.steps.map((o,j)=>{
      const past=r&&j<r.step,now=(r?.step??0)===j;
      const place=o.rule==='fly'?'自由航行':islands[o.island].name;
      return `<li class="${past?'past':now?'now':''}"><i>${past?'✓':j+1}</i>
       <b>${place}</b><span>${now?cur.label:o.label}</span></li>`;
    }).join('');
    const cost=c.cost?'交付 '+amount(c.cost)+'（持有 '+s.bag[c.cost[0]]+'）':'无需交付物资';
    const owner=r?(i===r.owner?'我':'搭档')+'接取':'可并行接取';
    const button=(op,text,active=false)=>`<button data-op="${op}" class="${active?'major':''}">${text}</button>`;
    article.innerHTML=`
      <div class="letter">
        <div class="letterhead">NO. ${folio(selected)}　/　${c.genre}　·　${owner}</div>
        <h3>${c.title}</h3>
        <p>${r?.done?c.reply:c.text}</p>
        <div class="autograph">—— ${c.author}</div>
        ${r?.done?'<div class="seal">已复信</div>':'<ol>'+steps+'</ol>'}
      </div>
      <footer>
        <div class="payment"><span>${r?.done?'已结清':cost}</span><b>酬谢　${amount(c.reward)}</b></div>
        <div class="operations">${r?.done?button('next','下一封回信 →',true):
          !r?button('take','接取并追踪',true):
          settle?button('claim',c.cost?'交付并结算':'结算委托',true):
          button('track',pin===selected?'停止追踪':'队伍追踪',cur.site<0)+
          (cur.site>=0?button('pin','标记地点 →',true):'')}
        </div>
      </footer>`;
    list.scrollTop=pos;article.querySelector('.letter').scrollTop=scroll;
    if(focus?.op)article.querySelector('[data-op="'+focus.op+'"]')?.focus({preventScroll:true});
    if(focus?.id)list.querySelector('[data-id="'+focus.id+'"]')?.focus({preventScroll:true});
  }
  container.addEventListener('click',e=>{
    const b=e.target.closest('button');
    if(!b)return;
    const {id,op,tab:choice}=b.dataset;
    if(op==='close')return options.onClose();
    if(choice!==undefined)tab=+choice;
    else if(id!==undefined)selected=+id;
    else if(op==='pin'){
      const obj=objective(contracts[selected],state.jobs?.records[selected]);
      if(obj.site>=0)options.onPin(obj.site);
      return;
    }else if(op==='next'){
      tab=2;
      for(let j=1;j<=contracts.length;j++){
        const n=(selected+j)%contracts.length;
        if(state.jobs.records[n]?.done){selected=n;break;}
      }
    }else if(op)return options.onAction({a:'job',op,id:selected});
    last='';show(state,seat);
    article.scrollTop=0;article.querySelector('.letter')?.scrollTo(0,0);
    list.querySelector('.current')?.scrollIntoView({block:'nearest'});
  });
  return {
    open(s,i){
      container.hidden=false;tab=0;last='';
      selected=s.jobs?.pin>=0?s.jobs.pin:contracts.findIndex((_,j)=>!s.jobs?.records[j]?.done);
      show(s,i);list.querySelector('.current')?.scrollIntoView({block:'nearest'});
    },
    update:show,
    close(){container.hidden=true;}
  };
}

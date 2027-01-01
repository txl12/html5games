import {roster} from './roster.js';
import './filters.js';

const heroes = {
  zhaoyun: {name: '赵云', origin: '常山', weapon: '银甲 · 长枪', note: '安卓 2.6.9 转载记为国士，当前品阶待核'},
  yueying: {name: '黄月英', origin: '襄阳', weapon: '金翎 · 机关弩', note: '站姿与出招均为静态画稿'},
  machao: {name: '金马超', origin: '扶风', weapon: '狮盔 · 金槊', note: '神将候选，当前品阶待核'},
};
Object.assign(heroes,roster);
const picker=document.querySelector('.roster');
for (const [key,meta] of Object.entries(roster)) {
  const button = document.createElement('button');
  button.dataset.pick = key;
  button.setAttribute('aria-pressed','false');
  const portrait=document.createElement('span');
  portrait.className='sprite illustration '+key+' portrait';
  portrait.setAttribute('aria-hidden','true');
  button.append(portrait,meta.name);
  picker.append(button);
}
const root = document.querySelector('article');
const large = document.querySelector('#large');
const picks = document.querySelectorAll('[data-pick]');
const poses = document.querySelectorAll('[data-view]');

function select(hero, pose) {
  const selected = heroes[hero];
  const label = pose.textContent.trim();
  root.dataset.hero = hero;
  for (const node of document.querySelectorAll('[data-current], #large')) {
    node.classList.remove(...Object.keys(heroes));
    node.classList.add(hero);
  }
  for (const button of picks) button.setAttribute('aria-pressed', button.dataset.pick === hero);
  for (const button of poses) button.setAttribute('aria-pressed', button === pose);
  document.querySelector('#hero-name').textContent = selected.name;
  document.querySelector('#place').textContent = selected.origin;
  document.querySelector('#weapon').textContent = selected.weapon;
  document.querySelector('#source-note').textContent = selected.note;
  large.className = ['sprite', 'illustration', hero, pose.dataset.view].join(' ');
  large.setAttribute('aria-label', selected.name + ' · ' + label);
}
for (const button of picks) button.addEventListener('click', () => {
  select(button.dataset.pick, document.querySelector('[data-view][aria-pressed="true"]'));
});
for (const button of poses) button.addEventListener('click', () => select(root.dataset.hero, button));

// Corresponds to the 22cqw cap on 4v4 portrait battlefields, capped at a 390px phone.
function labelSize() {
  const width = document.querySelector('.pair .sprite').getBoundingClientRect().width;
  document.querySelector('#size').textContent = Math.round(width * 10) / 10 + ' px';
}
labelSize();
window.addEventListener('resize', labelSize);

const grid=document.querySelector('#group-view');
const cards=grid.querySelector('.cards');
const toggle=document.querySelector('#show-all');
const all={...roster,
  machao:{name:'金马超',origin:'武士',move:'力劈华山',accent:'#b65f20'},
  zhaoyun:{name:'赵云',origin:'异人',move:'挑枪',accent:'#327fb2'},
  yueying:{name:'黄月英',origin:'文人',move:'回春',accent:'#aa4b80'},
  guanyu:{name:'关羽',origin:'武士',move:'横斩',accent:'#328e68'}
};
function showGrid(pose){
  for(const btn of grid.querySelectorAll('[data-pose]'))
    btn.classList.toggle('current',btn.dataset.pose===pose);
  cards.replaceChildren();
  for(const [key,r] of Object.entries(all)){
    const card=document.createElement(key==='guanyu'?'div':'button');
    if(key!=='guanyu')card.onclick=()=>{
      toggle.click();
      select(key, document.querySelector('[data-view='+pose+']'));
      root.scrollIntoView({block:'nearest'});
    };
    card.style.setProperty('--accent',r.anchors?.[4] || r.accent);
    const picture=document.createElement('i');
    picture.className=key==='guanyu'?'old '+pose:'illustration '+key+' '+pose;
    const name=document.createElement('b');
    name.textContent=r.name;
    const desc=document.createElement('small');
    desc.textContent=r.origin+' · '+r.move;
    card.append(picture,name,desc);
    cards.append(card);
  }
}
for(const btn of grid.querySelectorAll('[data-pose]'))
  btn.addEventListener('click',()=>showGrid(btn.dataset.pose));
toggle.onclick=()=>{
  grid.hidden=!grid.hidden;
  toggle.setAttribute('aria-expanded',String(!grid.hidden));
  toggle.textContent=grid.hidden?'群英谱 · '+Object.keys(all).length+' 将':'返回单将图鉴';
  document.querySelector('main').classList.toggle('expanded',!grid.hidden);
  if(!grid.hidden)showGrid('idle');
};
toggle.textContent='群英谱 · '+Object.keys(all).length+' 将';

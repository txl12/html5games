'use strict';

const heroes = {
  zhaoyun: {name: '赵云', origin: '常山', weapon: '银甲 · 长枪'},
  yueying: {name: '黄月英', origin: '襄阳', weapon: '金翎 · 机关弩'},
};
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

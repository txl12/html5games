import { RANKS, TILES, tileName } from './hand.js'

const icons = {
  back: 'M20 12H4m7-7-7 7 7 7',
  play: 'M6.5 4v16l13-8Z',
  add: 'M12 4v16M4 12h16',
  group: 'M2 20v-1a6 6 0 0 1 12 0v1M5 7a3.5 3.5 0 1 0 7 0 3.5 3.5 0 1 0-7 0M16 4a3.5 3.5 0 0 1 0 7M17 14q5 1 5 6',
  join: 'M13 3h6q2 0 2 2v14q0 2-2 2h-6M2 12h13m-5-5 5 5-5 5',
  rules: 'M12 6Q6 3 2 5v14q4-2 10 1 6-3 10-1V5q-4-2-10 1v14',
  sound: 'M3 9h4l5-5v16l-5-5H3ZM16 8q4 4 0 8M19 4q7 8 0 16',
  mute: 'M3 9h4l5-5v16l-5-5H3ZM16 9l6 6m0-6-6 6',
  settings: 'M3 6h4m5 0h9M3 18h9m5 0h4M3 12h12m5 0h1M7 6a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0M12 18a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0M15 12a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0',
  close: 'M5 5l14 14M5 19 19 5',
  copy: 'M9 8h11v13H9zM15 5V3H4v13h2',
  log: 'M5 3h14v18H5zM9 8h6m-6 4h6m-6 4h3',
  speed: 'M3 5l9 7-9 7ZM12 5l9 7-9 7Z',
  hint: 'M9 17q0-2.5-2-4a7 7 0 1 1 10 0q-2 1.5-2 4ZM10 21h4',
  next: 'M4 12h15M13 6l6 6-6 6',
  check: 'M4 12l5 5L20 6',
  rotate: 'M5 8A8 8 0 1 1 4 15M4 3v6h6',
  expand: 'M9 3H3v6m12-6h6v6M3 15v6h6m12-6v6h-6'
}
export const icon = name => `<svg class="ico" aria-hidden="true" viewBox="0 0 24 24" fill="${name === 'play' ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[name]}"/></svg>`

const ink = '#183553', red = '#be2b20', green = '#087953'
const pattern = [
  [], [[35,47]], [[35,25],[35,69]], [[16,19],[35,47],[54,75]],
  [[19,25],[51,25],[19,69],[51,69]],
  [[17,18],[53,18],[35,47],[17,76],[53,76]],
  [17,47,77].flatMap(y => [[19,y],[51,y]]),
  [[14,13],[35,23],[56,33], [20,54],[50,54],[20,78],[50,78]],
  [12,35,59,82].flatMap(y => [[20,y],[50,y]]),
  [18,47,76].flatMap(y => [[13,y],[35,y],[57,y]])
]
const dots = [[],[red],[green,ink],[green,red,ink],[green,ink,ink,green],
  [ink,green,red,green,ink],[green,green,red,red,red,red],[green,green,green,red,red,red,red],
  Array(8).fill(ink),[green,green,green,red,red,red,ink,ink,ink]]
function circles(k) {
  return pattern[k].map(([x,y],i) => {
    const r = [0,29,19,13,15,13,13,10,10,10][k], color = dots[k][i]
    return `<g transform="translate(${x} ${y}) scale(${r/10})" fill="${color}">
      <circle r="10"/><circle r="6.3" stroke="#fff9db" stroke-width="1.55"/>
      <circle r="2.8" fill="${k === 1 ? green : '#fff9db'}"/>
      ${k === 1 ? '<circle r="8" stroke="#f8d695" stroke-dasharray="1 1" fill="none"/><circle r="4.5" fill="#22466d"/><circle r="2.5" fill="#e44a2d"/>' : ''}
    </g>`
  }).join('')
}

function bamboo(k) {
  if (k === 1) return `<path fill="${green}" d="M14 88Q36 70 22 45 9 15 34 13Q51 6 53 24L40 22Q25 30 48 41q25 23-11 30L18 88Z"/>
    <path d="M43 29Q24 35 40 43T52 59Q35 56 23 41T43 29" fill="${ink}"/>
    <path d="M24 61L6 73l14-29M46 23l16 5-12-11M27 16 17 4l17 7 8-7v9" fill="${red}"/>
    <circle cx="40" cy="18" r="4" fill="#fff9da"/><circle cx="41" cy="18" r="2" fill="#151f2e"/>
    <path d="M23 56q8 10 20 6m-10 6-6 14m15-14-4 15" fill="none" stroke="${green}" stroke-width="4"/>`
  const pos = k === 3 ? [[35,22],[18,68],[52,68]] :
    k === 6 ? [24,70].flatMap(y => [[14,y],[35,y],[56,y]]) :
    k === 7 ? [[35,16],...[47,77].flatMap(y => [[14,y],[35,y],[56,y]])] :
    k === 8 ? [[14,20,-22],[27,20,22],[43,20,-22],[56,20,22],[14,71,22],[27,71,-22],[43,71,22],[56,71,-22]] : pattern[k]
  return pos.map(([x,y,angle=0],i) => {
    const color = (k === 5 && i === 2 || k === 7 && !i || k === 9 && i % 3 === 1) ? red :
      k === 6 && i < 3 || k === 8 && [0,3,4,7].includes(i) ? ink : green
    const scale = k === 8 ? '.52 .95' : k === 5 || k === 7 || k === 9 ? '.84 .73' : k === 6 ? '.9 1.05' : '1.15 1.07'
    return `<g transform="translate(${x} ${y}) rotate(${angle}) scale(${scale})" fill="${color}">
      <rect x="-5.7" y="-16" width="11.4" height="32" rx="3"/>
      <path d="M-8-16h16v5H-8ZM-8-2h16v4H-8ZM-8 11h16v5H-8Z"/>
      <path d="M-1-10v7m0 7v6" stroke="#cde5ae" stroke-width="2.2"/>
    </g>`
  }).join('')
}
function face(t) {
  const k = t % 9 + 1
  if (t < 9) return `<g text-anchor="middle" class="brush" stroke-width="1.2">
    <text x="35" y="41" font-size="51" fill="${ink}" stroke="${ink}">${RANKS[t]}</text>
    <text x="35" y="87" font-size="55" fill="${red}" stroke="${red}">萬</text></g>`
  return t < 18 ? bamboo(k) : circles(k)
}
export function symbols() {
  return `<svg width="0" height="0" aria-hidden="true" class="defs"><defs>${TILES.map(t =>
    `<symbol id="f${t}" viewBox="0 0 70 94">${face(t)}</symbol>`).join('')}</defs></svg>`
}
export function tile(t, cls = '', index = null, disabled = false) {
  const back = t == null
  const face = back ? '' : `<svg class="face" aria-hidden="true" viewBox="0 0 70 94"><use href="#f${t}"/></svg>`
  const className = `tile ${back ? 'back' : ''} ${cls}`
  if (index != null) return `<button class="${className}" data-tile="${index}" aria-label="${tileName(t)}" ${disabled?'disabled':''}>${face}</button>`
  return `<span class="${className}" ${back ? 'aria-hidden="true"' : `role="img" aria-label="${tileName(t)}"`}>${face}</span>`
}

export function avatar(i) {
  const [bg, ear, coat, belly] = [
    ['#71ba9a','#1c333e','#fff1d4','#fffbeb'], ['#efb148','#9d402b','#ef7c32','#fff0c9'],
    ['#9dbbd7','#90624a','#d6a068','#fff1cf'], ['#db9176','#c95538','#b4432d','#fff1d0']
  ][i]
  const round = i === 0 || i === 2
  return `<svg viewBox="0 0 80 80" aria-hidden="true" class="avatar">
    <circle cx="40" cy="40" r="39" fill="${bg}"/>
    <g fill="${ear}">${round ?
      '<circle cx="19" cy="20" r="13"/><circle cx="61" cy="20" r="13"/>' :
      '<path d="M9 41 10 5q18 5 26 17M71 41 70 5Q52 10 44 22"/>'}</g>
    <path d="M8 48q0-32 32-32t32 32c0 31-64 31-64 0Z" fill="${coat}"/>
    ${i === 0 ? '<g fill="#1c333e"><ellipse cx="25" cy="43" rx="11" ry="13" transform="rotate(26 25 43)"/><ellipse cx="55" cy="43" rx="11" ry="13" transform="rotate(-26 55 43)"/></g>' : ''}
    ${i === 1 ? '<path fill="#a84b26" d="m28 19 5 13 3-16m8 0 3 16 5-13"/>' : ''}
    ${i === 3 ? '<path fill="#fff0cf" d="m15 25 19 9-2 5-17-5m50-9-19 9 2 5 17-5"/>' : ''}
    <path d="M12 52q18-7 28 0 10-7 28 0-6 25-28 21-22 4-28-21" fill="${belly}"/>
    <g fill="#132631"><circle cx="27" cy="42" r="5"/><circle cx="53" cy="42" r="5"/><path d="M34 51q6-4 12 0-6 10-12 0"/></g>
    <g fill="white"><circle cx="25" cy="40" r="2"/><circle cx="51" cy="40" r="2"/></g>
    <path d="M33 57q4 5 7-1 3 6 7 1" stroke="#4f2c26" stroke-width="2" stroke-linecap="round" fill="none"/>
    <g fill="#ef9876"><ellipse cx="18" cy="53" rx="5" ry="3"/><ellipse cx="62" cy="53" rx="5" ry="3"/></g>
  </svg>`
}

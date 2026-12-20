import { tileName, SUITS, suit, waits } from './hand.js'
import { visible, chooseSuit } from './bot.js'
import { icon, avatar, tile } from './art.js'

export const esc = s => String(s).replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[c])
export const signed = n => n > 0 ? '+' + n : String(n)
const relative = ['s', 'e', 'n', 'w']
const winds = '东南西北'
const kongName = { open:'直杠', add:'补杠', concealed:'暗杠', peng:'碰' }
const countText = v => v.players.filter(p => p.ready).length + ' / 4'
export const grouped = melds => melds.map(m =>
  `<span class="meld" title="${kongName[m.kind]}">${tile(m.tile).repeat(m.kind === 'peng' ? 3 : 4)}</span>`).join('')

export function eventText(e, names, html = true) {
  const label = i => html ? esc(names[i]) : names[i]
  const who = label(e.seat), name = e.tile == null ? '' : tileName(e.tile)
  if (e.kind === 'hu') return who + (e.self ? ' 自摸 ' : ' 胡了' + label(e.from) + '的') + name +
    (e.multi > 1 ? ' · 一炮多响' : '')
  return who + ' ' + (kongName[e.kind] || '打出') + ' ' + name
}

// The sorted array stays intact. Selection uses the visual index so that two
// identical tiles can be raised and lowered independently during the swap.
export function rackTiles(v, seat) {
  const hand = [...v.players[seat].hand]
  if (v.drawn != null) {
    hand.splice(hand.indexOf(v.drawn), 1)
    hand.push(v.drawn)
  }
  return hand
}
export function indicesOf(hand, tiles = []) {
  const result = []
  for (const t of tiles) {
    const index = hand.findIndex((x, j) => t === x && !result.includes(j))
    if (index !== -1) result.push(index)
  }
  return result
}
function identity(room, i) {
  const v = room.state, p = v.players[i]
  const status = p.won ? `<b class="won-tag">${p.won.index}胡</b>` :
    p.ready ? '<b class="won-tag">已选</b>' :
    p.lack != null ? `<b class="missing suit${p.lack}">缺${SUITS[p.lack]}</b>` : ''
  const active = v.phase === 'play' && v.turn === i && !p.won
  const note = i === room.seat ? (room.names[i] === '自己' ? '' : '我') : room.bots[i] ? '电脑' : !room.online[i] ? '托管' : ''
  return `<div class="identity ${active?'current':''} ${p.won?'winner':''}">
    <span class="portrait">${avatar(i)}${v.dealer === i ? '<b class="dealer">庄</b>' : ''}</span>
    <div class="identity-name"><strong>${esc(room.names[i])}</strong><span>${note}</span></div>
    <div class="balance"><b>${signed(p.score)}</b>${status}</div></div>`
}
function opponent(room, i, side) {
  const p = room.state.players[i]
  const count = p.count + p.melds.reduce((n,m) => n + (m.kind==='peng'?3:4), 0) + (p.won && !p.won.self ? 1 : 0)
  const tiles = p.hand ? p.hand.map(t => tile(t)).join('') + (p.won && !p.won.self ? tile(p.won.tile, 'winning') : '') :
    tile(null).repeat(p.count)
  return `<div class="opponent side-${side}">${identity(room, i)}
    <div style="--count:${count}" class="mini-hand ${p.won ? 'shown' : ''}">${grouped(p.melds)}${tiles}</div></div>`
}
function river(v, i, side, selected) {
  const p = v.players[i], sideway = side === 'e' || side === 'w'
  const cols = sideway ? 5 : 6
  const stacks = Math.max(1, Math.ceil(p.river.length / cols))
  const cards = p.river.map((t,k) => {
    const latest = v.last?.from === i && k === p.river.length - 1
    return tile(t, latest ? 'latest' : t === selected ? 'match' : '')
  }).join('')
  return `<div class="river river-${side}" style="--stacks:${stacks}">${cards}</div>`
}
function center(room) {
  const v = room.state, seat = room.seat
  const dirs = relative.map((side, k) => {
    const i = (seat + k) % 4
    return `<b class="wind wind-${side} ${v.turn === i && v.phase === 'play' ? 'active' : ''}">${winds[(i + 4 - v.dealer) % 4]}</b>`
  }).join('')
  return `<div class="compass">${dirs}<div><strong>${v.left}</strong><small>剩余</small></div></div>`
}
function setup(v, seat, selected) {
  const choosing = !!v.action, changing = v.phase === 'exchange'
  const hands = v.players[seat].hand
  const title = !choosing ? '等待其他玩家' : changing ? '换三张' : '定缺'
  const direction = ['', '逆时针换', '对家换', '顺时针换'][v.direction]
  let contents = ''
  if (!choosing) {
    contents = `<p>已确认 ${countText(v)}</p>`
  } else if (changing) {
    contents = `<p>选出三张同花色的牌</p>
      <div class="exchange-slots">${[0,1,2].map(k => selected[k] == null ? '<span class="slot"></span>' : tile(hands[selected[k]])).join('')}</div>`
  } else {
    const best = chooseSuit(hands)
    contents = `<p>选择一种要优先打完的花色</p>
      <div class="suits">${SUITS.map((name, k) =>
        `<button data-do="lack" data-k="${k}" class="suit${k} ${k===best ? 'recommended' : ''}" aria-label="缺${name}"><b class="brush">${name}</b>
          <small>${hands.filter(t => suit(t)===k).length} 张</small>${k===best ? '<i>推荐</i>' : ''}</button>`
      ).join('')}</div>`
  }
  return `<div class="setup-choice"><h2 class="brush">${title}</h2>${contents}
    ${direction && choosing ? `<div class="received">${direction} · 换入 ${v.received.map(t => tile(t)).join('')}</div>` : ''}</div>`
}

function outs(v, seat, selected) {
  const p = v.players[seat]
  if (p.won || p.lack == null) return ''
  const hand = [...p.hand]
  if (selected != null) hand.splice(hand.indexOf(selected), 1)
  const options = waits({ ...p, hand }, v.opts.cap)
  if (!options.length) return ''
  const seen = visible(v, seat)
  return `<div class="outs"><span>${selected != null ? '打出后听' : '听'}</span>${options.map(o =>
    `<span class="out">${tile(o.tile)}<small>×${4-seen[o.tile]}</small></span>`).join('')}</div>`
}

function controls(room, selected, hand, sped) {
  const v = room.state, a = v.action, p = v.players[room.seat]
  const picked = hand[selected[0]]
  const btn = (action, name, attrs='', cls='emerald') => `<button class="${cls}" data-do="${action}" ${attrs}>${name}</button>`
  const advice = btn('hint', icon('hint')+'提示', '', 'subtle')
  const timer = !room.local && a ? '<span id="timer"></span>' : ''
  let text = '', buttons = '', extra = ''
  if (v.end) {
    text = v.end
    buttons = btn('result','查看结算','','gold')
  } else if (p.won) {
    text = `已${p.won.self ? '自摸' : '胡牌'} · ${p.won.tags.join(' · ')}`
    buttons = room.local ? btn('skip', sped ? '正在快进' : icon('speed') + '快进到结算', sped ? 'disabled' : '', 'gold') : btn('log', '查看战绩')
  } else if (a?.exchange) {
    text = `请选择同花色的牌 · ${selected.length}/3`
    buttons = btn('hint','推荐三张','','subtle') + btn('exchange','确认换牌', selected.length === 3 ? '' : 'disabled','gold')
  } else if (a?.lack) {
    text = v.received ? '新换入的牌已标记' : '按手牌选择要打缺的花色'
  } else if (a?.pass) {
    text = `${esc(room.names[v.pending.from])}${v.pending.rob ? ' 补杠' : ' 打出'} ${tile(v.pending.tile)} ${tileName(v.pending.tile)}`
    buttons = btn('pass','过','','subtle') + (a.peng ? btn('peng','碰') : '') + (a.gang ? btn('gang','杠') : '') +
      (a.hu ? btn('hu', v.pending.rob ? '抢杠胡' : '胡 ' + a.hu.points + ' 分','','gold') : '')
  } else if (a?.discard) {
    extra = outs(v, room.seat, picked)
    text = picked != null ? '已选 ' + tileName(picked) :
      a.hu ? a.hu.tags.join(' · ') : a.forced ? '请先打完缺门（' + SUITS[p.lack] + '）' : '选牌后再点一次打出'
    buttons = advice + a.kongs.map(t => btn('gang', (p.melds.some(m => m.tile===t) ? '补杠' : '暗杠') + tile(t), `data-k="${t}"`)).join('') +
      (a.hu ? btn('hu', '自摸 ' + a.hu.points + ' 分','','gold') : '') +
      btn('discard','出牌',picked == null ? 'disabled' : '',a.hu?'emerald':'gold')
  } else {
    text = v.phase === 'play' ? esc(room.names[v.turn]) + ' 正在出牌' : '等待其他玩家选择'
    extra = outs(v, room.seat)
  }
  return `<div class="controls"><div class="status-line">${timer}<span>${text}</span>${extra}</div>
    ${buttons ? `<div class="action-buttons">${buttons}</div>` : ''}</div>`
}

export function tableHTML(room, selected, speed, sped, muted) {
  const v = room.state, seat = room.seat, p = v.players[seat], a = v.action
  const hand = rackTiles(v, seat), chosen = hand[selected[0]]
  const setting = ['lack','exchange'].includes(v.phase)
  const incoming = indicesOf(hand, v.received)
  const cards = hand.map((t, k) => {
    const locked = a?.discard && !a.discard.includes(t)
    const raised = selected.includes(k) || v.phase === 'exchange' && indicesOf(hand,v.choice || []).includes(k)
    const received = incoming.includes(k)
    const drawn = v.drawn != null && k === hand.length - 1
    const classes = [locked && 'locked', raised && 'raised', received && 'new', drawn && 'drawn', p.lack === suit(t) && 'must'].filter(Boolean)
    return tile(t, classes.join(' '), k, locked || !(a?.discard || a?.exchange))
  }).join('')
  const recent = v.events.at(-1)
  const topAction = room.local ?
    `<button class="glass" data-do="speed" aria-label="切换电脑速度">${icon('speed')}${speed}×</button>` :
    `<button class="glass" data-do="copy" aria-label="复制邀请链接">${icon('copy')}${room.code}</button>`
  const player = k => (seat + k) % 4
  return `<div class="topbar">
    <button class="glass" data-do="menu">${icon('back')}菜单</button>
    <div class="game-label"><span class="brush">四川麻将</span><small>血战到底 · ${v.opts.cap}番封顶</small></div>
    <div class="bar-right">${topAction}
      <button class="glass" data-do="log" aria-label="牌局记录">${icon('log')}<span>记录</span></button>
      <button class="glass toggle-sound" data-do="sound" aria-label="开关音效">${icon(muted ? 'mute' : 'sound')}</button>
    </div>
  </div>
  <div class="arena">
    ${relative.slice(1).map((side,k) => opponent(room, player(k+1),side)).join('')}
    <div class="my-seat">${identity(room, seat)}</div>
    ${setting ? setup(v, seat, selected) : center(room)}
    ${relative.map((side,k) => river(v,player(k),side,chosen)).join('')}
    ${recent ? `<div class="latest-event">${eventText(recent, room.names)}</div>` : ''}
  </div>
  <div class="rack">
    ${controls(room, selected, hand, sped)}
    <div class="my-hand">${cards}${p.won && !p.won.self ? tile(p.won.tile,'winning') : ''}
      ${p.melds.length ? `<div class="my-melds sets-${p.melds.length}">${grouped(p.melds)}</div>` : ''}
    </div>
  </div>`
}

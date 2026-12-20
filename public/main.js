import { icon, tile, symbols } from './art.js'
import { SUITS, suit, tileName } from './hand.js'
import { create, act, view, legal, settings } from './rules.js'
import { suggest } from './bot.js'
import { tableHTML, esc, rackTiles, indicesOf, eventText } from './table.js'
import { rules, button, lobby, options, ledger } from './panels.js'

const $ = id => document.getElementById(id)
const modal = $('modal'), table = $('table')
const validCode = s => typeof s === 'string' && /^[0-9]{4}$/.test(s)
const prefix = 'sichuan-v1:'
function read(key) {
  try { return JSON.parse(localStorage.getItem(prefix + key)) } catch { return null }
}
function store(key, value) {
  try {
    if (value == null) localStorage.removeItem(prefix + key)
    else localStorage.setItem(prefix + key, JSON.stringify(value))
  } catch { /* Private browsing may disable storage. Keep the table playable. */ }
}

let opts = settings(read('settings')), muted = read('muted') === true
let speed = [1,2,3].includes(read('speed')) ? read('speed') : 1
let room = null, local = null, socket = null, selection = [], sped = false
let clock = 0, reconnects = 0, retry, botTimer, toastTimer, resultTimer, audio
$('art').innerHTML = symbols()
$('hero-tiles').innerHTML = [19,0,11].map(t => tile(t)).join('')
document.querySelectorAll('[data-icon]').forEach(el => { el.innerHTML = icon(el.dataset.icon) })
if (location.pathname === '/') $('portal').hidden = true

function announce(message, ms = 1900) {
  clearTimeout(toastTimer)
  const el = $('toast')
  ;(modal.open ? modal : document.body).append(el)
  el.textContent = message
  el.hidden = false
  toastTimer = setTimeout(() => { el.hidden = true }, ms)
}

function sound(kind) {
  if (muted || !window.AudioContext || document.hidden || sped) return
  try {
    audio ??= new AudioContext()
    if (audio.state === 'suspended') audio.resume()
    const notes = { hu:[523,659,784,1047], peng:[460,660], gang:[440,660,880], discard:[850,470], pick:[620], start:[392,523,659] }
    const click = kind === 'discard' || kind === 'pick'
    ;(notes[kind] || notes.gang).forEach((freq, i) => {
      const o = audio.createOscillator(), g = audio.createGain()
      const at = audio.currentTime + i * (click ? .025 : .085)
      o.type = click ? 'triangle' : 'sine'
      o.frequency.value = freq
      if (click) o.frequency.exponentialRampToValueAtTime(freq * .58, at + .04)
      g.gain.setValueAtTime(.0001, at)
      g.gain.exponentialRampToValueAtTime(.105, at + .004)
      g.gain.exponentialRampToValueAtTime(.0001, at + (click ? .075 : .34))
      o.connect(g).connect(audio.destination)
      o.start(at); o.stop(at + .36)
    })
  } catch { /* The browser may require a direct audio gesture. */ }
}
function updateSound() {
  document.querySelectorAll('.toggle-sound').forEach(el => {
    el.innerHTML = icon(muted ? 'mute' : 'sound')
    el.setAttribute('aria-pressed', String(!muted))
  })
}

function home() {
  $('home').hidden = false
  table.hidden = true
  table.replaceChildren()
  $('preset').textContent = (opts.exchange ? '换三张' : '不换牌') + ' · ' + opts.cap + ' 番封顶'
  const saved = read('game'), resume = read('session')
  $('solo-label').textContent = saved ? '继续对局' : '单人开局'
  $('returning').innerHTML = (saved ? button('new','重新开局','glass') : '') +
    (validCode(resume?.code) ? button('resume', '重连 ' + resume.code, 'glass') : '')
  $('returning').hidden = !$('returning').childElementCount
  updateSound()
}
function dismiss() {
  if ($('toast')?.parentElement === modal) document.body.append($('toast'))
  modal.close()
  modal.dataset.kind = ''
  if (local) schedule()
}
function panel(kind, title, content, closeable = true) {
  if ($('toast')?.parentElement === modal) document.body.append($('toast'))
  modal.dataset.kind = kind
  modal.innerHTML = `<div class="dialog-body">
    <div class="dialog-title"><h2 id="modal-title">${title}</h2>
    ${closeable ? button('close',icon('close'),'circle','aria-label="关闭"') : ''}</div>${content}</div>`
  if (!modal.open) modal.showModal()
  modal.scrollTop = 0
  if (local) clearTimeout(botTimer)
}
function preferences() {
  panel('options','牌局设置',options(opts) +
    '<p>设置适用于新开的单人局和好友房，已保存的牌局沿用开局规则。</p>' +
    '<div class="dialog-actions">' + button('close','完成','gold') + '</div>')
}
function entrance(join, code = '') {
  panel(join ? 'join' : 'create', join ? '加入房间' : '创建房间',
    `<form id="connect">
      <label>昵称<input autocomplete="off" id="name" maxlength="8" placeholder="默认使用牌友昵称" value="${esc(read('name') || '')}"></label>
      ${join ? `<label>四位数字房间码<input id="code" type="text" inputmode="numeric" autocomplete="off" enterkeyhint="go"
        pattern="[0-9]{4}" maxlength="4" required placeholder="例如 0123" value="${validCode(code) ? code : ''}"></label>` :
        '<p>好友凭四位数字房间码入座，最多四人。开局自动用电脑补齐空位。</p>'}
      <div class="dialog-actions"><button type="submit" class="gold">${join ? '加入房间' : '创建房间'}</button></div>
    </form>`)
  if (join) {
    $('code').oninput = e => { e.target.value = e.target.value.replace(/[^0-9]/g,'') }
    $('code').focus()
  }
  $('connect').onsubmit = e => {
    e.preventDefault()
    const name = $('name').value.trim()
    store('name', name)
    if (!join) return connect({ type:'create', name, opts })
    const id = $('code').value
    if (!validCode(id)) return announce('请输入四位数字房间码')
    connect({ type:'join', code:id, name, token:read('seat-' + id) })
  }
}
function menu() {
  const tip = room.local ? '本机牌局已暂停，返回首页后可以继续。' : '联机牌局仍在进行。暂时离开时，电脑会代你出牌。'
  panel('menu', '牌局菜单', `<p>${tip}</p><div class="menu-list">
    ${button('close','继续游戏','gold')}${button('rules','玩法说明')}
    ${room.local ? button('new','重新开局') : button('copy','复制邀请链接 · ' + room.code)}
    ${button('leave','返回首页','subtle')}</div>`)
}

function paint(dealing = false) {
  if (!room?.state) return
  table.classList.toggle('dealing',dealing)
  table.innerHTML = tableHTML(room, selection, speed, sped, muted)
  updateClock()
}
function updateClock() {
  const el = $('timer')
  if (el) el.textContent = Math.max(0, Math.ceil((clock - performance.now()) / 1000)) + 's'
}
setInterval(updateClock, 250)

function refresh(next) {
  const prev = room?.state, v = next.state
  if (prev?.step !== v?.step || !v?.action || next.round !== room?.round) selection = []
  room = next
  if (!next.local) {
    store('seat-' + next.code, next.token)
    store('session', { code:next.code, token:next.token })
    clock = performance.now() + next.timeout
  }
  if (!v) {
    clearTimeout(resultTimer)
    table.hidden = true
    $('home').hidden = false
    return panel('lobby','好友房',lobby(next),false)
  }
  if (['lobby','connecting'].includes(modal.dataset.kind)) dismiss()
  $('home').hidden = true
  table.hidden = false
  const e = v.events.at(-1)
  if (!prev) sound('start')
  else if (e && v.events.length !== prev.events.length) {
    $('toast').hidden = true
    sound(e.kind)
    if (e.kind !== 'discard' && !v.end && !sped) {
      const wins = e.multi > 1 ? v.events.slice(-e.multi).map(x => room.names[x.seat]).join('、') + ' 一炮多响' : null
      const label = e.kind === 'hu' ? room.names[e.seat] + ' · ' + v.players[e.seat].won.tags.join(' · ') :
        eventText(e, room.names, false)
      announce(wins || label, 1400)
    }
  }
  paint(v.step !== prev?.step)
  if (v.end && !prev?.end) {
    clearTimeout(resultTimer)
    resultTimer = setTimeout(() => {
      if (room?.state?.end) panel('result','本局结算 · ' + v.end,ledger(room,true))
    }, 680)
  } else if (modal.dataset.kind === 'log') {
    const top = modal.scrollTop
    panel('log','牌局记录',ledger(room,false))
    modal.scrollTop = top
  }
}

function publish() {
  store('game', local.state.end ? null : local)
  refresh({ local:true, seat:0, names:[read('name') || '自己','阿橘','小满','团子'],
    bots:[false,true,true,true], online:[true,false,false,false], state:view(local.state,0), round:local.round })
  schedule()
}
function solo(fresh = false) {
  clearTimeout(resultTimer)
  const round = (local?.round || 0) + 1
  dismiss()
  room = null
  sped = false
  selection = []
  const saved = fresh ? null : read('game')
  local = saved?.state?.players?.length === 4 ? saved : { state:create({ ...opts, dealer:(round-1)%4 }), round }
  publish()
}
function schedule() {
  clearTimeout(botTimer)
  if (!local || modal.open || local.state.end || document.hidden) return
  const s = local.state
  const i = [1,2,3].find(k => legal(s, k))
  if (!i) return
  const delay = s.phase === 'play' ? 820 : s.phase === 'claim' ? 570 : 220
  botTimer = setTimeout(() => {
    if (local?.state !== s || modal.open) return
    if (act(s, i, suggest(view(s,i),i))) publish()
  }, sped ? 15 : delay / speed)
}
document.addEventListener('visibilitychange', schedule)

function send(message) {
  if (socket?.readyState !== WebSocket.OPEN) { announce('正在连接牌桌'); return false }
  socket.send(JSON.stringify(message))
  return true
}
function connect(message) {
  clearTimeout(retry)
  panel('connecting',reconnects ? '正在重新连接' : '正在连接',
    '<p class="center">正在进入好友房…</p><div class="dialog-actions">' + button('leave','取消','subtle') + '</div>',false)
  const url = new URL('ws', location.href)
  url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:'
  const ws = socket = new WebSocket(url)
  const timeout = setTimeout(() => { if (ws.readyState === 0) ws.close() }, 9000)
  ws.onopen = () => { clearTimeout(timeout); if (ws===socket) send(message) }
  ws.onmessage = e => {
    if (ws !== socket) return
    const data = JSON.parse(e.data)
    if (data.type === 'error') {
      if (modal.dataset.kind === 'connecting') {
        socket = null
        ws.close()
        if (message.type === 'resume') store('session',null)
        room = null
        home()
        if (message.type === 'join') entrance(true,message.code)
        else dismiss()
      }
      return announce(data.text)
    }
    if (data.type !== 'room') return
    reconnects = 0
    history.replaceState(null,'','?room=' + data.code)
    refresh(data)
  }
  ws.onclose = e => {
    clearTimeout(timeout)
    if (ws !== socket) return
    socket = null
    if (room && e.code !== 4001 && reconnects++ < 6) {
      const ticket = { type:room.state ? 'resume' : 'join', code:room.code, token:room.token, name:room.names[room.seat] }
      retry = setTimeout(() => connect(ticket), Math.min(4500, 900 * reconnects))
      return announce('连接中断，正在尝试重连')
    }
    leave(false)
    announce(e.code === 4001 ? '该席位已在另一页面打开' : '连接失败，请重新加入房间')
  }
}
function leave(explicit = true) {
  clearTimeout(botTimer); clearTimeout(resultTimer); clearTimeout(retry)
  if (explicit && room && !room.local) {
    if (socket?.readyState === WebSocket.OPEN) send({ type:'leave' })
    store('session', null)
  }
  const ws = socket
  room = local = socket = null
  ws?.close()
  selection = []
  sped = false
  reconnects = 0
  dismiss()
  history.replaceState(null,'',location.pathname)
  home()
}

async function copyLink() {
  const url = new URL(location.pathname,location.href)
  url.searchParams.set('room',room.code)
  try { await navigator.clipboard.writeText(url.href); announce('邀请链接已复制') }
  catch {
    const field = document.createElement('input')
    field.readOnly = true
    field.value = url.href
    field.className = 'manual-copy'
    const parent = modal.open ? modal.querySelector('.dialog-body') : document.body
    parent.querySelector('.manual-copy')?.remove()
    parent.append(field)
    field.select()
    if (document.execCommand('copy')) { field.remove(); announce('邀请链接已复制') }
    else { field.onblur = () => field.remove(); announce('请长按选中的链接复制') }
  }
}

function play(move) {
  if (!room?.state?.action) return
  if (local) {
    if (act(local.state,0,move)) publish()
  } else send({ type:'action', round:room.round, step:room.state.step, move })
}
function pick(index) {
  const v = room.state, a = v.action
  const hand = rackTiles(v, room.seat), t = hand[index]
  if (a?.exchange) {
    if (selection.includes(index)) selection = selection.filter(x => x !== index)
    else {
      if (selection.length && suit(t) !== suit(hand[selection[0]])) {
        selection = []
        announce('已改选' + SUITS[suit(t)] + '，再选两张同花色的牌')
      }
      if (selection.length >= 3) return announce('已选三张，点选中的牌可取消')
      selection.push(index)
    }
  } else if (a?.discard?.includes(t)) {
    if (selection[0] === index) return play({ a:'discard',tile:t })
    selection = [index]
  } else return
  sound('pick')
  paint()
}

function action(key, k) {
  const v = room?.state, hand = v ? rackTiles(v,room.seat) : []
  switch (key) {
    case 'solo': return solo()
    case 'new': return panel('new','重新开局', '<p>当前单人局的进度会被新牌局替换。</p><div class="dialog-actions">' +
      button('close','取消','subtle') + button('fresh','确认开局','gold') + '</div>')
    case 'fresh': return solo(true)
    case 'options': return preferences()
    case 'rules': return panel('rules','玩法说明',rules)
    case 'menu': return menu()
    case 'log': return panel('log','牌局记录',ledger(room,false))
    case 'result': return panel('result','本局结算 · ' + v.end,ledger(room,true))
    case 'close': return dismiss()
    case 'leave': return leave()
    case 'create': return entrance(false)
    case 'join': return entrance(true)
    case 'resume': return connect({ type:'resume', ...read('session') })
    case 'copy': return copyLink()
    case 'start': return send({type:'start'})
    case 'again': return local ? solo(true) : send({type:'again'})
    case 'sound':
      muted = !muted
      store('muted',muted)
      updateSound()
      return sound('pick')
    case 'speed':
      speed = speed % 3 + 1
      store('speed',speed)
      paint()
      return schedule()
    case 'cap':
    case 'exchangeOpt': {
      const update = { ...(room?.opts || opts), ...(key==='cap' ? {cap:k} : {exchange:!!k}) }
      if (room) return send({type:'config',opts:update})
      opts = settings(update)
      store('settings',opts)
      home()
      return preferences()
    }
    case 'skip':
      sped = true
      paint()
      return schedule()
    case 'hint': {
      const suggestion = suggest(v,room.seat)
      if (suggestion.a === 'exchange') selection = indicesOf(hand,suggestion.tiles)
      else if (suggestion.a === 'discard') selection = [hand.indexOf(suggestion.tile)]
      else return announce(suggestion.a === 'hu' ? '这手可以自摸' : '建议杠' + tileName(suggestion.tile))
      sound('pick')
      return paint()
    }
    case 'exchange': return play({a:key,tiles:selection.map(i => hand[i])})
    case 'lack': return play({a:key,suit:k})
    case 'discard': return play({a:key,tile:hand[selection[0]]})
    case 'gang': return play({a:key,tile:k})
    case 'pass': case 'hu': case 'peng': return play({a:key})
  }
}

document.addEventListener('click', e => {
  const target = e.target.closest('button')
  if (!target || target.disabled) return
  if (target.hasAttribute('data-tile')) pick(Number(target.dataset.tile))
  else if (target.dataset.do) action(target.dataset.do, Number(target.dataset.k))
})
modal.addEventListener('cancel', e => {
  e.preventDefault()
  if (modal.querySelector('[data-do="close"]')) dismiss()
})
document.addEventListener('keydown', e => {
  if (modal.open || !room?.state || e.repeat) return
  if (e.key === 'Escape') return menu()
  if (e.key === 'Enter' && selection.length && document.activeElement === document.body) {
    const a = room.state.action
    if (a?.discard) action('discard')
    else if (a?.exchange && selection.length===3) action('exchange')
  }
})
home()
const code = new URLSearchParams(location.search).get('room')
if (code) entrance(true, code)

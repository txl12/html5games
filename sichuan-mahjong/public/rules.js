import { suit, counts, sorted, TILES, scoreHand, waits } from './hand.js'

const seats = [0, 1, 2, 3]
const active = s => seats.filter(i => !s.players[i].won)
const after = (s, from) => [1, 2, 3].map(n => (from + n) % 4).filter(i => !s.players[i].won)
const remove = (hand, t, times = 1) => {
  for (let i = 0; i < times; i++) hand.splice(hand.indexOf(t), 1)
}

export function settings(options = {}) {
  return { exchange: options?.exchange !== false, cap: [3, 4, 5].includes(options?.cap) ? options.cap : 3 }
}

export function create(options = {}, random = Math.random) {
  const opts = settings(options)
  const dealer = seats.includes(options.dealer) ? options.dealer : 0
  const wall = TILES.flatMap(t => Array(4).fill(t))
  for (let i = wall.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[wall[i], wall[j]] = [wall[j], wall[i]]
  }
  const players = seats.map(i => ({
    hand: sorted(wall.splice(0, i === dealer ? 14 : 13)),
    melds: [], river: [], lack: null, score: 0, won: null, passed: -1
  }))
  return {
    opts, dealer, turn: dealer, phase: opts.exchange ? 'exchange' : 'lack',
    step: 1, players, wall, picks: [null, null, null, null],
    direction: opts.exchange ? 1 + Math.floor(random() * 3) : 0,
    drawn: null, pending: null, kong: null, last: null,
    ledger: [], events: [], winners: [], end: null
  }
}

function event(s, kind, seat, tile, extra = {}) {
  s.events.push({ kind, seat, tile, ...extra })
}
function transfer(s, from, to, points, reason) {
  s.players[from].score -= points
  s.players[to].score += points
  s.ledger.push({ from, to, points, reason })
}
function phase(s, name) {
  s.phase = name
  s.step++
}

function selfWin(s, p) {
  if (s.drawn == null && (p.melds.length || s.events.length)) return null
  return scoreHand(p.hand, p.melds, p.lack, {
    cap: s.opts.cap, self: true, last: !s.wall.length, afterKong: !!s.kong
  })
}

function claimOptions(s, i) {
  const p = s.players[i], { from, tile, rob } = s.pending
  if (i === from || p.won || suit(tile) === p.lack) return null
  const result = scoreHand([...p.hand, tile], p.melds, p.lack, {
    cap: s.opts.cap, rob, last: !s.wall.length, afterKong: !rob && !!s.kong
  })
  const hu = result && result.fan > p.passed ? result : null
  const n = rob || !s.wall.length ? 0 : counts(p.hand)[tile]
  return hu || n >= 2 ? { hu, peng: n >= 2, gang: n >= 3, pass: true } : null
}

// The same legal moves drive the UI, robots and server validation. A null
// result means the seat has no decision pending, even in a simultaneous phase.
export function legal(s, i) {
  if (!seats.includes(i) || s.phase === 'over') return null
  const p = s.players[i]
  if (p.won) return null
  if (s.phase === 'exchange' || s.phase === 'lack') return s.picks[i] == null ? { [s.phase]: true } : null
  if (s.phase === 'claim') return s.pending.answers[i] ? null : claimOptions(s, i)
  if (s.turn !== i) return null
  const n = counts(p.hand)
  const tiles = TILES.filter(t => n[t])
  const forced = tiles.filter(t => suit(t) === p.lack)
  const kongs = s.wall.length && (s.drawn != null || !s.events.length)
    ? tiles.filter(t => suit(t) !== p.lack && (n[t] === 4 || p.melds.some(m => m.tile === t && m.kind === 'peng')))
    : []
  return { discard: forced.length ? forced : tiles, forced: !!forced.length, kongs, hu: selfWin(s, p) }
}

function choose(s, i, m) {
  if (s.phase === 'exchange') {
    const tiles = m.tiles, n = counts(s.players[i].hand)
    if (m.a !== 'exchange' || !Array.isArray(tiles) || tiles.length !== 3 ||
        !tiles.every(t => Number.isInteger(t) && suit(t) === suit(tiles[0]))) return false
    for (const t of tiles) {
      if (!n[t]) return false
      n[t]--
    }
    s.picks[i] = [...tiles]
  } else {
    if (m.a !== 'lack' || ![0, 1, 2].includes(m.suit)) return false
    s.picks[i] = m.suit
  }
  if (s.picks.some(x => x == null)) return true
  if (s.phase === 'exchange') {
    for (const j of seats) {
      const p = s.players[j]
      for (const t of s.picks[j]) remove(p.hand, t)
      p.received = s.picks[(j + 4 - s.direction) % 4]
      p.hand.push(...p.received)
      sorted(p.hand)
    }
    phase(s, 'lack')
  } else {
    for (const j of seats) s.players[j].lack = s.picks[j]
    phase(s, 'play')
  }
  s.picks.fill(null)
  return true
}

function settle(s, wallEmpty) {
  phase(s, 'over')
  s.pending = null
  s.kong = null
  s.drawn = null
  s.end = wallEmpty ? '荒庄' : '三家已胡'
  if (!wallEmpty) return

  const alive = active(s)
  const pigs = alive.filter(i => s.players[i].hand.some(t => suit(t) === s.players[i].lack))
  const ready = []
  for (const i of alive) {
    const p = s.players[i]
    const outs = waits(p, s.opts.cap)
    p.check = pigs.includes(i) ? '花猪' : outs.length ? '已听牌' : '未听牌'
    if (outs.length) {
      p.max = Math.max(...outs.map(h => h.points))
      ready.push(i)
    }
  }
  // Taxes refund only the original, non-transferred kong receipts.
  for (const x of [...s.ledger]) {
    if (x.kong && !x.sent && alive.includes(x.to) && !ready.includes(x.to)) {
      transfer(s, x.to, x.from, x.points, '退税')
    }
  }
  for (const i of pigs) {
    for (const j of seats) if (!pigs.includes(j)) transfer(s, i, j, 2 ** s.opts.cap, '查花猪')
  }
  for (const i of alive) {
    if (!pigs.includes(i) && !ready.includes(i)) {
      for (const j of ready) transfer(s, i, j, s.players[j].max, '查大叫')
    }
  }
}

function draw(s, i, supplement = false) {
  if (!s.wall.length) return settle(s, true)
  if (!supplement) s.kong = null
  const p = s.players[i]
  s.turn = i
  s.drawn = supplement ? s.wall.shift() : s.wall.pop()
  p.hand.push(s.drawn)
  sorted(p.hand)
  p.passed = -1
  phase(s, 'play')
}

function kong(s, i, tile, kind, from = i) {
  const p = s.players[i]
  if (kind === 'add') {
    remove(p.hand, tile)
    p.melds.find(m => m.tile === tile).kind = 'add'
  } else {
    remove(p.hand, tile, kind === 'open' ? 3 : 4)
    p.melds.push({ tile, kind, from })
  }
  const payers = kind === 'open' ? [from] : after(s, i)
  const reason = { open: '直杠', concealed: '暗杠', add: '补杠' }[kind]
  s.kong = { start: s.ledger.length, total: 0 }
  for (const payer of payers) {
    const amount = kind === 'add' ? 1 : 2
    transfer(s, payer, i, amount, reason)
    s.ledger.at(-1).kong = true
    s.kong.total += amount
  }
  event(s, kind, i, tile, { from })
  s.last = null
  draw(s, i, true)
}

function win(s, from, tile, wins) {
  const self = wins[0].seat === from
  const payers = self ? after(s, from) : [from]
  if (!self && s.kong && !s.pending?.rob) {
    // Split 呼叫转移 once across all winners, in turn order.
    for (const x of s.ledger.slice(s.kong.start)) x.sent = true
    const total = s.kong.total
    wins.forEach(({ seat }, j) => {
      const amount = Math.floor(total / wins.length) + Number(j < total % wins.length)
      if (amount) transfer(s, from, seat, amount, '呼叫转移')
    })
  }
  for (const { seat, hu } of wins) {
    const index = s.winners.push(seat)
    s.players[seat].won = { ...hu, from, tile, index, self }
    for (const j of payers) transfer(s, j, seat, hu.points, self ? '自摸' : '点炮')
    event(s, 'hu', seat, tile, { from, self, points: hu.points, multi: wins.length })
  }
  s.pending = null
  s.kong = null
  if (s.winners.length >= 3) return settle(s, false)
  const next = after(s, wins.length === 1 ? wins[0].seat : from)[0]
  draw(s, next)
}

function resolve(s) {
  const { tile, from, rob, answers } = s.pending
  const others = after(s, from)
  const wins = others.filter(i => answers[i] === 'hu').map(seat => ({ seat, hu: claimOptions(s, seat).hu }))
  if (wins.length) {
    if (rob) {
      remove(s.players[from].hand, tile)
      s.players[from].river.push(tile)
      s.last = { from, tile }
    }
    return win(s, from, tile, wins)
  }
  s.pending = null
  if (rob) return kong(s, from, tile, 'add')
  s.kong = null
  const taker = others.find(i => ['peng', 'gang'].includes(answers[i]))
  if (taker == null) return draw(s, after(s, from)[0])
  s.players[from].river.pop()
  s.last = null
  if (answers[taker] === 'gang') return kong(s, taker, tile, 'open', from)
  const p = s.players[taker]
  remove(p.hand, tile, 2)
  p.melds.push({ kind: 'peng', tile, from })
  event(s, 'peng', taker, tile, { from })
  s.turn = taker
  s.drawn = null
  phase(s, 'play')
}

function offer(s, tile, rob) {
  s.drawn = null
  s.pending = { from: s.turn, tile, rob, answers: [null, null, null, null] }
  phase(s, 'claim')
  if (!seats.some(i => legal(s, i))) resolve(s)
}

// Rejected actions leave state unchanged. step identifies one decision window,
// so two independent answers to the same discard can arrive in either order.
export function act(s, i, m) {
  const moves = legal(s, i)
  if (!moves || !m || typeof m.a !== 'string') return false
  if (moves.exchange || moves.lack) return choose(s, i, m)
  const p = s.players[i]
  if (s.phase === 'claim') {
    if (!['pass', 'hu', 'peng', 'gang'].includes(m.a) || !moves[m.a]) return false
    if (moves.hu && m.a !== 'hu') p.passed = moves.hu.fan
    s.pending.answers[i] = m.a
    if (!seats.some(j => legal(s, j))) resolve(s)
    return true
  }
  const t = m.tile
  if (m.a === 'hu' && moves.hu) {
    win(s, i, s.drawn ?? p.hand.at(-1), [{ seat: i, hu: moves.hu }])
  } else if (m.a === 'gang' && moves.kongs.includes(t)) {
    if (counts(p.hand)[t] === 4) kong(s, i, t, 'concealed')
    else offer(s, t, true)
  } else if (m.a === 'discard' && moves.discard.includes(t)) {
    remove(p.hand, t)
    p.river.push(t)
    s.last = { from: i, tile: t }
    event(s, 'discard', i, t)
    offer(s, t, false)
  } else return false
  return true
}

// Explicit allowlist. Never send the wall, another seat's drawn tile, pending
// choices or unexposed hand to a network client during a live game.
export function view(s, seat) {
  const { phase, dealer, opts, turn, step, last, end, ledger, winners } = s
  const picking = phase === 'exchange' || phase === 'lack'
  const revealed = i => i === seat || !!s.players[i].won || !!end
  return {
    phase, dealer, opts, turn, step, last, end, ledger, winners,
    left: s.wall.length, action: legal(s, seat),
    events: s.events.slice(-80).map(e => e.kind === 'concealed' && !revealed(e.seat) ? { ...e, tile: null } : e),
    direction: phase === 'exchange' ? 0 : s.direction,
    received: phase === 'lack' ? s.players[seat].received : undefined,
    choice: picking ? s.picks[seat] : undefined,
    drawn: turn === seat ? s.drawn : null,
    pending: s.pending && { tile: s.pending.tile, from: s.pending.from, rob: s.pending.rob },
    players: s.players.map((p, i) => ({
      score: p.score, count: p.hand.length, won: p.won, lack: p.lack, river: p.river,
      melds: revealed(i) ? p.melds : p.melds.map(m => m.kind === 'concealed' ? { ...m, tile:null } : m),
      hand: revealed(i) ? p.hand : undefined,
      ready: picking && s.picks[i] != null, check: p.check, max: p.max
    }))
  }
}

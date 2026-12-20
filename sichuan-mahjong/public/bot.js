import { TILES, counts, meldTiles, suit } from './hand.js'

// Minimum shanten over all combinations of melds, incomplete groups and a
// head. Ignoring off-suit tiles also models the cost of clearing 定缺.
export function shanten(hand, lack, exposed = 0) {
  const n = counts(hand.filter(t => suit(t) !== lack))
  let pairs = 0
  for (const c of n) pairs += Math.floor(c / 2)
  let best = exposed ? 8 : 6 - pairs
  function search(i, sets, parts, head) {
    if (best === -1) return
    while (i < 27 && !n[i]) i++
    if (i === 27 || sets === 4 && head) {
      best = Math.min(best, 8 - 2 * sets - Math.min(parts, 4 - sets) - head)
      return
    }
    const run = i % 9 <= 6, near = i % 9 <= 7
    if (n[i] >= 3) {
      n[i] -= 3
      search(i, sets + 1, parts, head)
      n[i] += 3
    }
    n[i]--
    if (run && n[i + 1] && n[i + 2]) {
      n[i + 1]--; n[i + 2]--
      search(i, sets + 1, parts, head)
      n[i + 1]++; n[i + 2]++
    }
    if (n[i]) {
      n[i]--
      if (!head) search(i, sets, parts, 1)
      if (parts + sets < 4) search(i, sets, parts + 1, head)
      n[i]++
    }
    if (parts + sets < 4) {
      for (const d of [1, 2]) {
        if (!(d === 1 ? near : run) || !n[i + d]) continue
        n[i + d]--
        search(i, sets, parts + 1, head)
        n[i + d]++
      }
    }
    search(i + 1, sets, parts, head)
    n[i]++
  }
  search(0, exposed, 0, 0)
  return best
}

function link(n, t) {
  const neighbor = d => suit(t + d) === suit(t) && n[t + d] ? 1 : 0
  return (n[t] - 1) * 4 + (neighbor(-1) + neighbor(1)) * 2 +
    neighbor(-2) + neighbor(2) + Math.min(t % 9, 8 - t % 9) / 10
}

export function chooseSuit(hand, exchanging = false) {
  const n = counts(hand)
  const groups = [0, 1, 2].map(k => hand.filter(t => suit(t) === k))
  const quality = g => g.length * 10 + g.reduce((sum, t) => sum + link(n, t), 0) / 2
  const group = groups.filter(g => !exchanging || g.length >= 3)
    .sort((a, b) => quality(a) - quality(b))[0]
  if (!exchanging) return groups.indexOf(group)
  return [...group].sort((a, b) => link(n, a) - link(n, b)).slice(0, 3)
}

export function visible(v, i) {
  const tiles = []
  v.players.forEach((p, j) => {
    tiles.push(...p.river, ...meldTiles(p.melds).filter(t => t != null))
    if (i === j || p.won) tiles.push(...p.hand)
  })
  return counts(tiles)
}

function discard(v, i, legal) {
  const p = v.players[i], { hand, lack, melds } = p
  const n = counts(hand), seen = visible(v, i)
  const safety = t => v.players.filter((q, j) => j !== i && !q.won && q.lack === suit(t)).length
  if (legal.forced || legal.discard.length === 1) {
    return [...legal.discard].sort((a, b) => safety(b) - safety(a) || seen[b] - seen[a])[0]
  }
  const candidates = legal.discard.map(t => {
    const left = [...hand]
    left.splice(left.indexOf(t), 1)
    return { t, left, distance: shanten(left, lack, melds.length) }
  })
  const best = Math.min(...candidates.map(c => c.distance))
  let choice, value = -Infinity
  for (const { t, left, distance } of candidates) {
    if (distance !== best) continue
    let outs = 0
    for (const k of TILES) {
      if (seen[k] >= 4 || suit(k) === lack) continue
      if (shanten([...left, k], lack, melds.length) < best) outs += 4 - seen[k]
    }
    const score = outs * 5 + safety(t) * (v.left <= 12 ? 4 : 1) - link(n, t)
    if (score > value) { value = score; choice = t }
  }
  return choice
}

// Accept only a seat's redacted view. Hints and automated play see the same
// information, including the number of copies known to be out of play.
export function suggest(v, i) {
  const a = v.action, p = v.players[i]
  if (!a) return null
  if (a.exchange) return { a: 'exchange', tiles: chooseSuit(p.hand, true) }
  if (a.lack) return { a: 'lack', suit: chooseSuit(p.hand) }
  if (a.hu) return { a: 'hu' }
  if (a.pass) {
    const tile = v.pending.tile
    const now = shanten(p.hand, p.lack, p.melds.length)
    const left = [...p.hand]
    left.splice(left.indexOf(tile), a.gang ? 3 : 2)
    const next = shanten(left, p.lack, p.melds.length + 1)
    if (a.gang && next <= now) return { a: 'gang' }
    if (!a.gang && next < now) return { a: 'peng' }
    return { a: 'pass' }
  }
  if (a.kongs.length) return { a: 'gang', tile: a.kongs[0] }
  return { a: 'discard', tile: discard(v, i, a) }
}

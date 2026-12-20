// Tiles 0…8, 9…17 and 18…26 are the three numbered suits, in rank order.
export const SUITS = ['万', '条', '筒']
export const RANKS = '一二三四五六七八九'
export const TILES = Array.from({ length: 27 }, (_, i) => i)
export const suit = t => Math.floor(t / 9)
export const tileName = t => RANKS[t % 9] + SUITS[suit(t)]
export const sorted = hand => hand.sort((a, b) => a - b)
export const counts = hand => {
  const n = new Uint8Array(27)
  for (const t of hand) n[t]++
  return n
}
export const meldTiles = melds => melds.flatMap(m => Array(m.kind === 'peng' ? 3 : 4).fill(m.tile))

// The lowest remaining tile can only start a run or a triplet. Restore the
// counts even on success so that an alternate pair can be tried safely.
function groups(n, i = 0) {
  while (i < 27 && !n[i]) i++
  if (i === 27) return true
  if (n[i] >= 3) {
    n[i] -= 3
    const ok = groups(n, i)
    n[i] += 3
    if (ok) return true
  }
  if (i % 9 > 6 || !n[i + 1] || !n[i + 2]) return false
  n[i]--; n[i + 1]--; n[i + 2]--
  const ok = groups(n, i)
  n[i]++; n[i + 1]++; n[i + 2]++
  return ok
}

function standard(n) {
  for (let i = 0; i < 27; i++) {
    if (n[i] < 2) continue
    n[i] -= 2
    const ok = groups(n)
    n[i] += 2
    if (ok) return true
  }
  return false
}

export function scoreHand(hand, melds, lack, { cap = 3, self, afterKong, rob, last } = {}) {
  if (hand.length + melds.length * 3 !== 14 || ![0, 1, 2].includes(lack)) return null
  const all = [...hand, ...meldTiles(melds)]
  if (all.some(t => !Number.isInteger(t) || t < 0 || t >= 27 || suit(t) === lack)) return null
  const total = counts(all)
  if (total.some(c => c > 4)) return null
  const n = counts(hand)
  const seven = !melds.length && n.every(c => c % 2 === 0)
  if (!seven && !standard(n)) return null

  const tags = []
  let fan = 0
  function add(tag, value) {
    tags.push(tag)
    fan += value
  }
  const roots = total.filter(c => c === 4).length
  if (seven) add(roots ? '龙七对' : '七对', roots ? 3 : 2)
  else if (melds.length === 4) add('金钩钓', 2)
  else if (n.filter(c => c === 2).length === 1 && n.every(c => !c || c === 2 || c === 3)) add('碰碰胡', 1)
  else add('平胡', 0)
  if (all.every(t => suit(t) === suit(all[0]))) add('清一色', 2)
  const extraRoots = seven ? roots - 1 : roots
  if (extraRoots > 0) add(extraRoots + '根', extraRoots)
  if (self) add('自摸', 1)
  if (afterKong) add(self ? '杠上花' : '杠上炮', 1)
  if (rob) add('抢杠胡', 1)
  if (last) add(self ? '海底捞月' : '海底炮', 1)
  return { tags, fan: Math.min(fan, cap), points: 2 ** Math.min(fan, cap), capped: fan > cap }
}

// Use theoretical waits for 查大叫. For hints the UI subtracts visible copies.
export function waits(p, cap = 3) {
  if (p.hand.length + p.melds.length * 3 !== 13 || p.hand.some(t => suit(t) === p.lack)) return []
  const result = []
  for (const tile of TILES) {
    const win = scoreHand([...p.hand, tile], p.melds, p.lack, { cap })
    if (win) result.push({ tile, ...win })
  }
  return result
}

import test from 'node:test'
import assert from 'node:assert/strict'
import { counts, meldTiles, scoreHand, waits } from '../public/hand.js'
import { create, act, view, legal } from '../public/rules.js'
import { suggest, shanten } from '../public/bot.js'

const seats = [0, 1, 2, 3]
const ready = [0,1,2, 3,4,5, 9,10,11, 12,13,14, 6]
const junk = [0,0,1,3,5,8,8,9,11,14,14,16,17]
function fixture() {
  const s = create({ exchange: false, cap: 5 })
  s.phase = 'play'
  for (const p of s.players) { p.hand = [...junk]; p.lack = 2 }
  s.players[0].hand.push(6)
  s.drawn = 6
  return s
}
function move(s, i, a, tile) {
  assert.equal(act(s, i, { a, tile }), true, 'seat ' + i + ' ' + a)
}
function invariant(s) {
  const physical = s.players.flatMap(p => [...p.hand, ...meldTiles(p.melds), ...p.river])
  assert.ok(counts([...s.wall, ...physical]).every(x => x === 4))
  assert.equal(s.players.reduce((a,p) => a + p.score, 0), 0)
}

test('three-suit wall, simultaneous same-suit exchange, private decisions and mandatory lack', () => {
  const s = create({}, () => .5)
  assert.equal(s.wall.length, 55)
  assert.deepEqual(s.players.map(p => p.hand.length), [14,13,13,13])
  invariant(s)
  const before = structuredClone(s)
  for (const tiles of [[0, 9, 18], [0, 0], [27, 27, 27], [-1, 1, 3], [0, 0, '0']]) {
    assert.equal(act(s, 0, { a: 'exchange', tiles }), false)
    assert.deepEqual(s, before)
  }
  const picks = seats.map(i => suggest(view(s, i), i))
  for (const i of seats) {
    assert.equal(act(s, i, picks[i]), true)
    assert.equal(act(s, i, picks[i]), false)
    if (i === 0) {
      const v = view(s, 1)
      assert.equal(v.direction, 0)
      assert.equal(v.players[0].hand, undefined)
      assert.equal(v.choice, null)
      assert.equal(v.players[0].ready, true)
    }
  }
  invariant(s)
  assert.equal(s.phase, 'lack')
  assert.deepEqual(view(s, 0).received, picks[2].tiles)
  for (const i of seats) {
    assert.equal(act(s, i, { a: 'lack', suit: -1 }), false)
    assert.ok(act(s, i, { a: 'lack', suit: 0 }))
    if (i < 3) assert.equal(view(s, 3).players[i].lack, null)
  }
  assert.equal(s.phase, 'play')
  s.players[0].hand = [...ready, 15]
  assert.deepEqual(legal(s, 0).discard, [0,1,2,3,4,5,6])
  assert.equal(legal(s, 0).hu, null)
  assert.equal(act(s, 0, { a: 'discard', tile: 15 }), false)
  assert.equal(act(s, 2, { a: 'discard', tile: 0 }), false)
  assert.equal(act(s, 0, { a: 'gang', tile: 12 }), false)
})

test('hand shapes, suit boundaries, missing suit, seven pairs, roots and cap', () => {
  const win = (hand, opts) => scoreHand(hand, [], 2, opts)
  assert.equal(win([...ready, 6]).points, 1)
  assert.equal(win([...ready, 18]), null)
  assert.equal(win([0,1,2,3,4,5,7,8,9,10,11,12,13,13]), null)
  assert.equal(win([0,0,0,0,0,0,2,2,3,3,4,4,5,5]), null)
  assert.equal(win([0,0,0,1,1,1,2,2,2,9,9,9,12,12]).points, 2)
  assert.equal(win([0,0,1,1,2,2,3,3,4,4,5,5,6,6], {cap:5}).points, 16)
  const dragon = win([0,0,0,0,1,1,3,3,6,6,7,7,8,8], {self:true})
  assert.deepEqual(dragon.tags, ['龙七对','清一色','自摸'])
  assert.ok(dragon.capped)
  assert.equal(dragon.points, 8)
  const hook = scoreHand([9,9], [0,2,3,4].map(tile=>({kind:'peng',tile})), 2)
  assert.deepEqual(hook.tags, ['金钩钓'])
  assert.equal(shanten(ready, 2), 0)
  assert.equal(shanten([...ready, 6], 2), -1)
  assert.ok(waits({ hand: ready, melds: [], lack: 2 }).some(x => x.tile === 6))
  assert.equal(waits({ hand: ready, melds: [], lack: 0 }).length, 0)
})

test('multiple winners override peng regardless of response order, then retire from play', () => {
  const s = fixture()
  s.players[1].hand = [6,6,...junk.slice(2)]
  s.players[2].hand = [...ready]
  s.players[3].hand = [...ready]
  move(s, 0, 'discard', 6)
  assert.equal(legal(s, 1).peng, true)
  assert.equal(act(s, 1, { a:'chi' }), false)
  move(s, 3, 'hu')
  move(s, 1, 'peng')
  assert.equal(view(s, 2).pending.answers, undefined)
  assert.equal(s.winners.length, 0)
  move(s, 2, 'hu')
  assert.deepEqual(s.winners, [2,3])
  assert.equal(s.players[1].melds.length, 0)
  assert.equal(s.turn, 1)
  assert.equal(legal(s, 2), null)
  assert.deepEqual(s.players.map(p => p.score), [-2,0,1,1])
  s.players[1].hand = [...ready,6]
  s.drawn = 6
  move(s, 1, 'hu')
  assert.equal(s.phase, 'over')
  assert.deepEqual(s.players.map(p => p.score), [-4,2,1,1])
})

test('a passed win cannot be claimed again until draw unless the new fan is higher', () => {
  const s = fixture()
  s.players[2].hand = [...ready]
  move(s, 0, 'discard', 6)
  move(s, 2, 'pass')
  assert.equal(s.players[2].passed, 0)
  s.players[1].hand = [...junk, 6]
  move(s, 1, 'discard', 6)
  assert.equal(s.turn, 2)
  assert.equal(s.phase, 'play')
  assert.equal(s.players[2].passed, -1)
})

test('peng removes the claimed discard and cannot immediately win or make a kong', () => {
  const s = fixture()
  s.players[1].hand = [6,6,...junk.slice(2)]
  move(s, 0, 'discard', 6)
  move(s, 1, 'peng')
  assert.equal(s.players[0].river.length, 0)
  assert.equal(s.players[1].hand.length, 11)
  assert.deepEqual(s.players[1].melds, [{ kind: 'peng', tile: 6, from: 0 }])
  assert.equal(s.turn, 1)
  assert.equal(s.drawn, null)
  assert.equal(legal(s, 1).hu, null)
  assert.deepEqual(legal(s, 1).kongs, [])
})

test('robbing an added kong leaves the peng intact and charges no kong tax', () => {
  const s = fixture()
  s.players[0].melds = [{ kind:'peng', tile:6, from:2 }]
  s.players[0].hand = [...junk.slice(0,10),6]
  s.players[1].hand = [...ready]
  move(s, 0, 'gang', 6)
  assert.ok(s.pending.rob)
  assert.ok(legal(s, 1).hu.tags.includes('抢杠胡'))
  move(s, 1, 'hu')
  assert.equal(s.players[0].melds[0].kind, 'peng')
  assert.equal(s.players[0].river.at(-1), 6)
  assert.equal(s.ledger.length, 1)
  assert.equal(s.players[1].score, 2)
})

test('concealed, added and direct kongs pay the right players and draw from the tail', () => {
  for (const kind of ['concealed','add','open']) {
    const s = fixture()
    const first = s.wall[0]
    if (kind === 'open') {
      s.players[1].hand = [6,6,6,...junk.slice(3)]
      move(s, 0, 'discard', 6)
      move(s, 1, 'gang')
    } else {
      if (kind === 'add') s.players[0].melds = [{ kind:'peng', tile:6, from:1 }]
      else s.players[0].hand = [...junk.slice(0,10),6,6,6,6]
      if (kind === 'add') s.players[0].hand = [...junk.slice(0,10),6]
      move(s, 0, 'gang', 6)
    }
    assert.equal(s.drawn, first)
    assert.equal(s.wall.length, 54)
    assert.equal(s.players[s.turn].melds[0].kind, kind)
    assert.deepEqual(s.players.map(p=>p.score), kind === 'open' ? [-2,2,0,0] :
      kind === 'add' ? [3,-1,-1,-1] : [6,-2,-2,-2])
  }
})

test('a kong discard transfers the receipts once, including when two players win', () => {
  const s = fixture()
  s.players[0].hand = [...junk.slice(0,10),7,7,7,7]
  s.players[1].hand = [...ready]
  s.players[2].hand = [...ready]
  s.wall[0] = 6
  move(s, 0, 'gang', 7)
  move(s, 0, 'discard', 6)
  move(s, 1, 'hu')
  move(s, 2, 'hu')
  assert.equal(s.ledger.filter(x => x.reason === '呼叫转移').reduce((a,x) => a + x.points, 0), 6)
  assert.ok(s.players[1].won.tags.includes('杠上炮'))
  assert.deepEqual(s.players.map(p=>p.score), [-4,3,3,-2])
})

test('wall exhaustion settles tax refund, flower pigs and maximum theoretical waits', () => {
  const s = fixture()
  s.wall = []
  s.players[1].hand = [...ready]
  s.players[2].hand[0] = 18
  s.players[0].score = 2
  s.players[2].score = -2
  s.ledger.push({ from:2, to:0, points:2, reason:'直杠', kong:true })
  move(s, 0, 'discard', 8)
  assert.equal(s.phase, 'over')
  assert.equal(s.players[1].check, '已听牌')
  assert.equal(s.players[2].check, '花猪')
  assert.equal(s.ledger.filter(x => x.reason==='查花猪').length, 3)
  assert.equal(s.ledger.filter(x => x.reason==='退税').length, 1)
  assert.equal(s.ledger.filter(x => x.reason==='查大叫').length, 2)
  assert.equal(s.players[2].score, -96)
  assert.equal(s.players.reduce((sum, p) => sum + p.score, 0), 0)
})

test('seeded full rounds always progress, keep 108 physical tiles and balance every transfer', () => {
  let seed = 6426
  const random = () => ((seed = (Math.imul(seed,1664525) + 1013904223) >>> 0) / 2**32)
  for (let k = 0; k < 12; k++) {
    const s = create({ exchange: k%2===0, dealer: k%4 }, random)
    for (let n = 0; s.phase !== 'over'; n++) {
      assert.ok(n < 250)
      const i = seats.find(j => legal(s,j))
      assert.ok(i != null)
      assert.ok(act(s, i, suggest(view(s, i), i)))
      invariant(s)
    }
    assert.ok(s.winners.length >= 3 || !s.wall.length)
  }
})

test('concealed kong faces stay hidden in melds and history until the seat is revealed', () => {
  const s = fixture()
  s.players[0].hand = [...junk.slice(0,10),7,7,7,7]
  move(s,0,'gang',7)
  const own = view(s,0), other = view(s,1)
  assert.equal(own.players[0].melds[0].tile,7)
  assert.equal(own.events.at(-1).tile,7)
  assert.equal(other.players[0].melds[0].tile,null)
  assert.equal(other.events.at(-1).tile,null)
  assert.equal(other.drawn,null)
  s.phase = 'over'
  s.end = '荒庄'
  assert.equal(view(s,1).players[0].melds[0].tile,7)
})

import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { setTimeout as sleep } from 'node:timers/promises'
import test from 'node:test'
import WebSocket from 'ws'
import { mount } from '../server.js'
import { suggest } from '../public/bot.js'

async function setup(t) {
  const server = createServer()
  mount(server,'/mahjong/')
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const host = '127.0.0.1:' + server.address().port
  const peers = new Set()
  t.after(async () => {
    for (const c of peers) c.terminate()
    const done = once(server,'close')
    server.close()
    await done
  })
  return async () => {
    const c = new WebSocket('ws://' + host + '/mahjong/ws', {origin:'http://' + host})
    peers.add(c)
    const messages = []
    let wake
    c.on('message', raw => { messages.push(JSON.parse(raw)); wake?.() })
    await once(c,'open')
    const send = (type, data={}) => c.send(JSON.stringify({type,...data}))
    function next(type='room', predicate=()=>true) {
      return new Promise((resolve,reject) => {
        const timer = setTimeout(() => reject(Error('No ' + type + ' reply')), 3500)
        wake = () => {
          while (messages.length) {
            const m = messages.shift()
            if (m.type !== type || !predicate(m)) continue
            clearTimeout(timer)
            wake = null
            resolve(m)
            return
          }
        }
        wake()
      })
    }
    return {send, next, async drop() {
      const done = once(c,'close')
      c.terminate()
      await done
    }}
  }
}
const action = (client, msg, move) => client.send('action', { round:msg.round, step:msg.state.step, move })

test('real four-seat matches keep choices and draws private, enforce turns and settle together', async t => {
  const connect = await setup(t)
  const peers = await Promise.all(Array.from({length:5}, () => connect()))
  peers[0].send('create',{name:'甲'})
  const first = await peers[0].next()
  const code = first.code
  assert.match(code,/^[0-9]{4}$/)
  const keys = [first.token]
  for (let i=1;i<4;i++) {
    peers[i].send('join',{code,name:'<牌友>'+i})
    const joined = await peers[i].next()
    assert.equal(joined.seat,i)
    assert.ok(!joined.names[i].includes('<'))
    assert.equal(joined.host,0)
    keys.push(joined.token)
  }
  peers[4].send('join',{code})
  assert.match((await peers[4].next('error')).text,/坐满/)
  peers[1].send('start')
  assert.match((await peers[1].next('error')).text,/房主/)
  peers[0].send('config',{opts:{cap:4,exchange:true}})
  peers[0].send('start')
  const all = () => Promise.all(peers.slice(0,4).map(p => p.next('room',r=>r.state)))
  let rooms = await all()
  assert.equal(rooms[2].state.opts.cap,4)
  assert.equal(rooms[0].state.phase,'exchange')
  const exchange = rooms.map(r=>suggest(r.state,r.seat))
  action(peers[0],rooms[0],exchange[0])
  rooms = await all()
  assert.ok(rooms[1].state.players[0].ready)
  assert.equal(rooms[1].state.choice,null)
  assert.equal(rooms[0].state.action,null)
  action(peers[0],rooms[0],exchange[0])
  await peers[0].next('error')
  for (const j of [2,3,1]) action(peers[j],rooms[j],exchange[j])
  for (let j=0;j<3;j++) rooms = await all()
  assert.equal(rooms[0].state.phase,'lack')
  const original = rooms[0]
  for (let j=0;j<4;j++) {
    action(peers[j],rooms[j],suggest(rooms[j].state,j))
    rooms = await all()
    if (j !== 3) assert.equal(rooms[3].state.players[j].lack,null)
  }
  action(peers[0],original,{a:'discard',tile:rooms[0].state.action.discard[0]})
  await peers[0].next('error')
  action(peers[1],rooms[1],{a:'discard',tile:rooms[1].state.players[1].hand[0]})
  await peers[1].next('error')
  for (let k=0;rooms[0].state.phase!=='over';k++) {
    assert.ok(k<230)
    rooms.forEach((r,i) => {
      assert.equal(r.seat,i)
      assert.equal(r.state.wall,undefined)
      assert.equal(r.state.picks,undefined)
      assert.equal(r.state.pending?.answers,undefined)
      if (i!==r.state.turn) assert.equal(r.state.drawn,null)
      r.state.players.forEach((p,j) => {
        if (j!==i && !p.won) assert.equal(p.hand,undefined)
        if (j!==i) assert.ok(!JSON.stringify(r).includes(keys[j]))
      })
    })
    const i = rooms.findIndex(r=>r.state.action)
    assert.ok(i>=0)
    // Stay below the service's input rate even when only two seats are left.
    await sleep(25)
    action(peers[i],rooms[i],suggest(rooms[i].state,i))
    rooms = await all()
  }
  const state = rooms[0].state
  for (const r of rooms) {
    assert.deepEqual(r.state.players,state.players)
    assert.deepEqual(r.state.ledger,state.ledger)
    assert.equal(r.state.players.reduce((x,p)=>x+p.score,0),0)
  }
  peers[0].send('again')
  assert.equal((await peers[0].next()).state,null)
  peers[0].send('start')
  const second = await peers[0].next()
  assert.equal(second.round,2)
  assert.equal(second.state.dealer,1)
  action(peers[0],original,suggest(second.state,0))
  await peers[0].next('error')
})

test('seats reconnect by token, host transfers, and joining late cannot take a private hand', async t => {
  const connect = await setup(t)
  const a = await connect(), b = await connect(), c = await connect()
  a.send('create',{opts:{exchange:false}})
  const { code,token } = await a.next()
  b.send('join',{ code })
  await b.next()
  a.send('start')
  const start = await a.next('room',m=>m.state)
  assert.deepEqual(start.bots,[false,false,true,true])
  assert.equal(start.state.phase,'lack')
  await a.drop()
  const away = await b.next('room',m=>m.host===1)
  assert.equal(away.online[0],false)
  c.send('join',{code})
  await c.next('error')
  c.send('resume',{code,token:'x'})
  await c.next('error')
  c.send('resume',{code,token})
  const restored = await c.next()
  assert.equal(restored.host,0)
  assert.deepEqual(restored.state.players[0].hand,start.state.players[0].hand)
  assert.ok(restored.timeout <= start.timeout)
  action(b,away,{a:'lack',suit:0})
  action(c,restored,{a:'lack',suit:1})
  const play = await c.next('room',m=>m.state.phase==='play')
  assert.deepEqual(play.state.players.slice(0,2).map(p=>p.lack),[1,0])
  assert.ok(play.state.players.every(p=>p.lack!=null))
})

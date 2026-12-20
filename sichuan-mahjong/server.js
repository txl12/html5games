import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { randomBytes, randomInt } from 'node:crypto'
import { WebSocketServer } from 'ws'
import { create, view, act, legal, settings } from './public/rules.js'
import { suggest } from './public/bot.js'

const mime = {
  html: 'text/html; charset=utf-8', css: 'text/css', js: 'text/javascript',
  svg: 'image/svg+xml', webp: 'image/webp', woff: 'font/woff'
}
async function serve(req, res, base) {
  const path = req.url.split('?')[0]
  if (!path.startsWith(base)) return
  const file = path.slice(base.length) || 'index.html'
  const ext = file.split('.').pop()
  if (!['GET', 'HEAD'].includes(req.method) || !/^[a-z0-9-]+\.[a-z0-9]+$/.test(file) ||
      !Object.hasOwn(mime, ext)) return res.writeHead(404).end()
  try {
    const data = await readFile(new URL('./public/' + file, import.meta.url))
    res.writeHead(200, {
      'Content-Type': mime[ext], 'Content-Length': data.length, 'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' ws: wss:; frame-ancestors 'none'"
    })
    res.end(data)
  } catch { res.writeHead(404).end() }
}

const cleanName = name => typeof name === 'string'
  ? Array.from(name.replace(/[\u0000-\u001f\u007f<>\u202a-\u202e\u2066-\u2069]/g, '').trim()).slice(0, 8).join('') : ''
const send = (ws, msg) => {
  if (ws?.readyState !== 1) return
  if (ws.bufferedAmount > 300000) return ws.terminate()
  ws.send(JSON.stringify(msg))
}
const host = r => r.users.findIndex(u => u.peer)
const now = () => performance.now()
const promptMs = { claim: 12000, play: 30000, exchange: 45000, lack: 30000 }
const botNames = ['青竹', '阿橘', '小满', '团子']

export function mount(server, base = '/') {
  const rooms = new Map()
  const wss = new WebSocketServer({ noServer: true, maxPayload: 1024, perMessageDeflate: false })
  server.on('request', (req, res) => serve(req, res, base))
  server.on('upgrade', (req, socket, head) => {
    if (!req.url.startsWith(base)) return
    const origin = req.headers.origin
    if (req.url !== base + 'ws' || wss.clients.size >= 240 ||
        origin && !['https://' + req.headers.host, 'http://' + req.headers.host].includes(origin)) return socket.destroy()
    wss.handleUpgrade(req, socket, head, c => wss.emit('connection', c))
  })

  function sync(r) {
    const names = r.users.map(u => u.name)
    const online = r.users.map(u => !!u.peer)
    r.users.forEach((u, seat) => {
      if (!u.peer) return
      send(u.peer, {
        type: 'room', code: r.code, seat, token: u.token, host: host(r), names, online, opts: r.opts,
        round: r.round, bots: r.users.map(p => !!p.bot),
        timeout: Math.max(0, Math.round((r.deadlines[seat] || 0) - now())),
        state: r.state ? view(r.state, seat) : null
      })
    })
  }

  // Seats answer the same exchange or discard concurrently. Reconnecting or
  // receiving somebody else's answer never restarts another player's clock.
  function update(r) {
    clearTimeout(r.timer)
    const s = r.state
    if (host(r) < 0) {
      r.timer = setTimeout(() => rooms.delete(r.code), 600000).unref()
      return
    }
    if (s && s.phase !== 'over') {
      const time = now()
      if (r.window !== s.step) {
        r.window = s.step
        r.deadlines = r.users.map((u, i) => {
          if (!legal(s, i)) return 0
          if (u.bot) return time + (s.phase === 'play' ? 830 : 580)
          return time + (u.peer ? promptMs[s.phase] : 2600)
        })
      }
      const due = r.deadlines.map((t, i) => legal(s, i) ? t : Infinity)
      const next = Math.min(...due), i = due.indexOf(next)
      r.timer = setTimeout(() => {
        if (act(s, i, suggest(view(s, i), i))) update(r)
      }, Math.max(0, Math.ceil(next - time))).unref()
    }
    sync(r)
  }

  function leave(c, explicit) {
    const r = c.room
    if (!r) return
    c.room = null
    const i = r.users.findIndex(u => u.peer === c)
    if (i < 0) return
    r.users[i].peer = null
    if (!r.state) r.users.splice(i, 1)
    else if (r.deadlines[i]) r.deadlines[i] = Math.min(r.deadlines[i], now() + (explicit ? 900 : 8500))
    if (host(r) < 0 && (!r.state || explicit)) {
      clearTimeout(r.timer)
      rooms.delete(r.code)
    } else update(r)
  }

  wss.on('connection', c => {
    let count = 0, since = now()
    c.alive = true
    c.on('pong', () => { c.alive = true })
    c.on('error', () => c.terminate())
    c.on('close', () => leave(c, false))
    const fail = text => send(c, { type: 'error', text })
    c.on('message', (raw, binary) => {
      if (now() - since >= 1000) { count = 0; since = now() }
      if (binary || ++count > 30) return c.close(1008)
      let m
      try { m = JSON.parse(raw) } catch { return c.close(1007) }
      if (!m || typeof m.type !== 'string') return
      let r = c.room
      if (!r) {
        if (m.type === 'create') {
          if (rooms.size >= 10000) return fail('房间已满，请稍后再试')
          let n = randomInt(10000), code
          do { code = String(n++ % 10000).padStart(4, '0') } while (rooms.has(code))
          r = { code, users: [], state: null, opts: settings(m.opts), deadlines: [], round: 0 }
          rooms.set(code, r)
        } else if (m.type === 'join' || m.type === 'resume') {
          if (typeof m.code !== 'string' || !/^[0-9]{4}$/.test(m.code)) return fail('请输入四位数字房间码')
          r = rooms.get(m.code)
          if (!r) return fail('找不到房间，请核对房间码')
        } else return fail('请先进入房间')
        let user = r.users.find(u => !u.bot && u.token === m.token)
        if (!user) {
          if (m.type === 'resume') return fail('原席位已失效，请重新加入')
          if (r.state) return fail('对局已经开始，请等下一局')
          if (r.users.length >= 4) return fail('四个座位都坐满了')
          user = { name: cleanName(m.name) || '牌友' + (r.users.length + 1), token: randomBytes(24).toString('base64url') }
          r.users.push(user)
        }
        const previous = user.peer
        user.peer = c
        c.room = r
        previous?.close(4001)
        return update(r)
      }
      const seat = r.users.findIndex(u => u.peer === c)
      if (seat < 0) return
      if (m.type === 'leave') { leave(c, true); return c.close() }
      if (m.type === 'action') {
        if (!r.state || m.round !== r.round || m.step !== r.state.step ||
            !act(r.state, seat, m.move)) return fail('操作已过期，请按当前提示出牌')
        return update(r)
      }
      if (seat !== host(r)) return fail('仅房主可设置牌局')
      if (m.type === 'config' && !r.state) {
        r.opts = settings(m.opts)
        return sync(r)
      }
      if (m.type === 'again' && r.state?.phase === 'over') {
        r.users = r.users.filter(u => u.peer)
        r.state = null
        r.deadlines = []
        return update(r)
      }
      if (m.type === 'start' && !r.state) {
        while (r.users.length < 4) r.users.push({ name: botNames[r.users.length], bot: true })
        r.state = create({ ...r.opts, dealer: r.round++ % 4 }, () => randomInt(2 ** 32) / 2 ** 32)
        r.window = null
        return update(r)
      }
      fail('本局暂时不能执行此操作')
    })
  })

  const heartbeat = setInterval(() => {
    for (const c of wss.clients) {
      if (!c.alive) c.terminate()
      else { c.alive = false; c.ping() }
    }
  }, 15000).unref()
  server.once('close', () => {
    clearInterval(heartbeat)
    for (const r of rooms.values()) clearTimeout(r.timer)
    for (const c of wss.clients) { c.room = null; c.terminate() }
    rooms.clear()
    wss.close()
  })
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const server = createServer()
  mount(server)
  server.listen(Number(process.env.PORT || 8796), process.env.HOST || '0.0.0.0', () => console.log('Sichuan Mahjong ready'))
}

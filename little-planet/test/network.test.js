import assert from 'node:assert/strict';
import {once} from 'node:events';
import {readdir} from 'node:fs/promises';
import http from 'node:http';
import test from 'node:test';
import WebSocket from 'ws';
import {mount} from '../server.js';

async function roomServer(t) {
  const server = http.createServer();
  const clients = [];
  mount(server);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => {
    for (const ws of clients) ws.terminate();
    const closed = once(server, 'close');
    server.close();
    server.closeAllConnections();
    await closed;
  });
  const host = '127.0.0.1:' + server.address().port;
  async function connect() {
    const ws = new WebSocket('ws://' + host + '/ws', {origin: 'http://' + host});
    clients.push(ws);
    await once(ws, 'open');
    return {
      ws,
      send(type, body) { ws.send(JSON.stringify({type, ...body})); },
      next(type) {
        return new Promise((resolve, reject) => {
          const timer = setTimeout(() => {
            ws.off('message', receive);
            reject(new Error('Timed out waiting for ' + type));
          }, 2500);
          function receive(raw) {
            const data = JSON.parse(raw);
            if (data.type !== type) return;
            clearTimeout(timer);
            ws.off('message', receive);
            resolve(data);
          }
          ws.on('message', receive);
        });
      },
    };
  }
  return {host, connect};
}

test('two seats, shared pause, sanitized notes and token-based reconnection', async t => {
  const {connect} = await roomServer(t);
  const a = await connect(), b = await connect(), c = await connect();
  a.send('create');
  const lobby = await a.next('room');
  const {code} = lobby;
  assert.match(code, /^[A-Z2-9]{5}$/);
  assert.equal(lobby.seat, 0);
  assert.equal(lobby.started, false);
  b.send('join', {code});
  const [start, joined] = await Promise.all([a.next('room'), b.next('room')]);
  assert.equal(start.started, true);
  assert.deepEqual(start.online, [true, true]);
  assert.equal(joined.seat, 1);
  assert.ok(joined.token && joined.token !== lobby.token);
  c.send('join', {code});
  assert.ok((await c.next('error')).message);

  a.send('pause', {value: true});
  const paused = await Promise.all([a.next('room'), b.next('room')]);
  assert.ok(paused.every(m => m.paused));
  b.send('pause', {value: false});
  const resumed = await Promise.all([a.next('room'), b.next('room')]);
  assert.ok(resumed.every(m => !m.paused));
  a.send('note', {value: '  Hello\n伙伴' + 'x'.repeat(70)});
  assert.equal((await b.next('note')).value, 'Hello伙伴' + 'x'.repeat(41));

  b.ws.terminate();
  const offline = await a.next('room');
  assert.deepEqual(offline.online, [true, false]);
  c.send('join', {code, token: 'wrong'});
  assert.ok((await c.next('error')).message);
  c.send('join', {code, token: joined.token});
  const [online, restored] = await Promise.all([a.next('room'), c.next('room')]);
  assert.deepEqual(online.online, [true, true]);
  assert.deepEqual(online.state, offline.state);
  assert.equal(restored.seat, 1);
  assert.equal(restored.token, joined.token);
  c.send('note', {value: 'ok'});
  assert.equal((await a.next('note')).value, 'ok');
});

test('HTTP serves only public assets via GET and HEAD', async t => {
  const {host} = await roomServer(t);
  const files = await readdir(new URL('../public/', import.meta.url));
  const asset = '/' + files.find(f => f.endsWith('.js'));
  function request(path, method = 'GET') {
    return new Promise((resolve, reject) => {
      // Supply the raw path so the client does not normalize dot segments.
      const [hostname, port] = host.split(':');
      const req = http.request({hostname, port, path, method}, res => {
        res.resume();
        res.once('end', () => resolve(res));
      });
      req.once('error', reject);
      req.end();
    });
  }
  const js = await request(asset + '?v=1');
  assert.equal(js.statusCode, 200);
  assert.match(js.headers['content-type'], /javascript/);
  assert.equal(js.headers['x-content-type-options'], 'nosniff');
  assert.equal((await request(asset, 'HEAD')).statusCode, 200);
  assert.equal((await request(asset, 'POST')).statusCode, 404);
  for (const path of ['/server.js', '/../server.js', '/package.json', '/%2e%2e/server.js']) {
    assert.equal((await request(path)).statusCode, 404, path);
  }
});

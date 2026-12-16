import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {setTimeout as sleep} from 'node:timers/promises';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import WebSocket from 'ws';
import {mount} from '../server.js';

// Every fixture gets an ephemeral localhost port and its own database.
async function launch(folder){
  const server=createServer();
  const peers=new Set();
  mount(server,'/clouds/',folder);
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  const host='127.0.0.1:'+server.address().port;
  async function connect(){
    const ws=new WebSocket('ws://'+host+'/clouds/ws',{origin:'http://'+host});
    peers.add(ws);
    ws.once('close',()=>peers.delete(ws));
    await once(ws,'open');
    return {
      send(type,body={}){ws.send(JSON.stringify({type,...body}));},
      async drop(){
        const closed=once(ws,'close');
        ws.terminate();
        await closed;
      },
      next(type,accept=()=>true){
        return new Promise((resolve,reject)=>{
          function cleanup(){
            clearTimeout(timeout);
            ws.off('message',message);
            ws.off('close',closed);
          }
          function closed(){
            cleanup();reject(new Error('Unexpected close while waiting for '+type));
          }
          function message(data){
            const packet=JSON.parse(data);
            if(packet.type!==type||!accept(packet))return;
            cleanup();resolve(packet);
          }
          const timeout=setTimeout(()=>{
            cleanup();reject(new Error('No matching '+type+' packet'));
          },4000);
          ws.on('message',message);
          ws.on('close',closed);
        });
      },
    };
  }
  return {
    connect,
    request:(file,options)=>fetch('http://'+host+'/clouds/'+file,options),
    async stop(){
      for(const ws of peers)ws.terminate();
      const closed=once(server,'close');
      server.close();
      server.closeAllConnections();
      await closed;
      // mount() allows pending socket close events to flush before closing SQLite.
      if(folder!==':memory:')await sleep(550);
    },
  };
}

test('two players, seat reservation, rejoin and restore after reopening SQLite',async t=>{
  const data=await mkdtemp(join(tmpdir(),'ost-clouds-'));
  let srv=await launch(data);
  t.after(async()=>{
    await srv?.stop();
    await rm(data,{recursive:true,force:true});
  });
  const a=await srv.connect(),b=await srv.connect(),other=await srv.connect();
  a.send('create');
  const first=await a.next('room');
  const {code}=first;
  assert.match(code,/^[A-Z2-9]{5}$/);
  assert.equal(first.seat,0);
  assert.deepEqual(first.state.online,[true,false]);
  b.send('join',{code:code.toLowerCase()});
  const [both,mate]=await Promise.all([a.next('room'),b.next('room')]);
  assert.deepEqual(both.state.online,[true,true]);
  assert.equal(mate.seat,1);
  assert.notEqual(both.token,mate.token);
  assert.ok(!JSON.stringify(mate.state).includes(first.token));
  other.send('join',{code});
  assert.ok((await other.next('error')).message);

  b.send('note',{text:'  甲板集合  '});
  assert.equal((await a.next('note')).text,'甲板集合');
  b.send('move',{x:1,y:0,az:0});
  await a.next('frame',m=>m.state.players[1].x>mate.state.players[1].x+.08);
  b.send('move',{x:0,y:0,az:0});
  a.send('action',{a:'lamps'});
  const changed=await b.next('frame',m=>m.state.lamps!==first.state.lamps);
  const departure=a.next('room');
  await b.drop();
  assert.deepEqual((await departure).state.online,[true,false]);
  other.send('join',{code});
  assert.ok((await other.next('error')).message);
  other.send('join',{code,token:mate.token});
  const [again,guest]=await Promise.all([a.next('room'),other.next('room')]);
  assert.equal(guest.seat,1);
  assert.equal(guest.token,mate.token);
  assert.deepEqual(again.state.online,[true,true]);
  a.send('save');
  assert.ok((await a.next('saved')).saved>0);
  await srv.stop();
  srv=null;

  // Rebuild all in-memory room state and load progress with the second key first.
  srv=await launch(data);
  const c=await srv.connect(),d=await srv.connect();
  c.send('resume',{token:'not-a-world'});
  assert.ok((await c.next('error')).message);
  c.send('resume',{token:mate.token});
  const recovered=await c.next('room');
  assert.equal(recovered.seat,1);
  assert.deepEqual(recovered.state.online,[false,true]);
  assert.equal(recovered.state.lamps,changed.state.lamps);
  assert.ok(recovered.state.time>=changed.state.time);
  d.send('resume',{token:first.token});
  const owner=await d.next('room');
  assert.equal(owner.code,recovered.code);
  assert.equal(owner.seat,0);
  assert.deepEqual(owner.state.online,[true,true]);
});

test('subpath serves public scripts and exact audio ranges, excluding private files',async t=>{
  const srv=await launch(':memory:');
  t.after(()=>srv.stop());
  const {request}=srv;
  for(const file of ['server.js','test/server.test.js','worlds.sqlite','package.json','%2e%2e%2fserver.js']){
    const r=await request(file);
    assert.equal(r.status,404,file);
  }
  assert.equal((await request('sound.js',{method:'POST'})).status,404);
  const js=await request('sound.js?v=1');
  assert.equal(js.status,200);
  assert.match(js.headers.get('Content-Type'),/javascript/);
  assert.match(await js.text(),/createSound/);
  const cached=await request('sound.js',{headers:{'If-None-Match':js.headers.get('ETag')}});
  assert.equal(cached.status,304);
  const bytes=await readFile(new URL('../public/title.mp3',import.meta.url));
  const head=await request('title.mp3',{method:'HEAD'});
  assert.equal(head.status,200);
  assert.equal(head.headers.get('Content-Type'),'audio/mpeg');
  assert.equal(head.headers.get('Accept-Ranges'),'bytes');
  assert.equal(Number(head.headers.get('Content-Length')),bytes.length);
  assert.equal((await head.arrayBuffer()).byteLength,0);
  for(const [start,stop] of [[0,23],[248,1023],[bytes.length-32,'']]){
    const r=await request('title.mp3',{headers:{Range:'bytes='+start+'-'+stop}});
    const end=stop||bytes.length-1;
    assert.equal(r.status,206);
    assert.equal(r.headers.get('Content-Range'),'bytes '+start+'-'+end+'/'+bytes.length);
    assert.deepEqual(Buffer.from(await r.arrayBuffer()),bytes.subarray(start,end+1));
  }
  const invalid=await request('title.mp3',{headers:{Range:'bytes='+bytes.length+'-'}});
  assert.equal(invalid.status,416);
  assert.equal(invalid.headers.get('Content-Range'),'bytes */'+bytes.length);
});

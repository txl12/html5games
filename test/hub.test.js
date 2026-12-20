import assert from 'node:assert/strict';
import {once} from 'node:events';
import test from 'node:test';
import WebSocket from 'ws';
import {createHub} from '../hub.js';

test('all nine covers, game entrypoints, invitation redirects and room connections work',async t=>{
  const s=createHub({dataDir:':memory:'});
  s.listen(0,'127.0.0.1');
  await once(s,'listening');
  const host='127.0.0.1:'+s.address().port;
  const get=(name,opts)=>fetch('http://'+host+'/'+name,opts);
  t.after(()=>{s.closeAllConnections();s.close();});
  const lobby=await (await get('')).text();
  for(const id of ['mahjong','bay','clouds','timelines','tethered','deep','island','museum','planet']){
    assert.ok(lobby.includes('href="/'+id+'/"'));
    const cover=await get(id+'.jpg');
    assert.equal(cover.status,200);
    assert.ok((await cover.arrayBuffer()).byteLength>8192);
    const jump=await get(id+'?room=0123',{redirect:'manual'});
    assert.equal(jump.headers.get('location'),'/'+id+'/?room=0123');
    assert.equal((await get(id+'/')).status,200);
    assert.equal((await get(id+'/main.js')).status,200);
    assert.equal((await get(id+'/server.js')).status,404);
    const ws=new WebSocket('ws://'+host+'/'+id+'/ws',{origin:'http://'+host});
    await once(ws,'open');
    try{
      for(const code of ['A123','123','01234',1234]){
        ws.send(JSON.stringify({type:'join',code}));
        const [reply]=await once(ws,'message');
        assert.equal(JSON.parse(reply).type,'error',id+' rejects '+JSON.stringify(code));
      }
      ws.send(JSON.stringify({type:'create'}));
      const [data]=await once(ws,'message');
      const msg=JSON.parse(data);
      assert.equal(msg.type,'room');
      assert.match(msg.code,/^[0-9]{4}$/);
    }finally{ws.terminate();await once(ws,'close');}
  }
});

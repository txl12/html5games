import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {randomInt, randomUUID} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {WebSocketServer} from 'ws';
import * as game from './game.js';

const types={html:'text/html',css:'text/css',js:'text/javascript',svg:'image/svg+xml',txt:'text/plain',webp:'image/webp',woff2:'font/woff2'};
export function mount(server, base='/') {
  const rooms=new Map();
  const ws=new WebSocketServer({noServer:true,maxPayload:1024,perMessageDeflate:false});
  server.on('request',async(req,res)=>{
    let path=req.url.split('?')[0];
    if(!path.startsWith(base)) return;
    const file=path.slice(base.length)||'index.html';
    const type=types[file.split('.').pop()];
    if(!type||!/^[-a-zA-Z0-9_.]+$/.test(file)||!['GET','HEAD'].includes(req.method))return res.writeHead(404).end();
    try{
      const data=await readFile(new URL('./public/'+file,import.meta.url));
      res.writeHead(200,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-cache','X-Content-Type-Options':'nosniff',
        'Content-Security-Policy':"default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' ws: wss:; frame-ancestors 'none'"});
      res.end(data);
    }catch{res.writeHead(404).end();}
  });
  server.on('upgrade',(req,socket,head)=>{
    if(!req.url.startsWith(base))return;
    if(req.url!==base+'ws'||ws.clients.size>=128||req.headers.origin&&!['http://'+req.headers.host,'https://'+req.headers.host].includes(req.headers.origin))return socket.destroy();
    ws.handleUpgrade(req,socket,head,c=>ws.emit('connection',c,req));
  });
  function emit(c,data){
    if(c?.readyState!==1)return;
    if(c.bufferedAmount>150000)return c.terminate();
    c.send(JSON.stringify(data));
  }
  const active=r=>r.started&&!r.paused&&r.peers.every(p=>p?.c);
  function sync(r){
    r.peers.forEach((p,i)=>{
      if(!p?.c)return;
      emit(p.c,{type:'room',code:r.code,token:p.token,seat:i,started:r.started,paused:r.paused,
        online:r.peers.map(q=>!!q?.c),state:game.view(r.state,i)});
    });
  }
  function frame(r){
    r.peers.forEach((p,i)=>emit(p?.c,{type:'frame',state:game.view(r.state,i)}));
  }
  function neutral(r){r.peers.forEach((p,i)=>{if(p)game.clear(r.state,i);});}
  function leave(r,p){
    if(!r||p.c)return;
    r.peers[r.peers.indexOf(p)]=null;
    if(!r.peers.some(Boolean))rooms.delete(r.code);
    else sync(r);
  }
  ws.on('connection',c=>{
    let r,p,windowStart=Date.now(),count=0;
    const fail=message=>emit(c,{type:'error',message});
    c.alive=true;
    c.on('pong',()=>c.alive=true);
    c.on('error',()=>c.terminate());
    c.on('close',()=>{
      if(!r||p.c!==c)return;
      p.c=null; neutral(r);sync(r);
      if(c.leaving||!r.started)leave(r,p);
      else p.timer=setTimeout(()=>leave(r,p),90000).unref();
    });
    c.on('message',(raw,binary)=>{
      if(Date.now()-windowStart>1000){count=0;windowStart=Date.now();}
      if(binary||++count>90)return c.close(1008);
      let m;
      try{m=JSON.parse(raw);}catch{return c.close(1007);}
      if(!m||typeof m.type!=='string')return;
      if(!r){
        let target;
        if(m.type==='create'){
          if(rooms.size>=10000)return fail('房间已满，请稍后再试');
          let n=randomInt(10000),code;
          do{code=String(n++%10000).padStart(4,'0');}while(rooms.has(code));
          target={code,peers:[null,null],state:game.restore(m.save)??game.make(),started:false,paused:false};
          rooms.set(code,target);
        }else if(m.type==='join'){
          if(typeof m.code!=='string'||!/^[0-9]{4}$/.test(m.code))return fail('请输入四位数字房间码');
          target=rooms.get(m.code);
          if(!target)return fail('房间不存在，请核对房间码');
        }else return;
        let seat=target.peers.findIndex(q=>q&&q.token===m.token);
        if(seat<0)seat=target.peers.indexOf(null);
        if(seat<0)return fail('房间已满，断线席位保留 90 秒');
        r=target;
        p=r.peers[seat]??={token:randomUUID()};
        clearTimeout(p.timer);
        const old=p.c;p.c=c;old?.close(4001);
        if(r.peers.every(q=>q?.c))r.started=true;
        return sync(r);
      }
      if(p.c!==c)return;
      const seat=r.peers.indexOf(p);
      if(m.type==='leave'){c.leaving=true;return c.close();}
      if(!r.started)return;
      if(m.type==='again'&&r.state.won){
        r.state=game.make();r.paused=false;return sync(r);
      }
      if(m.type==='pause'&&!r.state.won){
        r.paused=!!m.value;neutral(r);return sync(r);
      }
      if(!active(r)||r.state.won)return;
      if(m.type==='action'&&game.input(r.state,seat,m.value))frame(r);
      if(m.type==='note'&&typeof m.value==='string'){
        const note=m.value.trim().replace(/[\x00-\x1f]/g,'').slice(0,48);
        if(note&&Date.now()-(p.lastNote||0)>350){p.lastNote=Date.now();emit(r.peers[1-seat]?.c,{type:'note',value:note});}
      }
    });
  });
  const heartbeat=setInterval(()=>{
    for(const c of ws.clients){if(!c.alive)c.terminate();else{c.alive=false;c.ping();}}
  },12000);
  let timer;
  if(game.tick){
    let last=performance.now(),acc=0,t=0;
    timer=setInterval(()=>{
      const now=performance.now();
      acc+=Math.min(now-last,100);last=now;
      while(acc>=1000/60){
        acc-=1000/60;t++;
        for(const r of rooms.values())if(active(r)&&!r.state.won){
          game.tick(r.state);
          if(t%2===0||r.state.won)frame(r);
        }
      }
    },8);
  }
  server.once('close',()=>{clearInterval(heartbeat);clearInterval(timer);for(const c of ws.clients)c.terminate();ws.close();});
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const server=http.createServer();
  mount(server);
  const port=Number(process.env.PORT||game.port);
  server.listen(port,process.env.HOST||'0.0.0.0',()=>console.log('Listening on port '+port));
}

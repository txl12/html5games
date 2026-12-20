import {createServer} from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {mkdirSync,createReadStream} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {randomBytes,randomInt} from 'node:crypto';
import {createRequire} from 'node:module';
import {WebSocketServer} from 'ws';
import {create,apply,actor,botMove,hydrate} from './public/rules.js';
import {options,lineup,nameOf,pickModel,validModel,timeForRoll,timeForBot} from './public/table.js';

const root=fileURLToPath(new URL('./public',import.meta.url));
const mime={html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',css:'text/css; charset=utf-8',svg:'image/svg+xml',mp3:'audio/mpeg',png:'image/png',jpg:'image/jpeg',webp:'image/webp',txt:'text/plain',woff2:'font/woff2'};
async function serve(req,res,base){
 const path=req.url.split('?')[0];if(!path.startsWith(base))return;
 const name=path.slice(base.length)||'index.html',ext=name.split('.').pop();
 if(!/^[-a-zA-Z0-9_.]+$/.test(name)||!Object.hasOwn(mime,ext)||!['GET','HEAD'].includes(req.method))return res.writeHead(404).end();
 const file=join(root,name);
 try{
  const {size,mtimeMs}=await stat(file);
  const tag='"'+size+'-'+Math.floor(mtimeMs)+'"';
  const h={'Content-Type':mime[ext],'X-Content-Type-Options':'nosniff','Cache-Control':'no-cache',ETag:tag,
   'Content-Security-Policy':"default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self' ws: wss:; frame-ancestors 'none'"};
  if(req.headers['if-none-match']===tag&&!req.headers.range)return res.writeHead(304,h).end();
  if(ext==='mp3'){
   const range=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range||'');
   const start=range?Number(range[1]):0,end=range?.[2]?Math.min(Number(range[2]),size-1):size-1;
   if(start>end)return res.writeHead(416,{'Content-Range':'bytes */'+size}).end();
   if(range)h['Content-Range']='bytes '+start+'-'+end+'/'+size;
   res.writeHead(range?206:200,{...h,'Accept-Ranges':'bytes','Content-Length':end-start+1});
   if(req.method==='HEAD')return res.end();
   const stream=createReadStream(file,{start,end});
   stream.on('error',()=>res.destroy());res.on('close',()=>stream.destroy());stream.pipe(res);return;
  }
  const bytes=await readFile(file);res.writeHead(200,{...h,'Content-Length':bytes.length});res.end(bytes);
 }catch{res.writeHead(404).end();}
}

const key=()=>randomBytes(24).toString('base64url');
// Monotonic deadlines live only in memory. SQLite stores intervals, so a
// clock adjustment or an empty room cannot spend any of the next session.
const now=()=>Math.floor(performance.now());
const closingMs=12000;
function updateClock(r,t=now()){
 const s=r.state;
 if(s?.timed&&s.phase!=='over'&&r.deadline!=null)s.remainingMs=Math.max(0,r.deadline-t);
}
function disk(folder){
 const {DatabaseSync}=createRequire(import.meta.url)('node:sqlite');
 if(folder!==':memory:')mkdirSync(folder,{recursive:true,mode:0o700});
 const db=new DatabaseSync(folder===':memory:'?folder:join(folder,'bay.sqlite'));
 db.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=2500; CREATE TABLE IF NOT EXISTS matches(code TEXT PRIMARY KEY,at INTEGER,body TEXT)');
 const del=db.prepare('DELETE FROM matches WHERE at<?');
 const up=db.prepare('INSERT OR REPLACE INTO matches VALUES(?,?,?)'),get=db.prepare('SELECT body FROM matches WHERE code=?');
 const cutoff=()=>Date.now()-7*86400000;
 const exists=db.prepare('SELECT 1 FROM matches WHERE code=?');
 const alias=db.prepare("SELECT code FROM matches WHERE json_extract(body,'$.legacy')=?");
 const rename=db.prepare("UPDATE matches SET code=?, body=json_set(body,'$.code',?,'$.legacy',?) WHERE code=?");
 del.run(cutoff());
 return {save(r){
   const closingLeft=r.finalUntil==null?undefined:Math.max(0,r.finalUntil-now());
   up.run(r.code,Date.now(),JSON.stringify({code:r.code,legacy:r.legacy,names:r.names,models:r.models,keys:r.keys,config:r.config,state:r.state,rev:r.rev,closingLeft}));
  },
  has(c){return !!exists.get(c);},
  current(old){return alias.get(old)?.code??old;},
  migrate(old,c){rename.run(c,c,old,old);},
  load(c){const row=get.get(c);return row?JSON.parse(row.body):null;},tidy(){del.run(cutoff());},close(){db.close();}};
}
export function mount(server,base='/',folder=process.env.BAY_DATA_DIR||process.env.STATE_DIRECTORY||join(process.cwd(),'bay-data')){
 const rooms=new Map(),wss=new WebSocketServer({noServer:true,maxPayload:1024,perMessageDeflate:false});
 let db,closed=false;
 const data=()=>db??=disk(folder);
 // Saved matches reserve their code even while everyone is offline.
 function allocate(){
  const start=randomInt(10000);
  for(let offset=0;offset<10000;offset++){
   const code=String((start+offset)%10000).padStart(4,'0');
   if(!rooms.has(code)&&!data().has(code))return code;
  }
 }
 server.on('request',(req,res)=>serve(req,res,base));
 server.on('upgrade',(req,socket,head)=>{
  if(!req.url.startsWith(base))return;
  const origin=req.headers.origin;
  if(req.url!==base+'ws'||wss.clients.size>=240||origin&&!['https://'+req.headers.host,'http://'+req.headers.host].includes(origin))return socket.destroy();
  wss.handleUpgrade(req,socket,head,c=>wss.emit('connection',c));
 });
 function send(c,m){
  if(c?.readyState!==1)return;
  if(c.bufferedAmount>300000)return c.terminate();
  c.send(JSON.stringify(m));
 }
 const emit=(r,m)=>r.peers.forEach(c=>send(c,m));
 function save(r){
  if(!r.state||closed)return;
  updateClock(r);
  try{data().save(r);}catch(e){console.error('Bay save',e.message);emit(r,{type:'alert',text:'存档写入失败，请暂时不要退出'});}
 }
 const online=r=>r.peers.map(c=>!!c);
 function sync(r){
  const t=now();updateClock(r,t);
  const state=r.state?{...r.state}:null;
  if(state){delete state._rng;delete state._deck;}
  r.peers.forEach((c,i)=>send(c,{type:'room',code:r.code,seat:i,token:r.keys[i],names:r.names,models:r.models,online:online(r),host:r.peers.findIndex(Boolean),
   config:r.config,state,rev:r.rev,delay:Math.max(0,r.ready-t),timeout:Math.max(0,r.until-t),last:r.last}));
  if(r.finalUntil!=null&&!r.announced&&state?.phase!=='over'){
   r.announced=true;
   emit(r,{type:'alert',text:'20 分钟已到，完成本轮后结算。每位最多 12 秒收尾，超时由机器人代打。'});
  }
 }
 function schedule(r,delay=0,grace=0){
  clearTimeout(r.timer);r.timer=null;
  const s=r.state,t=now();r.ready=t+delay;r.until=0;
  if(!s||s.phase==='over'||!r.peers.some(Boolean))return;
  const i=actor(s),bot=s.players[i]?.bot;
  let wait=bot?Math.ceil(timeForBot(s.phase,r.last)/r.config.speed):!r.peers[i]?3200+grace:s.phase==='trade'?25000:65000;
  if(s.timed){
   r.deadline??=t+s.remainingMs;
   updateClock(r,t);
   if(s.remainingMs===0){
    // The entire remaining turn shares a budget. Items, offers, resuming
    // the same seat and bot subactions must not restart its allowance.
    if(r.finalTurn!==s.turn){
     r.finalTurn=s.turn;
     r.finalUntil=r.ready+(r.closingLeft??closingMs);
     delete r.closingLeft;
    }
    if(!bot)wait=Math.min(!r.peers[i]?1500:s.phase==='trade'?5000:closingMs,
      Math.max(r.last?.auto?420:0,r.finalUntil-r.ready));
   }else if(s.remainingMs<=delay+wait){
    // Expiry takes precedence over a longer idle timer. Preserve any dice
    // animation that is still running and sync even if rev has not changed.
    r.until=Math.min(r.ready+wait,r.deadline+closingMs);
    r.timer=setTimeout(()=>{
     if(closed||!r.peers.some(Boolean))return;
     schedule(r,Math.max(0,r.ready-now()));save(r);sync(r);
    },s.remainingMs);
    return;
   }
  }
  r.until=r.ready+wait;
  r.timer=setTimeout(()=>{
   if(closed||!r.peers.some(Boolean))return;
   const move=botMove(s);
   if(move)play(r,i,move,true);
  },wait+delay);
 }
 function seatChanged(r,grace=0){
  // Once a seat has run out of time, keep its pending automatic action.
  // A reconnect loop must not repeatedly defer the bot's short pacing delay.
  const t=now();
  if(r.timer&&r.finalUntil!=null&&t>=r.finalUntil&&r.peers.some(Boolean))return;
  schedule(r,Math.max(0,r.ready-t),grace);
 }
 function play(r,i,m,auto=false){
  const s=r.state,t=now();
  if(!s||s.phase==='over'||actor(s)!==i)return false;
  if(!auto&&(m.rev!==r.rev||t<r.ready-80||(r.finalUntil!=null&&t>=r.finalUntil)))return false;
  updateClock(r,t);
  if(!apply(s,i,{a:m.a,k:m.k,target:m.target}))return false;
  r.last={a:m.a,k:m.k,i,auto,...(m.a==='item'&&m.k>=6?{target:m.target}:{})};r.rev++;
  schedule(r,m.a==='roll'?Math.ceil(timeForRoll(s)/r.config.speed):0);
  save(r);sync(r);return true;
 }
 function leave(c,explicit){
  const r=c.room;if(!r||closed)return;
  const i=r.peers.indexOf(c);if(i<0)return;
  c.room=null;r.peers[i]=null;
  if(!r.state){
   for(const list of [r.names,r.keys,r.peers,r.models])list.splice(i,1);
  }else if(!r.peers.some(Boolean)||actor(r.state)===i){
   seatChanged(r,explicit?0:7000);
  }
  if(!r.peers.some(Boolean)){clearTimeout(r.timer);save(r);rooms.delete(r.code);}
  else sync(r);
 }
 wss.on('connection',c=>{
  let at=0,count=0,lastChat=0;
  c.alive=true;c.on('pong',()=>c.alive=true);c.on('error',()=>c.terminate());c.on('close',()=>leave(c,false));
  const fail=text=>send(c,{type:'error',text});
  c.on('message',(raw,bin)=>{
   if(Date.now()-at>1000){at=Date.now();count=0;}
   if(bin||++count>32)return c.close(1008);
   let m;try{m=JSON.parse(raw);}catch{return c.close(1007);}
   if(!m||typeof m.type!=='string')return;
   let r=c.room;
   if(!r){
    try{
     if(m.type==='create'){
      const id=allocate();if(!id)return fail('房间已满，请稍后再试');
      r={code:id,names:[],models:[],keys:[],peers:[],config:options(m.config),state:null,rev:0,ready:0,until:0};
     }else if(['join','resume'].includes(m.type)&&typeof m.code==='string'){
      // Old private resume tickets still work, but never accept a legacy invitation.
      const legacy=m.type==='resume'&&typeof m.token==='string'&&/^[A-Z2-9]{5}$/.test(m.code);
      if(!legacy&&!/^[0-9]{4}$/.test(m.code))return fail('请输入四位数字房间码');
      const id=legacy?data().current(m.code):m.code;
      r=rooms.get(id);
      if(!r&&typeof m.token==='string'){
       r=data().load(id);
       if(r)Object.assign(r,{state:hydrate(r.state),models:r.models??r.names.map((_,i)=>r.state?.players[i]?.model??i),peers:r.names.map(()=>null),ready:0,until:0});
      }
      if(!r)return fail('找不到房间，请检查房间码或重新开局');
      if(legacy&&id===m.code){
       if(!r.keys.includes(m.token))return fail('本机没有这个席位，请重新加入');
       const fresh=allocate();if(!fresh)return fail('房间已满，请稍后再试');
       data().migrate(id,fresh);r.legacy=id;r.code=fresh;
      }
     }else return fail('请检查房间码');
     let i=r.keys.indexOf(m.token);
     if(i<0){
      if(m.type==='resume')return fail('本机没有这个席位，请重新加入');
      if(r.state)return fail('比赛已开始，新玩家请等待下一局');
      if(r.names.length>=6)return fail('六个席位都有人了');
      const model=pickModel(r.models,m.model);
      r.models.push(model);
      i=r.names.length;r.names.push(nameOf(m.name,r.config.edition===3?model:i));r.keys.push(key());r.peers.push(null);
      r.config=options(r.config,r.names.length);
     }
     const old=r.peers[i];c.room=r;r.peers[i]=c;rooms.set(r.code,r);old?.close(4001);
     if(r.state&&(!r.timer||(!old&&actor(r.state)===i)))seatChanged(r);
     sync(r);return;
    }catch(e){console.error(e.message);return fail('联机服务暂不可用，请先玩本机模式');}
   }
   const i=r.peers.indexOf(c);
   if(i<0)return;
   const host=r.peers.findIndex(Boolean);
   if(m.type==='leave'){leave(c,true);return c.close();}
   if(m.type==='chat'&&typeof m.text==='string'&&Date.now()-lastChat>650){
    lastChat=Date.now();const text=m.text.trim().slice(0,60);
    if(text)emit(r,{type:'chat',i,text});return;
   }
   if(m.type==='action'){
    if(!play(r,i,m))fail('现在不能执行这项操作');
    return;
   }
   if(m.type==='model'&&!r.state){
    if(!validModel(m.model))return fail('请选择已有角色');
    if(r.models.some((v,j)=>j!==i&&v===m.model))return fail('这个角色已有玩家选择');
    if(r.names[i]===nameOf('',r.models[i]))r.names[i]=nameOf('',m.model);
    r.models[i]=m.model;return sync(r);
   }
   if(i!==host)return fail('只有房主可以设置比赛');
   if(!r.state&&['start','config'].includes(m.type)){
    r.config=options(m.config||r.config,r.names.length);
    if(m.type==='start'){
     r.state=create(lineup(r.names,r.config,r.models),{...r.config,seed:randomInt(1,2147483647)});
     r.rev++;r.last=null;schedule(r);save(r);
    }
    return sync(r);
   }
   if(m.type==='again'&&r.state?.phase==='over'){
    const connected=r.peers.flatMap((v,j)=>v?[j]:[]);
    for(const f of ['peers','keys','names','models'])r[f]=connected.map(j=>r[f][j]);
    delete r.deadline;delete r.finalUntil;delete r.finalTurn;delete r.closingLeft;delete r.announced;
    r.state=null;r.rev++;r.last=null;r.config=options(r.config,r.names.length);sync(r);
   }
  });
 });
 const ping=setInterval(()=>{for(const c of wss.clients){if(!c.alive)c.terminate();else{c.alive=false;c.ping();}}},18000);
 const tidy=setInterval(()=>{try{db?.tidy();}catch(e){console.error(e.message);}},3600000);
 const checkpoint=setInterval(()=>{
  for(const r of rooms.values())if(r.state?.timed&&r.state.phase!=='over')save(r);
 },5000);
 function flush(){for(const r of rooms.values())save(r);}
 server.on('close',()=>{
  flush();closed=true;clearInterval(ping);clearInterval(tidy);clearInterval(checkpoint);
  for(const r of rooms.values())clearTimeout(r.timer);
  for(const c of wss.clients)c.terminate();
  rooms.clear();wss.close();db?.close();
 });
 return flush;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const server=createServer(),flush=mount(server);
 for(const sig of ['SIGINT','SIGTERM'])process.once(sig,()=>{flush();process.exit(0);});
 server.listen(Number(process.env.PORT||8795),process.env.HOST||'0.0.0.0',()=>console.log('Fortune Bay ready'));
}

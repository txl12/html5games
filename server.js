import {createServer} from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {createReadStream,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {randomBytes,randomInt} from 'node:crypto';
import {createRequire} from 'node:module';
import {WebSocketServer} from 'ws';
import {create,restore,action,tick,neutral,clamp} from './public/voyage.js';
import {jobAction,observeJobs} from './public/contracts.js';

const root=fileURLToPath(new URL('./public',import.meta.url));
const mime={html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',css:'text/css; charset=utf-8',svg:'image/svg+xml',mp3:'audio/mpeg',ogg:'audio/ogg',png:'image/png',jpg:'image/jpeg',webp:'image/webp',txt:'text/plain',woff2:'font/woff2'};
const key=()=>randomBytes(22).toString('base64url');
const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function database(folder){
 const {DatabaseSync}=createRequire(import.meta.url)('node:sqlite');
 if(folder!==':memory:')mkdirSync(folder,{recursive:true,mode:0o700});
 const db=new DatabaseSync(folder===':memory:'?folder:join(folder,'worlds.sqlite'));
 db.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=2500; CREATE TABLE IF NOT EXISTS worlds(id TEXT PRIMARY KEY, captain TEXT UNIQUE, mate TEXT UNIQUE, updated INTEGER, payload TEXT)');
 const up=db.prepare('INSERT INTO worlds VALUES (?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET updated=excluded.updated, payload=excluded.payload,captain=excluded.captain,mate=excluded.mate');
 const get=db.prepare('SELECT * FROM worlds WHERE captain=? OR mate=?');
 return {save(r){up.run(r.id,...r.keys,Date.now(),JSON.stringify(r.s));},get(t){return get.get(t,t);},close(){db.close();}};
}
async function asset(req,res,base){
 const path=req.url.split('?')[0];
 if(!path.startsWith(base))return;
 const file=path.slice(base.length)||'index.html';
 const type=mime[file.split('.').pop()];
 if(!type||!/^[-a-zA-Z0-9_.]+$/.test(file)||!['GET','HEAD'].includes(req.method))return res.writeHead(404).end();
 const target=join(root,file);
 try{
  const {size,mtimeMs}=await stat(target);
  const etag='"'+size+'-'+Math.trunc(mtimeMs)+'"';
  const headers={'Content-Type':type,'X-Content-Type-Options':'nosniff','Cache-Control':'no-cache',ETag:etag,
   'Content-Security-Policy':"default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; connect-src 'self' ws: wss:; media-src 'self' blob:; frame-ancestors 'none'"};
  if(req.headers['if-none-match']===etag&&!req.headers.range)return res.writeHead(304,headers).end();
  if(type.startsWith('audio/')){
   const range=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range||'');
   const start=range?Number(range[1]):0,end=range?.[2]?Math.min(Number(range[2]),size-1):size-1;
   if(start>end)return res.writeHead(416,{'Content-Range':'bytes */'+size}).end();
   if(range)headers['Content-Range']='bytes '+start+'-'+end+'/'+size;
   res.writeHead(range?206:200,{...headers,'Accept-Ranges':'bytes','Content-Length':end-start+1});
   if(req.method==='HEAD')return res.end();
   const stream=createReadStream(target,{start,end});
   stream.on('error',()=>res.destroy());res.on('close',()=>stream.destroy());stream.pipe(res);return;
  }
  const content=await readFile(target);
  res.writeHead(200,{...headers,'Content-Length':content.length});res.end(content);
 }catch{res.writeHead(404).end();}
}
export function mount(server,base='/',folder=process.env.CLOUDS_DATA_DIR||process.env.STATE_DIRECTORY||join(process.cwd(),'cloud-data')){
 const rooms=new Map(),active=new Map();
 const ws=new WebSocketServer({noServer:true,maxPayload:1024,perMessageDeflate:false});
 let db;
 function saves(){return db??=database(folder);}
 server.on('request',(req,res)=>asset(req,res,base));
 server.on('upgrade',(req,socket,head)=>{
  if(!req.url.startsWith(base))return;
  const origin=req.headers.origin;
  if(req.url!==base+'ws'||ws.clients.size>=128||origin&&!['https://'+req.headers.host,'http://'+req.headers.host].includes(origin))return socket.destroy();
  ws.handleUpgrade(req,socket,head,c=>ws.emit('connection',c));
 });
 function send(c,data){
  if(c?.readyState!==1)return;
  if(c.bufferedAmount>250000)return c.terminate();
  c.send(JSON.stringify(data,(k,v)=>typeof v==='number'?Math.round(v*1000)/1000:v));
 }
 function save(r){
  try{saves().save(r);r.saved=Date.now();return true;}
  catch(e){console.error('Save failed',e.message);for(const c of r.peers)send(c,{type:'warning',message:'存档写入失败，请先别关闭页面'});return false;}
 }
 function room(row){
  let code;
  do{code=Array.from({length:5},()=>alphabet[randomInt(alphabet.length)]).join('');}while(rooms.has(code));
  const r={code,keys:row?[row.captain,row.mate]:[key(),key()],id:row?.id||key(),peers:[null,null],
   inputs:[neutral(),neutral()],expiry:[0,0],s:row?restore(JSON.parse(row.payload)):create(),saved:row?.updated||0};
  observeJobs(r.s);rooms.set(code,r);active.set(r.id,r);return r;
 }
 function sync(r){
  for(let i=0;i<2;i++)send(r.peers[i],{type:'room',code:r.code,seat:i,token:r.keys[i],state:r.s,saved:r.saved});
 }
 ws.on('connection',c=>{
  let r,i,at=Date.now(),count=0,note=0;
  const fail=message=>send(c,{type:'error',message});
  c.alive=true;c.on('pong',()=>c.alive=true);c.on('error',()=>c.terminate());
  c.on('close',()=>{
   if(!r||r.peers[i]!==c)return;
   r.peers[i]=null;r.inputs[i]=neutral();r.s.online[i]=false;
   r.expiry[i]=c.left?0:Date.now()+90000;
   save(r);
   if(r.peers.some(Boolean))sync(r);
   else{rooms.delete(r.code);active.delete(r.id);}
  });
  c.on('message',(raw,bin)=>{
   if(Date.now()-at>1000){count=0;at=Date.now();}
   if(bin||++count>85)return c.close(1008);
   let m;try{m=JSON.parse(raw);}catch{return c.close(1007);}
   if(!m||typeof m.type!=='string')return;
   if(!r){
    try{
     if(m.type==='create'){
      saves();r=room();i=0;
     }else if(m.type==='resume'&&typeof m.token==='string'){
      const row=saves().get(m.token);
      if(!row)return fail('未找到这个航程，检查存档密钥或新建旅程');
      const match=active.get(row.id)||room(row);
      const seat=match.keys.indexOf(m.token);
      if(seat<0)return fail('座位已变更，请使用房间码加入');
      i=seat;r=match;
     }else if(m.type==='join'&&typeof m.code==='string'){
      const match=rooms.get(m.code.toUpperCase());
      if(!match)return fail('房间不存在，请先由一人继续旅程并分享当前房间码');
      const seat=match.keys.indexOf(m.token);
      i=seat>=0?seat:match.peers.findIndex((p,j)=>!p&&Date.now()>match.expiry[j]);
      if(i<0)return fail('房间已满，掉线后席位保留 90 秒');
      r=match;
      if(seat<0)r.keys[i]=key();
     }else return fail('请选择进入方式');
    }catch(e){console.error(e.message);return fail('存档服务暂不可用，请稍后重试');}
    const other=r.peers[i];r.peers[i]=c;other?.close(4001);
    r.s.online[i]=true;r.inputs[i]=neutral();r.expiry[i]=0;
    if(r.s.ship.pilot!==i&&!r.s.online[r.s.ship.pilot]&&r.s.players[i].land<0&&r.s.ship.docked===-1)action(r.s,i,{a:'helm'});
    save(r);sync(r);return;
   }
   if(r.peers[i]!==c)return;
   if(m.type==='leave'){c.left=true;return c.close();}
   if(m.type==='save'){
    if(Date.now()-(c.lastSave||0)<400)return;
    c.lastSave=Date.now();
    if(save(r))send(c,{type:'saved',saved:r.saved});
    return;
   }
   if(m.type==='move'){
    const num=(v,limit=1)=>Number.isFinite(v)?clamp(v,-limit,limit):0;
    r.inputs[i]={x:num(m.x),y:num(m.y),up:num(m.up),az:num(m.az,30),boost:m.boost===true,at:Date.now()};
   }else if(m.type==='action'){
    if(m.a==='job'){
     const message=jobAction(r.s,i,m);
     for(const peer of r.peers)send(peer,{type:'warning',message});
    }else action(r.s,i,m);
    observeJobs(r.s);
    if(r.s.players[i].doing!==-1)r.inputs[i]=neutral();
   }else if(m.type==='note'&&typeof m.text==='string'&&Date.now()-note>400){
    note=Date.now();send(r.peers[1-i],{type:'note',text:m.text.trim().slice(0,64)});
   }
  });
 });
 let last=performance.now(),bank=0,frame=0;
 const timer=setInterval(()=>{
  const now=performance.now();bank+=Math.min(150,now-last);last=now;
  if(!rooms.size){bank=0;return;}
  while(bank>=1000/30){
   bank-=1000/30;frame++;
   for(const r of rooms.values()){
    for(let i=0;i<2;i++)if(Date.now()-r.inputs[i].at>1200)r.inputs[i]=neutral();
    tick(r.s,r.inputs);
    if(frame%30===0)observeJobs(r.s);
    if(frame%2===0)for(const c of r.peers)send(c,{type:'frame',state:r.s,saved:r.saved});
   }
  }
 },12);
 const autoSave=setInterval(()=>{for(const r of rooms.values())save(r);},8000);
 const heartbeat=setInterval(()=>{for(const c of ws.clients){if(!c.alive)c.terminate();else{c.alive=false;c.ping();}}},12000);
 const flush=()=>{for(const r of rooms.values())save(r);};
 process.on('beforeExit',flush);
 server.on('close',()=>{
  clearInterval(timer);clearInterval(autoSave);clearInterval(heartbeat);
  process.off('beforeExit',flush);flush();
  for(const c of ws.clients)c.terminate();
  active.clear();rooms.clear();ws.close();
  setTimeout(()=>db?.close(),500).unref();
 });
 return flush;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const server=createServer(),flush=mount(server);
 for(const sig of ['SIGINT','SIGTERM'])process.once(sig,()=>{flush();process.exit(0);});
 const port=Number(process.env.PORT||8794);
 server.listen(port,process.env.HOST||'0.0.0.0',()=>console.log('Beyond the Clouds · '+port));
}

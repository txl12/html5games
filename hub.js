import http from 'node:http';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { mount as timelines } from './two-timelines/server.js';
import { mount as tethered } from './tethered/server.js';
import { mount as deep } from './into-the-deep/server.js';
import { mount as island } from './lost-together/server.js';
import { mount as museum } from './midnight-museum/server.js';
import { mount as planet } from './little-planet/server.js';
import { mount as clouds } from './beyond-clouds/server.js';
import { mount as bay } from './fortune-bay/server.js';
import { mount as mahjong } from './sichuan-mahjong/server.js';
const root = new URL('./portal/',import.meta.url);
const mounts={mahjong,bay,clouds,deep,island,museum,planet,timelines,tethered};
const covers=Object.keys(mounts).map(id=>id+'.jpg');
const files=new Map(['index.html',...covers].map(name=>['/'+name,readFileSync(new URL(name,root))]));
const games=Object.keys(mounts).map(id=>'/'+id+'/');
function portal(req,res){
  let path=req.url.split('?')[0];
  if(games.some(p=>path.startsWith(p)))return;
  if(games.includes(path+'/'))return res.writeHead(302,{Location:path+'/'+req.url.slice(path.length)}).end();
  if(path==='/')path='/index.html';
  if(!files.has(path)||!['GET','HEAD'].includes(req.method))return res.writeHead(404).end();
  res.writeHead(200,{'Content-Type':path.endsWith('html')?'text/html; charset=utf-8':'image/jpeg',
    'Cache-Control':'no-cache','Content-Security-Policy':"default-src 'self'; style-src 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'"});
  res.end(files.get(path));
}
export function createHub({dataDir}={}){
  const server=http.createServer(portal);
  server.on('upgrade',(req,socket)=>{
    if(!games.some(p=>req.url.startsWith(p)))socket.destroy();
  });
  const saves=[];
  for(const [id,mount] of Object.entries(mounts)){
    const base='/'+id+'/';
    if(id==='clouds'||id==='bay')saves.push(mount(server,base,dataDir));
    else mount(server,base);
  }
  server.flushWorlds=()=>saves.forEach(save=>save());
  return server;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const port=Number(process.env.PORT||8080);
  const server=createHub();
  for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>{
    server.flushWorlds();
    process.exit(0);
  });
  server.listen(port,process.env.HOST||'0.0.0.0',()=>console.log('Games listening on '+port));
}

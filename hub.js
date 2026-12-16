import http from 'node:http';
import { readFileSync } from 'node:fs';
import { mount as timelines } from './two-timelines/server.js';
import { mount as tethered } from './tethered/server.js';
const root = new URL('./portal/',import.meta.url);
const files=new Map(['index.html','timelines.jpg','tethered.jpg'].map(name=>['/'+name,readFileSync(new URL(name,root))]));
const games=['/timelines/','/tethered/'];
const server=http.createServer((req,res)=>{
  let path=req.url.split('?')[0];
  if(games.some(p=>path.startsWith(p)))return;
  if(games.includes(path+'/'))return res.writeHead(302,{Location:path+'/'}).end();
  if(path==='/')path='/index.html';
  if(!files.has(path)||!['GET','HEAD'].includes(req.method))return res.writeHead(404).end();
  res.writeHead(200,{'Content-Type':path.endsWith('html')?'text/html; charset=utf-8':'image/jpeg',
    'Cache-Control':'no-cache','Content-Security-Policy':"default-src 'self'; style-src 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'"});
  res.end(files.get(path));
});
server.on('upgrade',(req,socket)=>{
  if(!games.some(p=>req.url.startsWith(p)))socket.destroy();
});
timelines(server,games[0]);
tethered(server,games[1]);
const port=Number(process.env.PORT||8080);
server.listen(port,process.env.HOST||'0.0.0.0',()=>console.log('Games listening on '+port));

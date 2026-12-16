import * as T from './three.js';
import {tiles} from './rules.js';
import {colors} from './table.js';

const illustrations={start:0,fair:1,bank:2,festival:3,event:4,gift:5,tax:6};
const decorative=new Image();
decorative.src=new URL('treasures.png',import.meta.url).href;
const loaded=decorative.decode().catch(()=>null);
function stamp(c,k,x,y,w,h){
 if(!decorative.complete||!decorative.naturalWidth)return;
 const sw=decorative.width/4,sh=decorative.height/4;
 c.save();c.shadowBlur=10;c.shadowColor='#49251264';c.shadowOffsetY=6;
 c.drawImage(decorative,sw*(k%4)+2,sh*Math.floor(k/4)+2,sw-4,sh-4,x,y,w,h);
 c.restore();
}
export function tileTexture(id){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=384;
 const c=canvas.getContext('2d'),t=tiles[id];
 const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=8;
 const rect=(x,y,w,h,r,fill,stroke,width=2)=>{
  c.beginPath();c.roundRect(x,y,w,h,r);
  if(fill){c.fillStyle=fill;c.fill();}
  if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke();}
 };
 const grad=(x,y,X,Y,...stops)=>{
  const g=c.createLinearGradient(x,y,X,Y);
  stops.forEach((s,i)=>g.addColorStop(i/(stops.length-1),s));return g;
 };
 const brass=grad(10,30,345,330,'#97511b','#ffedac','#ffd875','#aa5823','#fff5b7','#cb702b');
 const ivory=grad(0,0,260,390,'#fffdeb','#fff6d9','#ffe6ba');
 const text=(v,x,y,size,col,glow,limit=342)=>{
  c.save();c.font='900 '+size+'px "Microsoft YaHei","PingFang SC",sans-serif';
  c.textAlign='center';c.textBaseline='middle';c.fillStyle=col;
  if(glow){c.shadowColor=glow;c.shadowBlur=2;c.shadowOffsetY=4;}
  c.fillText(v,x,y,limit);c.restore();
 };
 const diamond=(x,y,w,h,fill)=>{
  c.save();c.translate(x,y);c.scale(w,h);c.rotate(Math.PI/4);
  c.fillStyle=fill;c.fillRect(-.707,-.707,1.414,1.414);c.restore();
 };
 let args;
 function paint(owner=-1,level=0,cost=0){
  args=[owner,level,cost];
  const special=t.kind!=='land';
  const tint=t.color;
  c.fillStyle='#8e592b';c.fillRect(0,0,384,384);
  rect(3,3,378,378,28,brass);
  c.save();rect(10,10,364,364,23,ivory);c.clip();
  if(!special){
   c.fillStyle=grad(0,0,0,97,tint,tint,'#19363f');
   c.fillRect(0,0,384,80);
   c.fillStyle='#ffffff20';c.fillRect(0,0,384,33);
   c.fillStyle=brass;c.fillRect(0,75,384,8);
   for(const x of [32,352])diamond(x,42,12,14,'#fff4c6');
   for(let k=0;k<3;k++){
    const a=192+38*(k-1);
    diamond(a,42,17,18,'#512a2966');
    diamond(a,39,14,15,k===1?'#fff6c1':'#ffdc8e');
   }
   for(const x of [59,248])rect(x,38,78,4,1,'#fff9cdde');
   if(owner<0){
    text(t.name,192,173,t.name.length>2?90:98,'#13384a','#fff');
    rect(34,243,316,3,0,'#ab795952');
    stamp(c,7,56,267,69,69);
    text(t.price,222,304,80,'#7a3f1e','#fff',200);
   }else{
    const own=colors[owner];
    rect(0,164,384,228,0,grad(0,164,0,495,own,own,'#122f43'));
    rect(0,164,384,8,0,brass);
    text(t.name,192,228,73,'#fff7dc','#5427159e');
    text('租 '+cost,192,317,64,'#fffbdf','#241d1f91');
   }
  }else{
   c.fillStyle=grad(40,0,330,384,'#fff1c0',tint,tint);c.fillRect(0,0,384,384);
   c.save();c.translate(192,159);
   for(let k=0;k<24;k++){
    c.rotate(Math.PI/12);c.beginPath();c.moveTo(0,0);c.lineTo(20,320);c.lineTo(-20,320);
    c.fillStyle='#fff7be38';c.fill();
   }c.restore();
   const glow=c.createRadialGradient(190,123,17,190,123,194);
   glow.addColorStop(0,'#ffffefdd');glow.addColorStop(1,'#ffedb700');
   c.fillStyle=glow;c.fillRect(0,0,384,277);
   stamp(c,illustrations[t.kind],61,1,262,249);
   c.fillStyle='#09223780';c.fillRect(0,253,384,131);
   rect(0,249,384,6,0,brass);
   const label=t.kind==='start'?'← 起航':t.name;
   text(label,192,311,t.kind==='start'?78:83,'#fffbdb','#00203d');
  }
  c.restore();
  rect(12,12,360,360,21,null,'#fff5cbac',5);
  tex.needsUpdate=true;
 }
 paint();loaded.then(()=>paint(...args));return {tex,paint};
}

// A brass marquetry border with a varnished walnut edge.
export function marquetry(scene){
 const c=document.createElement('canvas');c.width=2048;c.height=64;
 const g=c.getContext('2d'),base=g.createLinearGradient(0,0,0,64);
 for(const [k,v] of [[0,'#542a1e'],[.08,'#ffdd85'],[.16,'#c79143'],[.21,'#422216'],[.57,'#844122'],[.78,'#41201b'],[.83,'#efbf65'],[.94,'#ffec9e'],[1,'#a35521']])base.addColorStop(k,v);
 g.fillStyle=base;g.fillRect(0,0,2048,64);
 for(let i=0;i<260;i++){g.strokeStyle=i%2?'#612a1022':'#ffed9612';g.beginPath();g.moveTo(0,i%64);g.bezierCurveTo(360,i%62+7,1130,i%64-6,2048,i%64);g.stroke();}
 for(let i=0;i<32;i++){
  g.save();g.translate(32+i*64,32);g.rotate(.785);
  g.strokeStyle='#ffc975';g.lineWidth=2.4;g.strokeRect(-8,-8,16,16);g.fillStyle='#ffe494';g.fillRect(-4,-4,8,8);g.restore();
 }
 const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=6;
 const rim=new T.MeshBasicMaterial({map:tex});
 const plane=new T.PlaneGeometry(27.92,.44);
 for(let i=0;i<4;i++){
  const bar=new T.Mesh(plane,rim);const a=i*Math.PI/2;
  bar.rotation.order='YXZ';bar.rotation.set(-Math.PI/2,a,0);
  bar.position.set(Math.sin(a)*13.72,.38,Math.cos(a)*13.72);scene.add(bar);
 }
}

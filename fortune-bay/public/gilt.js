import * as T from './three.js';
import {colors} from './table.js';

const illustrations={start:0,fair:1,bank:2,festival:3,event:4,gift:5,tax:6,exchange:8,expo:11,raffle:14,works:10};
const decorative=new Image();
decorative.src=new URL('treasures.png',import.meta.url).href;
const incidents=new Image();
incidents.src=new URL('incidents.png',import.meta.url).href;
const robbery=new Image();robbery.src=new URL('robbery.svg',import.meta.url).href;
const loaded=Promise.all([decorative,incidents,robbery].map(image=>image.decode().catch(()=>null)));
Object.assign(illustrations,{theft:16,hospital:17,jail:18,reverse:19});
function stamp(c,k,x,y,w,h){
 const incident=k>=16,src=incident?incidents:decorative,n=incident?2:4;
 if(incident)k-=16;
 if(!src.complete||!src.naturalWidth)return;
 const sw=src.width/n,sh=src.height/n;
 c.save();c.shadowBlur=10;c.shadowColor='#49251264';c.shadowOffsetY=6;
 c.drawImage(src,sw*(k%n)+2,sh*Math.floor(k/n)+2,sw-4,sh-4,x,y,w,h);
 c.restore();
}
// Rectangular lots on the grand board keep lettering upright on all four
// sides. Owned lots carry the same player number as their neighbouring quay.
function rectangular(t,wide){
 const canvas=document.createElement('canvas');
 const w=wide?384:208,h=wide?208:384;
 canvas.width=w;canvas.height=h;
 const c=canvas.getContext('2d'),tex=new T.CanvasTexture(canvas);
 tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=6;
 const rect=(x,y,width,height,r,fill)=>{
  c.beginPath();c.roundRect(x,y,width,height,r);
  c.fillStyle=fill;c.fill();
 };
 const gradient=(x,y,X,Y,...colors)=>{
  const g=c.createLinearGradient(x,y,X,Y);
  colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));return g;
 };
 function label(value,x,y,maxWidth,size,col,numeric=false){
  const string=String(value);
  c.save();
  c.font='900 '+size+'px '+(numeric?'Arial,':'')+'"Microsoft YaHei","PingFang SC",sans-serif';
  c.textAlign='center';c.textBaseline='alphabetic';
  const metrics=c.measureText(string);
  c.translate(x,y+(metrics.actualBoundingBoxAscent-metrics.actualBoundingBoxDescent)*.5);
  c.scale(Math.min(1,maxWidth/Math.max(1,metrics.width)),1);
  c.fillStyle=col;c.strokeStyle=col;c.lineWidth=numeric?.54:2.05;
  c.lineJoin='round';c.strokeText(string,0,0);c.fillText(string,0,0);
  c.restore();
 }
 const brass=gradient(0,0,w,h,'#ecb25e','#fff1ae','#b86722','#fbe299','#bf7431');
 const ivory=t.region==='us'?gradient(0,0,w*.28,h,'#dceff9','#fffefa','#d8e6f2'):gradient(0,0,w*.28,h,'#fffced','#fff6d9','#ffe5b5');
 let args,released=false;
 function paint(owner=-1,level=0,rent=0,single=false){
  args=[owner,level,rent,single];
  const own=owner>=0,accent=own?colors[owner]:t.color;
  c.fillStyle='#6a381f';c.fillRect(0,0,w,h);
  rect(2,2,w-4,h-4,17,brass);
  c.save();rect(7,7,w-14,h-14,13,ivory);c.clip();
  if(t.kind==='land'){
   // The district stripe and three enamel studs stay visible after purchase.
   c.fillStyle=gradient(0,0,wide?42:0,wide?0:49,t.color,t.color,'#152d43');
   c.fillRect(0,0,wide?38:w,wide?h:44);
   for(let j=-1;j<2;j++){
    const x=wide?22:w*.5+34*j,y=wide?h*.5+j*34:24;
    c.save();c.translate(x,y);c.rotate(Math.PI*.25);
    c.fillStyle=j?'#ffcb68':'#fff9be';c.fillRect(-8,-8,16,16);c.restore();
   }
   c.fillStyle=brass;c.fillRect(wide?37:0,wide?0:42,wide?5:w,wide?h:6);
   if(t.region==='us'){
    c.save();
    if(wide){c.translate(0,h);c.rotate(-Math.PI/2);}
    rect(0,7,208,7,0,'#bf3038');rect(0,14,208,5,0,'#fff7e6');
    rect(0,19,208,wide?17:22,0,t.color);
    for(let i=-2;i<=2;i++){
     const X=104+i*35,Y=wide?27:31;
     c.beginPath();for(let j=0;j<10;j++){
      const a=j*Math.PI*.2,r=j%2?4:10;
      c.lineTo(X+Math.sin(a)*r,Y-Math.cos(a)*r);
     }
     c.fillStyle='#ffffff';c.fill();
    }
    c.restore();
   }
   if(own){
    const left=wide?(single?171:122):0,top=wide?0:(single?214:136);
    c.fillStyle=gradient(left,top,w*.76,h,accent,accent,'#133351');
    c.fillRect(left,top,w,h);
    c.fillStyle='#13244249';c.fillRect(left,top,w,h);
    c.fillStyle=brass;c.fillRect(left,top,wide?5:w,wide?h:6);
    const cx=wide?(left+w-6)/2:104;
    label(t.name,cx,wide?58:top+(single?43:61),wide?w-left-24:176,wide?(single?70:81):79,'#fffceb');
    if(wide){
     rect(12,14,97,70,12,accent);
     label((owner+1)+'号',61,49,82,43,'#fffbee');
     rect(12,98,97,80,12,'#102e42');
     label(level+'级',61,136,82,44,'#ffe79a');
    }else{
     rect(6,6,196,57,12,accent);label((owner+1)+'号 '+level+'级',104,34,170,43,'#fff8d5');
    }
    label('租'+rent,cx,wide?151:320,wide?w-left-27:168,wide?68:74,'#fff2b5');
   }else if(single){
    const left=wide?171:0,top=wide?0:214;
    c.fillStyle=brass;c.fillRect(left,top,wide?5:w,wide?h:6);
    label(t.name,wide?276:104,wide?58:257,wide?184:175,wide?83:79,'#102d40');
    label(t.price,wide?276:104,wide?149:335,wide?167:163,wide?85:78,'#68321b',true);
   }else{
    if(!wide&&t.name.length>3){
     const split=t.name.length===5?3:2;
     label(t.name.slice(0,split),104,103,171,79,'#102d40');
     label(t.name.slice(split),104,189,169,79,'#102d40');
    }else label(t.name,wide?207:104,wide?62:150,wide?302:179,wide?96:t.name.length>2?91:109,'#102d40');
    if(wide){
     stamp(c,7,88,119,72,72);
     label(t.price,246,158,180,87,'#68321b',true);
    }else{
     c.fillStyle='#9f603961';c.fillRect(23,240,162,3);
     label(t.price,104,303,169,96,'#68321b',true);
    }
   }
  }else{
   c.fillStyle=gradient(0,0,w,h,'#fff0ba',t.color,t.color);c.fillRect(0,0,w,h);
   const size=wide?181:192,X=wide?92:104,Y=wide?104:118;
   c.save();c.translate(X,Y);
   for(let k=0;k<24;k++){
    c.rotate(Math.PI/12);c.beginPath();c.moveTo(0,0);c.lineTo(13,224);c.lineTo(-13,224);
    c.fillStyle='#fff7be36';c.fill();
   }
   c.restore();
   const light=c.createRadialGradient(X,Y,1,X,Y,size*.59);
   light.addColorStop(0,'#fffcce');light.addColorStop(1,'#ffefce00');
   c.fillStyle=light;c.fillRect(0,0,w,h);
   if(!single)stamp(c,illustrations[t.kind]??5,X-size/2,Y-size/2,size,size);
   c.fillStyle='#08223da8';c.fillRect(wide?176:0,wide?0:223,w,h);
   c.fillStyle=brass;c.fillRect(wide?176:0,wide?0:222,wide?6:w,wide?h:6);
   label(t.name,wide?278:104,wide?104:300,wide?177:174,wide?92:110,'#ffffe6');
  }
  c.restore();
  tex.needsUpdate=true;
 }
 paint();loaded.then(()=>{if(!released)paint(...args);});
 return {tex,paint,dispose(){released=true;tex.dispose();canvas.width=canvas.height=1;}};
}
export function tileTexture(t,shape='square',site){
 if(shape!=='square'&&shape!=='twin')return rectangular(t,shape==='wide');
 const canvas=document.createElement('canvas');canvas.width=canvas.height=384;
 const c=canvas.getContext('2d');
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
 const ivory=t.region==='kr'?grad(0,0,260,390,'#f4fffe','#fff4f3','#fdd5d8'):grad(0,0,260,390,'#fffdeb','#fff6d9','#ffe6ba');
 const text=(v,x,y,size,col,glow,limit=342)=>{
  c.save();c.font='900 '+size+'px "Microsoft YaHei","PingFang SC",sans-serif';
  c.textAlign='center';c.textBaseline='middle';c.fillStyle=col;
  if(glow){c.shadowColor=glow;c.shadowBlur=2;c.shadowOffsetY=4;}
  c.fillText(v,x,y,limit);c.restore();
 };
 // Hand-drawn travel vignettes distinguish a rural deed, a neighbourhood,
 // the business district and the capital before a merchant builds there.
 function postcard(){
  const tier=t.tier??(t.id%4);
  rect(0,0,384,177,0,grad(0,0,0,170,t.color,'#ffdfab'));
  c.fillStyle='#ffefaa';c.beginPath();c.arc(272,63,32,0,Math.PI*2);c.fill();
  for(let j=0;j<2;j++){
   c.beginPath();c.moveTo(0,158);
   for(let i=0;i<=15;i++)c.lineTo(i*26,83+j*24+Math.sin(i*.912+t.id)*19+Math.cos(i*1.228)*11);
   c.lineTo(391,178);c.lineTo(0,178);c.fillStyle=j?'#16766c':'#376c7475';c.fill();
  }
  if(t.region==='kr'){
   for(let i=-1;i<=1;i++){
    const x=195+i*101,y=i===0?84:108;
    rect(x-46,y,94,67,1,'#fff8eb');
    for(let j=-2;j<=2;j++)rect(x+j*19-6,y+7,12,38,1,'#a75b37');
    c.fillStyle=i?'#293956':'#115f65';c.beginPath();c.moveTo(x-69,y);
    c.quadraticCurveTo(x-53,y+7,x-34,y-28);
    c.lineTo(x+36,y-28);c.quadraticCurveTo(x+53,y+7,x+69,y);
    c.lineTo(x+59,y+12);c.lineTo(x-59,y+12);c.fill();
    rect(x-43,y-31,86,6,1,'#edeee5');
   }
   for(let i=0;i<21;i++){
    const x=(i%2?38:344)+Math.sin(i*3.57)*35,y=92+Math.cos(i*2.71)*42;
    c.fillStyle=['#f18095','#ffbcca','#fdddde'][i%3];c.beginPath();c.arc(x,y,18,0,Math.PI*2);c.fill();
   }
  }else for(let i=0;i<7;i++){
   const x=65+i*39;
   const h=26+tier*11+Math.round(Math.abs(Math.cos(i*3.71+t.id))*(16+tier*16));
   rect(x,141-h,37,h,1,i%2?'#f5cd92':'#fff4d9');
   rect(x+25,141-h,12,h,0,'#522a242f');
   for(let k=0;k<Math.floor((h-8)/12);k++)
    for(const u of [3,14,27])rect(x+u,129-k*12,6,7,0,'#215977');
   if(tier<2){
    c.fillStyle=tier?'#bb3c26':'#164755';c.beginPath();c.moveTo(x-5,141-h);
    c.lineTo(x+18,127-h);c.lineTo(x+41,141-h);c.fill();
   }else rect(x-1,138-h,38,4,0,'#fffcdf');
  }
  for(const i of [43,59,98,272,322,346]){
   c.fillStyle=i%3?'#69ad43':'#28754a';c.beginPath();c.arc(i,129,13,0,Math.PI*2);c.fill();
  }
  rect(0,140,384,32,0,grad(0,140,0,170,t.region==='us'?'#164075':'#128b9b',t.region==='us'?'#3575b8':'#63c7b6'));
  for(let j=0;j<17;j++)rect(10+(j*87)%360,145+j%5*4,14+j%13,2,0,'#fcf7d4ab');
  if(t.grade){
   rect(20,20,97,47,15,'#092b42df',brass,4);
   text(t.grade,69,42,35,'#fff3b8',null,89);
  }
 }
 let args;
 function paint(owner=-1,level=0,cost=0,single=false,count=0,dropped=0){
  args=[owner,level,cost,single,count,dropped];
  const special=t.kind!=='land',own=owner>=0;
  const tint=own?colors[owner]:t.color;
  c.fillStyle='#733f22';c.fillRect(0,0,384,384);
  rect(3,3,378,378,27,brass);
  c.save();rect(10,10,364,364,22,ivory);c.clip();
  if(!special){
   if(!count)postcard();
   else{
    rect(0,0,384,211,0,grad(0,0,0,195,t.color,'#fff2d1'));
    for(const x of [16,353])rect(x,22,14,142,6,'#fff6ae8e');
   }
   if(own){
    rect(0,180,384,218,0,grad(0,165,0,413,tint,tint,'#09233c'));
    rect(0,180,384,218,0,'#0f24364f');
    // A numbered lozenge and separate level plate remain legible even
    // when two adjacent owners happen to use similar enamel colours.
    rect(239,20,122,67,17,tint,brass,6);
    rect(240,21,120,65,16,'#160f263d');
    text((owner+1)+'号',300,52,48,'#fffcf0','#471f24',100);
    rect(240,96,121,61,16,'#132c47f3',brass,5);
    text(level+'级',300,124,46,'#ffdf85',null,96);
   }
   rect(0,own||count?178:164,384,8,0,brass);
   text(t.name,192,own||count?236:224,own||count?82:88,own?'#fff7ea':'#102e42',own?'#3025269f':null,338);
   if(!own)stamp(c,7,38,281,82,78);
   text(own?(cost?'租 '+cost:'免租'):t.price,own?192:231,320,own?71:78,own?'#fff0ba':'#7d3419',own?'#3b252185':null,own?329:226);
  }else{
   c.fillStyle=grad(40,0,330,384,'#fff3c6',tint,tint);c.fillRect(0,0,384,384);
   c.save();c.translate(192,127);
   for(let k=0;k<24;k++){
    c.rotate(Math.PI/12);c.beginPath();c.moveTo(0,0);c.lineTo(20,320);c.lineTo(-20,320);
    c.fillStyle='#fff7be38';c.fill();
   }c.restore();
   if(t.kind==='robbery'){
    if(robbery.complete&&robbery.naturalWidth)c.drawImage(robbery,dropped?18:76,4,229,229);
   }else if(!count)stamp(c,illustrations[t.kind]??5,66,-2,252,244);
   c.fillStyle='#082442ac';c.fillRect(0,244,384,140);
   rect(0,241,384,7,0,brass);
   if(t.kind==='robbery'&&dropped){
    rect(0,247,384,137,0,'#6d1025');
    text('打劫',78,305,54,'#fffbdb',null,119);
    text('+'+dropped,250,306,65,'#ffe176','#703112',206);
   }else text(t.name,192,305,93,'#fffbdb','#00203d',332);
  }
  c.restore();
  rect(12,12,360,360,21,null,'#fff5cbaa',4);
  if(own&&site){
   // Unlike the directional arrow, a coloured tab sits flush across the
   // boundary shared by a card and its private pier.
   c.save();c.translate(192,192);c.rotate(Math.atan2(site.z,site.x));
   rect(174,-80,24,160,7,'#703a17');
   rect(176,-78,23,156,6,'#ffda79');
   rect(181,-68,22,136,5,tint);
   c.restore();
  }
  tex.needsUpdate=true;
 }
 let released=false;
 paint();loaded.then(()=>{if(!released)paint(...args);});
 return {tex,paint,dispose(){released=true;tex.dispose();canvas.width=canvas.height=1;}};
}

// A brass marquetry border with a varnished walnut edge.
export function marquetry(scene,region){
 const c=document.createElement('canvas');c.width=2048;c.height=64;
 const g=c.getContext('2d'),base=g.createLinearGradient(0,0,0,64);
 for(const [k,v] of [[0,'#542a1e'],[.08,'#ffdd85'],[.16,'#c79143'],[.21,'#422216'],[.57,'#844122'],[.78,'#41201b'],[.83,'#efbf65'],[.94,'#ffec9e'],[1,'#a35521']])base.addColorStop(k,v);
 g.fillStyle=base;g.fillRect(0,0,2048,64);
 for(let i=0;i<260;i++){g.strokeStyle=i%2?'#612a1022':'#ffed9612';g.beginPath();g.moveTo(0,i%64);g.bezierCurveTo(360,i%62+7,1130,i%64-6,2048,i%64);g.stroke();}
 if(region==='us'||region==='kr'){
  g.fillStyle=region==='us'?'#17386b':'#175f66';g.fillRect(0,16,2048,34);
  g.fillStyle=region==='us'?'#d73148':'#ee9fbb';g.fillRect(0,37,2048,12);
  g.fillStyle='#fffde2';g.fillRect(0,32,2048,5);
 }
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

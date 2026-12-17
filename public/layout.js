// A route is the boundary of an integer grid polygon, traversed clockwise
// from the bottom right. This random stream never draws from the game's dice.
export function makeLayout(size,seed){
 if(![32,56,64].includes(size))throw RangeError('未知路线长度');
 let state=(seed>>>0)^0x5f172da9;
 function pick(n){
  let x=state=(state+0x6d2b79f5)|0;
  x=Math.imul(x^x>>>15,x|1);
  x^=x+Math.imul(x^x>>>7,x|61);
  return Math.floor(((x^x>>>14)>>>0)*n/4294967296);
 }
 const compact=size===32,bridges=size===64,half=size/2;
 const names=['口字环城','B形双湾','凹字船坞','工字双堤','阶梯长街','岛屿环礁','曲折海峡','十字云台','连拱海堤'];
 const type=pick(compact?8:9);
 // An inlet of depth d adds exactly 2d steps. Cutting a corner into
 // stair steps preserves its length, so the circuit always fits the deeds.
 const cuts=[[],[],[],[]],bays=[[],[],[],[]];
 let w,h;
 function frame(depth=0,bias=pick(3)-1){
  w=Math.floor((half-depth)/2)+bias;h=half-depth-w;
 }
 const span=side=>side%2?h:w;
 function inlet(side,depth,width,offset=0){
  const gap=span(side)-width;
  const start=Math.max(2,Math.min(gap-2,Math.floor(gap/2)+offset));
  bays[side].push([start,width,depth]);
 }
 // The 64-space route crosses the river twice at x=floor(w/2).
 // Keep two horizontal steps on either side of each crossing so the
 // three bridge spaces lie between turns and accept a straight deck.
 // Corner order: SE, SW, NW, NE. A list of turn lengths controls
 // whether the coast has a square shoulder or a series of smaller steps.
 switch(type){
  case 0:
   frame();break;
  case 1:{
   const depth=compact?1:2+pick(2);
   frame(depth,size===56&&depth===3?1:0);
   const shoulder=compact?[1]:pick(2)?[1,1]:[2];
   cuts[0]=cuts[3]=shoulder;
   inlet(3,depth,compact?2:3+pick(h===12?2:3));
   break;
  }
  case 2:{
   const depth=compact?1:2+pick(2);
   frame(depth,compact?0:pick(2)-1);
   if(bridges)inlet(2,depth,4+pick(3));
   else inlet(2,depth,compact?2+pick(2):3+pick(4),compact?0:pick(3)-1);
   break;
  }
  case 3:{
   const d=compact?1:2;
   frame(d*2,compact?0:pick(2));
   const width=compact?2+pick(2):4+pick(3);
   inlet(1,d,width);inlet(3,d,width);
   break;
  }
  case 4:{
   frame();
   for(const i of [1,3]){
    let left=(compact?2:bridges?5:4)+pick(2);
    if(bridges)left=Math.min(left,Math.floor(w/2)-2);
    while(left){
     const step=left>1&&!compact?1+pick(2):1;
     cuts[i].push(step);left-=step;
    }
   }
   break;
  }
  case 5:{
   frame();
   for(let i=0;i<4;i++)cuts[i]=Array(compact?1+pick(2):2+pick(3)).fill(1);
   break;
  }
  case 6:{
   const d=compact?1:2;
   frame(d*2,compact?-1:pick(2));
   const side=compact||bridges?1:pick(2),delta=compact?1:2;
   const width=compact?2:2+pick(2);
   inlet(side,d,width,delta);inlet(side+2,d,width,delta);
   break;
  }
  case 7:{
   frame();
   const d=compact?2:size===56?3:3+pick(2);
   for(let i=0;i<4;i++)cuts[i]=[d];
   break;
  }
  case 8:{
   const d=1+pick(2);
   frame(d*2);
   const side=pick(4),width=span(side)<(bridges?14:12)?2:2+pick(2);
   bays[side].push([2,width,d],[span(side)-2-width,width,d]);
   break;
  }
 }
 const points=trace(w,h,cuts,bays);
 // Balance both terminals around the opposite outer corners, even when
 // one bank contains more inlets than the other.
 let best=Infinity,start=0;
 for(let i=0;i<size;i++){
  const [x,z]=points[i],[a,b]=points[(i+half)%size];
  const towardLeft=points[(i+1)%size][0]<x;
  const score=(w-x)**2+(h-z)**2+a*a+b*b+(towardLeft?0:2);
  if(score<best){start=i;best=score;}
 }
 return {name:names[type],points:points.slice(start).concat(points.slice(0,start))};
}

function trace(w,h,cuts,bays){
 const points=[];
 const sides=[(u,v)=>[w-u,h-v],(u,v)=>[v,h-u],(u,v)=>[u,v],(u,v)=>[w-v,u]];
 const cornerSize=cuts.map(c=>c.reduce((a,b)=>a+b,0));
 for(let i=0;i<4;i++){
  const next=(i+1)%4;
  let u=cornerSize[i],v=0;
  const line=(steps,du,dv)=>{
   for(let j=0;j<steps;j++){points.push(sides[i](u,v));u+=du;v+=dv;}
  };
  for(const [start,width,depth] of bays[i]){
   line(start-u,1,0);line(depth,0,1);line(width,1,0);line(depth,0,-1);
  }
  line((i%2?h:w)-cornerSize[next]-u,1,0);
  for(const step of cuts[next]){line(step,0,1);line(step,1,0);}
 }
 return points;
}

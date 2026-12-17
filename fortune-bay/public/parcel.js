// Reserve building plots against the complete route, never current ownership.
// Buying or selling something nearby must not move a building already in play.
const key=(i,j)=>i+j*96;
const dirs=[[0,-1],[1,0],[-1,0],[0,1],[1,-1],[-1,-1],[1,1],[-1,1]];
export function plotsFor(tiles){
 const cells=tiles.map(t=>t.xy);
 const roads=new Set(cells.map(([i,j])=>key(i,j)));
 const middle=(axis)=>Math.floor((Math.max(...cells.map(c=>c[axis]))+Math.min(...cells.map(c=>c[axis])))/2);
 const cx=middle(0),cz=middle(1),river=tiles.length===64;
 // Winding parity of a point off the horizontal grid lines.
 function inside(i,j){
  let inTown=false;
  for(let k=0;k<cells.length;k++){
   const [x,z]=cells[k],[,v]=cells[(k+1)%cells.length];
   if(x>i&&((z>j)!==(v>j)))inTown=!inTown;
  }
  return inTown;
 }
 const candidates=tiles.map(t=>{
  if(t.kind!=='land')return [];
  const [x,z]=t.xy,out=[];
  for(const [a,b] of dirs){
   const i=x+a,j=z+b,k=key(i,j);
   if(roads.has(k))continue;
   const inner=inside(i,j),diagonal=!!(a*b);
   const channel=Math.abs(i-cx)<=1&&(river||Math.abs(j-cz)<=1);
   const back=roads.has(key(i,j-1));
   const cost=(diagonal?150:0)+(inner?26:0)+(inner&&channel?1400:0)+(back?11:0)+(b===1?2:0);
   out.push({i,j,k,inner,cost});
  }
  return out;
 });
 // Minimum-cost matching on the sparse graph of the eight neighbouring lots.
 // Replacing an earlier assignment refunds its cost on the augmenting path.
 const result=tiles.map(()=>null),taken=new Map();
 for(let start=0;start<tiles.length;start++){
  if(!candidates[start].length)continue;
  const via=[],dist=[],queue=[start];dist[start]=0;
  let price=Infinity,end;
  for(let p=0;p<queue.length;p++){
   const id=queue[p];
   for(const option of candidates[id]){
    const next=taken.get(option.k),cost=dist[id]+option.cost;
    if(next===undefined){
     if(cost<price){price=cost;end={id,option};}
    }else if(next!==id){
     const balance=cost-result[next].cost;
     if(dist[next]===undefined||balance<dist[next]){
      dist[next]=balance;via[next]={id,option};queue.push(next);
     }
    }
   }
  }
  while(end){
   const {id,option}=end;
   result[id]=option;taken.set(option.k,id);end=via[id];
  }
 }
 return result.map(q=>q&&[q.i,q.j]);
}

// Convert cells to world space after the district supplies bridge elevations.
// The old rectangular boards have no map coordinates. Their outside edge
// always has a free plot the same width as the corresponding card.
export function estateSites(positions,plots,start){
 return positions.map((p,id)=>{
  let x,z,w=3.46,d=3.46;
  if(plots){
   if(!plots[id])return null;
   const [u,v]=plots[id],origin=positions[0];
   x=origin.x+(u-start[0])*w;
   z=origin.z+(v-start[1])*d;
  }else{
   const [u,v]=[[0,1],[-1,0],[0,-1],[1,0]][Math.floor(id*4/positions.length)];
   w=p.w;d=p.d;
   x=p.x+u*w;z=p.z+v*d;
  }
  const road=positions.find(r=>Math.abs(x-r.x)<.1&&Math.abs(z-d-r.z)<.1);
  return {x,z,w,d,road,y:p.y-.048};
 });
}

import {sites} from './atlas.js';

// Layout and collision share the same island-local coordinates. Positive Z points
// towards the pier. The main avenue and all branch roads stay open to pedestrians.
const plans=new WeakMap();
export function plan(island){
  if(plans.has(island))return plans.get(island);
  const {id,r,biome}=island;
  const landmarks=sites.filter(s=>s.island===id);
  const streets=[];
  for(const {x,z} of landmarks){
    if(Math.abs(x)<5)continue;
    streets.push({x,z,z0:z*.69,span:1.95});
  }
  const onRoad=(x,z,w=0)=>{
    if(Math.abs(x)<4+w)return true;
    for(const road of streets){
      const t=x/road.x;
      if(t<0||t>1)continue;
      if(Math.abs(z-road.z0-t*(road.z-road.z0))<road.span+w)return true;
    }
    return false;
  };
  const nearSite=(x,z,w=0)=>landmarks.some(p=>(x-p.x)**2+(z-p.z)**2<(4.5+w)**2);
  let side=-1;
  // Choose a spring that avoids the quest sites. The water itself is a ford.
  const wet=!['desert','storm','ruin'].includes(biome);
  const course=v=>r*(.346+.22*v+.048*Math.cos(v*6.3));
  const bank=v=>r*(.043+.081*Math.exp(-((v-.41)**2)/.018));
  function conflicts(sign){
    return landmarks.filter(p=>p.z>=r*.03&&Math.abs(p.x-sign*course(p.z/r))<bank(p.z/r)+5).length;
  }
  if(conflicts(1)<conflicts(-1))side=1;
  const stream=v=>side*course(v);
  const inCreek=(x,z,w=0)=>wet&&z>.048*r-w&&Math.abs(x-stream(z/r))<bank(z/r)+w;
  const lots=[];
  function place(kind,x,z,size,dir=0,s=1){
    if(Math.abs(x)<size+5||Math.hypot(x,z)>r*.9-size||nearSite(x,z,size)||
      onRoad(x,z,size+.45)||inCreek(x,z,size+2))return false;
    if(lots.some(p=>(p.x-x)**2+(p.z-z)**2<(size+p.r+1.3)**2))return false;
    lots.push({x,z,r:size,kind,dir,s});return true;
  }
  const old=['ruin','glow','storm'].includes(biome);
  const village=biome==='meadow'||!id;
  const scale=Math.min(1,r/90);
  if(village){
    for(const sign of [-side,side]){
      for(const [x,z] of [[.31,.55],[.21,.48],[.33,.38],[.37,-.28],[.36,.16]])
        if(place('mill',x*r*sign,z*r,6.1*scale,-.44*sign,scale))break;
    }
  }
  for(const sign of [side,-side]){
    let hit=false;
    for(const v of [-.16,-.38,-.54,.07,.36,-.68]){
      if(place(old?'relic':'tower',sign*r*.25,v*r,5.6*scale,-sign*.32,scale)){hit=true;break;}
    }
    if(hit)break;
  }
  let seed=id+2027;
  const rand=()=> (seed=seed*16807%2147483647)/2147483647;
  const settlements=['meadow','sakura','frost','desert'];
  if(settlements.includes(biome)){
    for(const sign of [-1,1]){
      for(let i=0;i<4;i++)place('stall',sign*9,r*(.64-.125*i),3.15,-sign*1.29,1);
      for(let col=0;col<(village?3:2);col++){
        for(let z=r*.77;z>-r*.68;z-=14+rand()*6){
          let x=(14+col*21+rand()*6)*sign,k=(.79+rand()*.38)*Math.max(.77,scale);
          place('cottage',x,z,5.15*k,-sign*(.53+.87*rand()),k);
        }
      }
    }
  }
  const n=village?12:old?15:7;
  for(let i=0;i<n;i++){
    let x=(rand()-.5)*1.6*r,z=(rand()-.5)*1.58*r;
    place('ruin',x,z,2.7,-x/r,.67+rand()*.84);
  }
  const layout={lots,streets,onRoad,nearSite,landmarks,inCreek,stream,bank,side,wet};
  plans.set(island,layout);
  return layout;
}
export const buildings=island=>plan(island).lots;

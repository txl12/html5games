export const sites=['月桂苗圃','风铃小屋','云朵牧场','星潮灯塔','许愿神树'];
export const goals=['种下一片月桂林','为小屋点灯','迎接长耳兔一家','修复海岸灯塔','共同点亮许愿神树'];
export const count=s=>1+Math.floor((s.stage+1)/2);
export const tau=Math.PI*2;
export const turns=tau/sites.length;
export function make(saved=0){
  const stage=Number.isInteger(saved)&&saved>=0&&saved<sites.length?saved:0;
  return {stage,won:false,clock:0,players:[[-.23,-.22],[.23,-.22]],
    moves:[null,null],lit:[false,false],pair:0,charge:0,build:0};
}
export function target(s,i){
  const side=i===0?-1:1,step=s.stage+s.pair;
  if(s.pair>=count(s))return [side*.113,0];
  const dir=side*(step%3===2?-1:1);
  const x=.57+.09*Math.cos(step*4);
  const y=[.23,-.31,.35,-.43,.21,-.22,.42,-.23][(step+i*(s.stage?2:0))%8];
  return [x*dir,y];
}
export function clear(s,i){s.moves[i]=null;}
export function input(s,i,v){
  if(!Array.isArray(v)||v.length!==3||!['go','move'].includes(v[0])
    ||!Number.isFinite(v[1])||!Number.isFinite(v[2])||Math.max(Math.abs(v[1]),Math.abs(v[2]))>1)return false;
  s.moves[i]=v;
  return false;
}
export function tick(s){
  if(s.won)return;
  s.clock++;
  if(s.build){
    if(++s.build>=124){
      if(s.stage===sites.length-1){s.won=true;return;}
      s.stage++;s.pair=s.build=s.charge=0;s.lit.fill(false);
      s.moves.fill(null);
      s.players=[[-.23,-.22],[.23,-.22]];
    }
    return;
  }
  const final=s.pair>=count(s);
  for(let i=0;i<2;i++){
    const p=s.players[i],v=s.moves[i];
    if(v){
      const goal=v[0]==='go';
      const dx=v[1]-(goal?p[0]:0),dy=v[2]-(goal?p[1]:0);
      const k=Math.min(1,.014/Math.max(goal?.0001:1,Math.hypot(dx,dy)));
      p[0]=Math.max(-.86,Math.min(.86,p[0]+dx*k));
      p[1]=Math.max(-.57,Math.min(.57,p[1]+dy*k));
    }
    const [x,y]=target(s,i);
    const near=Math.hypot(x-p[0],y-p[1])<.145;
    s.lit[i]=near||(!final&&s.lit[i]);
  }
  if(s.lit.every(Boolean)){
    if(!final){
      s.pair++;s.lit.fill(false);s.moves.fill(null);
    }else if(++s.charge>=69){s.build=1;s.moves.fill(null);}
  }else s.charge=Math.max(0,s.charge-2);
}
export function view({stage,won,clock,players,lit,pair,charge,build}){
  return {stage,won,clock,players,lit,pair,charge,build};
}

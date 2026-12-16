import {createGame,step,respawn} from './public/physics.js';
export const port=8789;
export const make=()=>Object.assign(createGame(),{keys:[0,0],jump:[false,false]});
export function tick(s){
  step(s,s.keys.map((v,i)=>s.jump[i]?v|4:v));
  s.jump.fill(false);
}
export function clear(s,i){s.keys[i]=0;s.jump[i]=false;}
export function input(s,i,v){
  if(v==='retry'&&s.time-(s.retryAt??-1)>.6){respawn(s);s.retryAt=s.time;return true;}
  if(Number.isInteger(v)&&v>=0&&v<16){
    if((v&4)&&!(s.keys[i]&4))s.jump[i]=true;
    s.keys[i]=v;
  }
  return false;
}
export function view(s){
  const n=x=>Math.round(x*1000)/1000;
  return {time:n(s.time),deaths:s.deaths,won:s.won,checkpoint:s.checkpoint,length:n(s.length),
    players:s.players.map(({x,y,vx,vy,face,pulling,ground,floor})=>[n(x),n(y),n(vx),n(vy),face,+pulling,+ground,floor]),
    taken:s.stars.map(o=>+o.taken),lifts:s.platforms.filter(p=>p.kind==='lift').map(p=>n(p.y)),keys:s.keys};
}

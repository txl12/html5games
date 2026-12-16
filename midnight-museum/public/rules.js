export const galleries=['绯红厅','鎏金厅','翡翠厅'];
export const pieces=['暮色之心','太阳王冠','海神之泪'];
export const turns=4;
export const role=(turn,seat)=>Math.floor(turn/turns)===seat?'怪盗':'馆长';
function mix(list){
  const out=list.slice();
  for(let i=out.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1));
    [out[i],out[j]]=[out[j],out[i]];
  }
  return out;
}
export function make(){
  // Play both sides of the same four lots. Neither client sees future lots.
  const lots=mix([[1,2,3],[2,2,4],[2,3,3],[1,3,4]]).map(mix);
  return {lots,turn:0,won:false,scores:[0,0],used:[false,false],locked:[null,null],
    seen:[false,false],log:[],reveal:null};
}
export function input(s,i,m){
  if(s.won||!m||m.turn!==s.turn||!(i===0||i===1))return false;
  if(s.reveal){
    if(m.action!=='next'||s.seen[i])return false;
    s.seen[i]=true;
    if(s.seen.every(Boolean)){
      if(s.turn===turns*2-1){s.won=true;return true;}
      s.turn++;s.reveal=null;s.locked.fill(null);s.seen.fill(false);
      if(s.turn===turns)s.used.fill(false);
    }
    return true;
  }
  if(m.action!=='play'||s.locked[i]||!Number.isInteger(m.hall)||m.hall<0||m.hall>2||
     typeof m.power!=='boolean'||m.power&&s.used[i])return false;
  s.locked[i]={hall:m.hall,power:m.power};
  if(!s.locked.every(Boolean))return true;
  const thief=Math.floor(s.turn/turns),keeper=1-thief;
  const a=s.locked[thief],b=s.locked[keeper];
  const blocked=a.hall===b.hall||b.power&&a.hall===(b.hall+1)%3;
  const winner=blocked?keeper:thief;
  const gain=blocked?2:s.lots[s.turn%turns][a.hall]*(a.power?2:1);
  s.scores[winner]+=gain;
  s.used=s.used.map((u,j)=>u||s.locked[j].power);
  s.reveal={thief,winner,blocked,gain,a,b};
  s.log.push(s.reveal);
  return true;
}
export function view(s,i){
  const {turn,won,scores,used,seen,reveal,log}=s;
  return {turn,won,scores:scores.slice(),used:used.slice(),seen:seen.slice(),reveal,log:log.slice(),
    values:s.lots[turn%turns].slice(),locked:s.locked.map(Boolean),own:s.locked[i]};
}

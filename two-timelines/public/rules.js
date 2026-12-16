// The telegram and dial targets belong to the *other* observer.
const random=n=>Math.floor(Math.random()*n);
const code=(n,k)=>Array.from({length:n},()=>random(k));
export function make(){
  return {stage:0,won:false,tele:[code(4,4),code(4,4)],dials:[code(3,8),code(3,8)],
    hands:[[0,0,0],[0,0,0]],letters:[[],[]],ready:[false,false],mistakes:[0,0],
    mirrors:[1,1,0,0,1,1].map((x,i)=>i===1||i===4?x^random(2):x),start:Date.now()};
}
// 0 is / and 1 is backslash. Amber and blue control alternating reflectors.
export const points=[[1,2],[1,0],[3,0],[3,3],[4,3],[4,1]];
export function ray(mirrors){
  const path=[[-.48,2]];
  let x=-1,y=2,dx=1,dy=0;
  for(let i=0;i<50;i++){
    x+=dx;y+=dy;
    if(x<0||y<0||x>=6||y>=4){
      path.push([x-dx*.5,y-dy*.5]);
      return {path,lit:x===6&&y===1};
    }
    const m=points.findIndex(([a,b])=>a===x&&b===y);
    if(m===-1)continue;
    path.push([x,y]);
    const k=mirrors[m]?1:-1;
    [dx,dy]=[k*dy,k*dx];
  }
  return {path,lit:false};
}
export function input(s,i,m){
  if(!m||m.stage!==s.stage||s.won||s.ready[i])return false;
  const j=m.n,ok=n=>Number.isInteger(j)&&j>=0&&j<n;
  if(s.stage===0){
    if(m.kind==='back')s.letters[i].pop();
    else if(m.kind==='key'&&ok(4)&&s.letters[i].length<4)s.letters[i].push(j);
    else if(m.kind==='send'&&s.letters[i].length===4){
      s.ready[i]=s.letters[i].every((v,k)=>v===s.tele[i][k]);
      if(!s.ready[i]){s.mistakes[i]++;s.letters[i]=[];}
    }else return false;
  }else if(s.stage===1){
    if(m.kind==='dial'&&ok(3)){
      const hands=s.hands[i];
      for(let k=j;k<3;k++)hands[k]=(hands[k]+(m.delta===-1?7:1))%8;
    }else if(m.kind==='send'){
      s.ready[i]=s.hands[i].every((v,k)=>v===s.dials[i][k]);
      if(!s.ready[i])s.mistakes[i]++;
    }else return false;
  }else{
    if(m.kind==='mirror'&&ok(6)&&j%2===i&&!s.ready[1-i])s.mirrors[j]^=1;
    else if(m.kind==='send'&&ray(s.mirrors).lit)s.ready[i]=true;
    else return false;
  }
  if(s.ready.every(Boolean)){
    s.stage++;s.ready.fill(false);
    if(s.stage===3){s.won=true;s.duration=Math.max(1,Math.round((Date.now()-s.start)/1000));}
  }
  return true;
}
export function view(s,i){
  return {stage:s.stage,won:s.won,tele:s.stage===0?s.tele[1-i]:undefined,dials:s.stage===1?s.dials[1-i]:undefined,
    hands:s.hands[i],letters:s.letters[i],ready:s.ready,errors:s.mistakes[i],mirrors:s.mirrors,duration:s.duration};
}

// Short non-musical noise transients. Created only in a user activation.
let context, noise, enabled=false;
const live=new Set();
export const soundOn=()=>enabled;
export function hush(){
  for(const node of live)node.stop();
  live.clear();
}
function burst(start, duration, high, low, amount, resonance){
  if(!enabled||context.state!=='running')return;
  const source=context.createBufferSource(),pass=context.createBiquadFilter(),out=context.createGain();
  source.buffer=noise;
  pass.type='bandpass';pass.Q.value=resonance;
  pass.frequency.setValueAtTime(high,start);
  pass.frequency.exponentialRampToValueAtTime(low,start+duration);
  out.gain.setValueAtTime(0,start);
  out.gain.linearRampToValueAtTime(amount,start+.008);
  out.gain.exponentialRampToValueAtTime(.0001,start+duration);
  source.connect(pass).connect(out).connect(context.destination);
  source.onended=()=>{live.delete(source);source.disconnect();pass.disconnect();out.disconnect()};
  live.add(source);
  source.start(start,0,duration);
}
export async function switchSound(){
  if(enabled){enabled=false;hush();return}
  if(!context){
    context=new AudioContext();
    noise=context.createBuffer(1,Math.ceil(context.sampleRate*.42),context.sampleRate);
    const data=noise.getChannelData(0);
    for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
  }
  await context.resume();
  enabled=context.state==='running';
  burst(context.currentTime,.12,1600,480,.12,.9);
}
export function soundAtHit(event){
  if(!enabled||document.hidden)return;
  const now=context.currentTime;
  if(event.heal||event.restored)burst(now,.32,830,4400,.1,2);
  else if(event.damage){
    burst(now,.18,3100,540,.16,.8);
    burst(now+.008,.23,320,74,.46,.6);
    if(event.action==='unique')burst(now+.04,.34,9000,200,.23,1.3);
  }else if(event.action==='skill')burst(now,.2,4700,2150,.07,.8);
}

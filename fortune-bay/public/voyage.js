// One real-time budget per match. Animation speed never scales this clock.
// Network snapshots reset the display anchor. Local games only save the remainder.
export const voyageMs=20*60*1000;
export function mmss(ms){
 const seconds=Math.ceil(Math.max(0,ms)/1000);
 return [Math.floor(seconds/60),seconds%60].map(n=>String(n).padStart(2,'0')).join(':');
}
export function voyageClock(now=()=>performance.now()){
 let remaining=0,anchor=null;
 function left(){
  return Math.max(0,remaining-(anchor===null?0:Math.max(0,now()-anchor)));
 }
 function sync(ms,run=true){
  remaining=Math.min(voyageMs,Math.max(0,ms??voyageMs));
  anchor=run?now():null;
 }
 function running(enabled){
  if(enabled===(anchor!==null))return;
  sync(left(),enabled);
 }
 return {left,sync,running};
}

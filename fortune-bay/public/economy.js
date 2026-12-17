// New tables carry this revision in their options and saves. Never rescale
// a balance, holding or debt already recorded in an older game.
export const currentRevision=4;
export const opening=30000;
// Remains true through the entire last skipped turn, until the next action.
export const jailed=(s,p)=>!!s.charter&&p?.status==='监禁';
export const floorMin=-999999,winMax=9999999;
export const robberyMin=1000,robberyMax=4800;
export const coins=(s,amount)=>s.revision===currentRevision?10*amount:amount;
export const target=(s,amount)=>s.revision===currentRevision?opening+10*(amount-1800):amount;
const within=(v,min,max,defaultValue)=>Number.isSafeInteger(v)?Math.min(max,Math.max(min,v)):defaultValue;
export function limits({revision,floor,ceiling}){
 if(revision===currentRevision)return {revision,
  floor:within(floor,floorMin,opening-1,-15000),
  ceiling:within(ceiling,opening+1,winMax,300000)};
 return {floor:within(floor,-99999,1799,-1500),ceiling:within(ceiling,1801,999999,30000)};
}

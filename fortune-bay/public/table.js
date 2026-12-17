// Shared between the local engine and the authoritative WebSocket room.
import {limits,currentRevision,target} from './economy.js';
export const guild=['林越','智秀','诺亚','艾琳','顾衡','明珠'];
export const colors=['#dc523e','#3481d6','#9d59bd','#d78b13','#12977b','#d74a86'];
export const difficulty={friendly:'轻松',normal:'标准',expert:'精英'};
export const characters=guild;
export const validModel=k=>Number.isInteger(k)&&k>=0&&k<6;
export const pickModel=(taken,want)=>validModel(want)&&!taken.includes(want)?want:characters.findIndex((_,i)=>!taken.includes(i));

export function options(m={},n=1){
 const modern=m.edition===3,survival=modern&&m.survival===true;
 return {rounds:[12,20,32].includes(m.rounds)?m.rounds:20,
 timed:!survival&&m.timed===true,mapSize:modern?([32,56,64].includes(m.mapSize)?m.mapSize:64):m.mapSize===56?56:32,
 ...(modern?{edition:3,survival,...limits(m)}:{}),
 difficulty:Object.hasOwn(difficulty,m.difficulty)?m.difficulty:'normal',
 bots:Math.min(6-n,Math.max(0,Number.isInteger(m.bots)?m.bots:0)),
 speed:[1,2,3].includes(m.speed)?m.speed:1};
}
// Existing games keep their saved rules. Old preferences still carry names,
// difficulty and bots into the new default without changing an in-progress game.
export function newTable(prefs){
 const prior=prefs?.edition===3?{...prefs}:{bots:prefs?.bots??3,speed:prefs?.speed??2,difficulty:prefs?.difficulty};
 if(prior.edition===3&&prior.revision!==currentRevision){
  if(Number.isSafeInteger(prior.floor))prior.floor*=10;
  if(Number.isSafeInteger(prior.ceiling))prior.ceiling=prior.ceiling===30000?300000:target({revision:currentRevision},prior.ceiling);
 }
 return options({timed:true,mapSize:64,bots:3,speed:2,...prior,edition:3,revision:currentRevision});
}
export function nameOf(n,i){
 const name=typeof n==='string'?Array.from(n.trim().replace(/[<>\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g,'')).slice(0,8).join(''):'';
 return name||guild[i]+'会长';
}
export function lineup(names,cfg,models=[]){
 const row=names.slice(0,6).map((n,i)=>({name:nameOf(n,i),bot:false}));
 while(row.length<Math.min(6,names.length+cfg.bots))row.push({name:guild[row.length]+'经理',bot:true});
 if(cfg.edition===3){
  const used=[];
  for(const [i,p] of row.entries()){
   p.model=pickModel(used,p.bot?null:models[i]);used.push(p.model);
   if(p.bot||!String(names[i]||'').trim())p.name=guild[p.model]+(p.bot?'经理':'会长');
  }
 }
 return row;
}
export function timeForRoll(s){return 960+Math.abs(s.move?.steps||0)*116+(s.move?.barrier?380:180)+(s.move?.hospital!=null?1400:0);}
export function timeForBot(phase,last){
 // A seat's next action should not cut short a portal or the coin flight.
 if(phase==='roll'&&last?.a==='item'&&last.k>=6)return 1200;
 return ({roll:640,trade:1050,debt:780,buy:820,end:640})[phase]||720;
}

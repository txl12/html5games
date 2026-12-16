// Shared between the local engine and the authoritative WebSocket room.
export const guild=['赤帆','珍珠','栗子','棉花','竹青','浪花'];
export const colors=['#dc523e','#3481d6','#9d59bd','#d78b13','#12977b','#d74a86'];
export const difficulty={friendly:'轻松',normal:'标准',expert:'精英'};
export function options(m={},n=1){
 return {rounds:[12,20,32].includes(m.rounds)?m.rounds:20,
 timed:m.timed===true,mapSize:m.mapSize===56?56:32,
 difficulty:Object.hasOwn(difficulty,m.difficulty)?m.difficulty:'normal',
 bots:Math.min(6-n,Math.max(0,Number.isInteger(m.bots)?m.bots:0)),
 speed:[1,2,3].includes(m.speed)?m.speed:1};
}
// Existing games keep their saved rules. Old preferences still carry names,
// difficulty and bots into the new default without changing an in-progress game.
export function newTable(prefs){
 return options({timed:true,mapSize:56,bots:3,speed:2,...prefs});
}
export function nameOf(n,i){
 const name=typeof n==='string'?Array.from(n.trim().replace(/[<>\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g,'')).slice(0,8).join(''):'';
 return name||guild[i]+'会长';
}
export function lineup(names,cfg){
 const row=names.slice(0,6).map((n,i)=>({name:nameOf(n,i),bot:false}));
 while(row.length<Math.min(6,names.length+cfg.bots))row.push({name:guild[row.length]+'经理',bot:true});
 return row;
}
export function timeForRoll(s){return 960+Math.abs(s.move?.steps||0)*116+180;}
export function timeForBot(phase){return ({roll:640,trade:1050,debt:780,buy:820,end:640})[phase]||720;}

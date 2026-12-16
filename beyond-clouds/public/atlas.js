export const islands=[
 ['风铃港',0,100,0,135,'meadow','海图师阿岚的家。风铃记得每一个归来的人。'],
 ['千樱台',-460,152,-532,116,'sakura','春风收藏在粉色花瓣里。沿石道找到第一座风塔。'],
 ['白鲸脊',320,240,-1220,160,'frost','冰层下有一条鲸歌掠过的航路。'],
 ['穹顶神殿',1450,304,-1590,148,'ruin','云上最后的礼堂。让四座风塔同时发声。'],
 ['苔光林',-990,135,370,122,'forest','在树影深处，连脚步也染成绿色。'],
 ['琥珀沙洲',1120,72,450,104,'desert','沉在云中的砂砾结出了金色的晶体。'],
 ['星菇谷',860,82,-588,105,'glow','夜幕带来荧光，也带来寻找灯火的小生灵。'],
 ['风暴眼',-1420,266,-1130,106,'storm','被雷电围住的旧船坞，守着一封未送达的信。'],
 ['雾灯屿',-605,88,1040,66,'glow','小小灯火替远航者照亮云路。'],
 ['云帆工坊',454,147,804,79,'meadow','最巧的木匠藏起了他最得意的作品。'],
 ['落日庭',1630,184,1510,87,'sakura','西风吹来，花瓣翻过庭院的矮墙。'],
 ['观星台',-1510,182,1530,83,'ruin','有人在这里记录了流星的方向。'],
 ['极昼礁',-610,290,-1740,70,'frost','冰晶晶莹，在夜晚仍旧明亮。'],
 ['金羽岛',1700,156,-300,90,'desert','在空中升起的砂丘上歇脚。'],
 ['绿弦岛',-1770,213,-115,82,'forest','古树还在唱一支无人记得的曲子。']
].map(([name,x,y,z,r,biome,story],id)=>({id,name,x,y,z,r,biome,story}));
export const towers=[1,4,6,2];
export const sites=[];
export const resources=['木材','星晶','云鱼','花种','星砂'];
export const dock=o=>({x:o.x,y:o.y,z:o.z+o.r+17});
export function ground(o,x,z){
 const a=x/o.r,b=z/o.r;
 const weight=Math.max(0,Math.min(1,(.80-b)*3.6));
 const amp=o.biome==='frost'?1.6:1;
 return o.y+weight*amp*(Math.sin(a*5+o.id*.65)*Math.sin(b*5)*2.2+Math.cos((a+b)*4)*1.2+
     Math.sin(x*.23+z*.14)*.36+Math.max(0,-b-.08)*11+Math.abs(a)**2*6);
}
for(const o of islands){
 const add=(kind,name,u,v,extra={})=>{
   const x=u*o.r,z=v*o.r;
   sites.push({id:sites.length,island:o.id,kind,name,x,z,...extra});
 };
 if(o.id===0){
  add('guide','海图师 · 阿岚',-.035,.68);add('shop','露露的杂货铺',.19,.37);
  add('inn','风铃旅店',-.28,.20);
 }
 if(towers.includes(o.id))add('tower',['春风塔','林音塔','星灯塔','霜雪塔'][towers.indexOf(o.id)],0,-.39);
 else if(o.id===3)add('gate','天穹之门',0,-.36);
 else if(o.id!==0)add('letter','漂流的信笺',-.09,-.32);
 add('chest','失落的行李',o.id%2===0?-.61:.54,-.42);
 add('fish','云海垂钓处',.23,.79);
 const points=[[-.16,.5],[.39,.48],[-.46,-.04],[.37,.06],[.15,-.68],[-.29,-.61],[.68,-.08],[-.62,.32]];
 points.forEach(([x,z],j)=>{
  const item=[0,1,3,0,1,3,1,0][j];
  add('gather',['松木堆','星晶簇','','风铃草'][item],x,z,{item});
 });
}
export const locations=sites.map(s=>{
 const o=islands[s.island];return {...s,x:o.x+s.x,y:ground(o,s.x,s.z),z:o.z+s.z};
});
export const neighbors=islands.map(o=>locations.filter(s=>s.island===o.id));

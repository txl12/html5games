// Shared save format. The original numeric zero and absent fields mean an empty workshop.
export const slots=[
  {id:'bow',name:'船首',place:'跳板两侧的前栏杆'},
  {id:'rail',name:'舷侧',place:'甲板两侧的木台'},
  {id:'stern',name:'船尾',place:'后甲板的弧形栏杆'}
];
export const catalog=[
  ['bow','arrow','赤羽风向标',2,'红铜的尾羽随风轻摆，北风吹来时，鸟喙先知道。'],
  ['bow','orrery','日月浑仪',5,'月亮绕过黄铜星轨，一颗小小的太阳在轨道中心发光。'],
  ['bow','whale','蓝鲸引航',8,'迷你的天鲸昂起头，带着两串星光游向天际。'],
  ['rail','blooms','风铃花篮',1,'用风铃港的柳枝编成一对花篮，装满金盏菊和粉色花苞。'],
  ['rail','mill','麦田风车',4,'四片红白风帆迎风转动，飞得越快，转得越欢。'],
  ['rail','lantern','萤火宫灯',6,'翡翠屋檐下垂着一盏六角灯。入夜后，灯芯泛出暖金色。'],
  ['stern','horn','黄铜留声机',3,'唱针落在旋转的唱片上，雕花的喇叭向着来时的航线。'],
  ['stern','sakura','春日庭院',5,'将千樱台的春日留在船尾，看樱花从枝头轻轻飘落。'],
  ['stern','vessel','瓶中云雀号',9,'把一艘小小的云雀号封在玻璃罩里。它也在寻找自己的航线。']
].map(([slot,id,name,cost,story])=>({slot,id,name,cost,story}));

export function collection(s){
  const old=s.decor||{},owned=catalog.filter(o=>Array.isArray(old.owned)&&old.owned.includes(o.id)).map(o=>o.id);
  const fitted={},by={};
  for(const {id} of slots){
    const item=old.fitted?.[id];
    fitted[id]=owned.includes(item)&&catalog.some(o=>o.slot===id&&o.id===item)?item:null;
    by[id]=fitted[id]&&old.by?.[id]===1?1:0;
  }
  return {owned,fitted,by};
}

export function decorate(s,i,m){
  const fail=text=>({text,fx:'error'});
  if((i!==0&&i!==1)||s.players[i]?.land!==-1)return fail('请先回到甲板');
  if(m?.a!=='decorate'||!slots.some(o=>o.id===m.slot))return fail('未找到这个安装位置');
  const {slot,item}=m,d=collection(s),previous=d.fitted[slot];
  const choice=catalog.find(o=>o.slot===slot&&o.id===item);
  if(item!==null&&!choice)return fail('这件摆件无法装在此处');
  if(previous===item)return {text:item?'已经安放好了':'这里已经空了',fx:'click'};
  if(m.expect!==undefined&&m.expect!==previous)return fail('搭档刚改动了这里，请重新选择');
  const purchase=choice&&!d.owned.includes(item);
  if(purchase){
    const balance=s.bag[4];
    if(!Number.isSafeInteger(balance)||balance<choice.cost)
      return fail('星砂不足，还需 '+(choice.cost-(Number.isSafeInteger(balance)?balance:0))+' 枚');
    s.bag[4]-=choice.cost;
    d.owned.push(item);
  }
  d.fitted[slot]=item;d.by[slot]=i;
  s.decor=d;
  if(!choice)return {text:'已收起 · '+catalog.find(o=>o.id===previous).name,fx:'click'};
  return {text:'已安放 · '+choice.name+(purchase?'　星砂 −'+choice.cost:''),fx:'build'};
}

import {makeLayout} from './layout.js';
import {currentRevision,robberyMin,robberyMax} from './economy.js';

// Original in-game districts link each group of deeds to a listed company.
// City names are scenery. Prices and district assignments are invented for play.
const wards=[
 ['渔人湾','#159f99'],['珊瑚岸','#ee6753'],['柠檬园','#d6a126'],['蓝帆港','#4585d0'],
 ['蔷薇里','#da639a'],['橄榄岭','#64a447'],['紫罗庭','#8568c7'],['日冕湾','#ed802d']
];
const capitals='武汉 长沙 南京 成都 杭州 福州 西安 昆明 济南 合肥 广州 郑州 南昌 贵阳 海口 哈尔滨 太原 沈阳 兰州 石家庄'.split(' ');
const towns='宜昌 襄阳 泉州 无锡 宁波 绍兴 珠海 洛阳 苏州 黄石 扬州 佛山 盐城 青岛 大理 大同 威海 乐山 柳州 南通 岳阳 赣州 桂林 遵义 腾冲 沧州 自贡 延安'.split(' ');
const districts='江汉区 武昌区 汉阳区 硚口区 洪山区 江岸区 青山区 西湖区 锦江区 秦淮区 鼓楼区 天河区 岳麓区 渝中区 东湖区 雁塔区 芙蓉区 滨江区 姑苏区 南开区 老城区 江宁区 江夏区'.split(' ');
const counties='秭归县 崇阳县 嘉鱼县 阳新县 红安县 竹溪县 通山县 罗田县 兴山县 安吉县 德清县 婺源县 阳朔县 平遥县 歙县 松阳县 南澳县 永嘉县 祁门县 黟县 建水县 芦溪县 云和县 桐庐县 霞浦县 凤阳县'.split(' ');
// Equal-sized name pools preserve the original seeded shuffle and price rolls.
// The first anchorCount names in the top band always appear on the route.
const routes={
 64:{
  region:'cn',grades:['县城','街区','城市','省会'],anchorCount:1,
  names:[counties,districts,towns,capitals],
  scenes:{
   fair:'汉口江滩开市。',festival:'江城灯会开幕。',event:'长江邮船靠岸。',gift:'渡口的船家送来一只木箱。',
   expo:'江城双桥商展开幕。',works:'汉阳的工匠前来帮忙。'
  }
 },
 56:{
  region:'us',grades:['小镇','街区','城市','都会'],anchorCount:1,
  names:[
   '纳帕 卡梅尔 蒙特雷 索尔万 圣赫勒拿 索诺马 阿斯彭 韦尔 特柳赖德 帕克城 杰克逊 莫阿布 塞多纳 威廉斯 塔奥斯 弗里波特 杰罗姆 普林斯顿 马里布 康科德 巴港 棕榈滩 基韦斯特 塞勒姆 纽波特 斯托'.split(' '),
   '曼哈顿 布鲁克林 皇后区 布朗克斯 华尔街 百老汇 第五大道 苏豪区 哈莱姆区 好莱坞 威尼斯滩 比弗利山 日落大道 北滩 渔人码头 联合广场 先锋广场 国会山 灯塔山 乔治敦 法国区 南海滩 小哈瓦那'.split(' '),
   '萨凡纳 圣路易斯 波特兰 纳什维尔 匹兹堡 奥克兰 圣何塞 圣巴巴拉 圣莫尼卡 帕萨迪纳 伯克利 奥兰多 奥马哈 巴尔的摩 里士满 迈阿密 斯波坎 图森 坦帕 罗切斯特 纽瓦克 大西洋城 盐湖城 纽黑文 水牛城 里诺 安娜堡 檀香山'.split(' '),
   '纽约 洛杉矶 芝加哥 旧金山 波士顿 西雅图 华盛顿 费城 休斯敦 奥斯汀 达拉斯 亚特兰大 丹佛 圣迭戈 菲尼克斯 拉斯维加斯 底特律 新奥尔良 圣保罗 夏洛特'.split(' ')
  ],
  scenes:{
   fair:'渔人码头的周末市集开张。',festival:'新奥尔良的爵士乐队上街了。',event:'纽约港的邮差登船了。',
   gift:'自由港的货轮捎来一只礼箱。',exchange:'华尔街迎来上市敲钟仪式。',expo:'西雅图的创客展正在招募展商。'
  }
 },
 32:{
  region:'kr',grades:['郡县','街区','城市','都会'],anchorCount:3,
  names:[
   '平昌郡 加平郡 杨平郡 丹阳郡 襄阳郡 麟蹄郡 洪川郡 宝城郡 莞岛郡 珍岛郡 机张郡 江华郡 高城郡 南海郡 潭阳郡 河东郡 旌善郡 郁陵郡 咸平郡 奉化郡 清道郡 扶余郡 泰安郡 固城郡 横城郡 求礼郡'.split(' '),
   '海云台区 江南区 钟路区 龙山区 麻浦区 瑞草区 松坡区 永登浦区 广津区 城东区 江东区 江北区 铜雀区 九老区 城北区 沙下区 水营区 金井区 东莱区 南洞区 延寿区 西大门区 东大门区'.split(' '),
   '庆州 浦项 江陵 春川 木浦 丽水 统营 西归浦 安东 坡州 利川 原州 晋州 平泽 束草 安城 军山 忠州 公州 堤川 顺天 金浦 龟尾 密阳 巨济 保宁 光明 庆山'.split(' '),
   '首尔 釜山 济州 仁川 大邱 光州 大田 蔚山 水原 城南 龙仁 高阳 富川 昌原 清州 全州 天安 安山 安养 金海'.split(' ')
  ],
  scenes:{
   fair:'釜山的鱼市开张。',event:'首尔的快递员到了。',gift:'济州的果农送来一只橘子礼箱。',
   raffle:'海云台的沙滩庆典开幕。',works:'韩屋修缮队来到港口。',reverse:'海云港的潮水转向了。'
  }
 }
};
const stops={
 robbery:['打劫','#aa2536','随机掉落 '+robberyMin+'～'+robberyMax+' 金币，随即送至最近的医院，住院 1～3 回合。下一位经过且未在此停留的玩家能捡走金币。'],
 start:['起航','#178f87','经过时获 460 加每级地产 35 和一张抽奖券。与对岸银行交替领取。'],
 bank:['银行','#3372aa','经过时补给 320 加每级地产 20 和一张抽奖券。停留另领 180 加每级 25。'],
 theft:['遭窃','#8d4664','遗失钱包，扣除 220 金币。防潮堤无法阻止失窃。'],
 hospital:['医院','#d44952','住院治疗，下一次轮到你时休息一回合。'],
 jail:['监狱','#414f70','暂时收监，跳过接下来两个回合。'],
 reverse:['掉头','#9d58cc','调转行进方向。再次遇到掉头格时恢复原来的方向。'],
 fair:['市集','#ed9a42','收获一件随机道具和 70 集市收入。'],
 festival:['庆典','#d3556c','花车巡游，获得 240 和一件随机道具。'],
 event:['来信','#7389b5','打开一封商会来信，可能有收获，也可能要支付费用。'],
 gift:['宝箱','#b57bce','领取一件随机道具。'],
 tax:['关税','#c76055','缴纳 140 关税，可用防潮堤抵消。'],
 exchange:['证交所','#218665','随机获赠一家公司的 2 股股票。'],
 expo:['博览会','#c88e28','参展收入 120，每个已进驻的街区另加 45。'],
 raffle:['券亭','#ce5965','获赠 2 张嘉年华抽奖券。'],
 works:['工坊','#9369b2','免费翻修净值最高的可升级地产。没有合适地产时获得 160。']
};
const updatedDescriptions={
 start:'经过时获 4,600 加每级地产 350 和一张抽奖券。与对岸银行交替领取。',
 bank:'经过时补给 3,200 加每级地产 200 和一张抽奖券。停留另领 1,800 加每级 250。',
 theft:'遗失钱包，扣除 2,200 金币。防潮堤无法阻止失窃。',
 fair:'收获一件随机道具和 700 集市收入。',
 festival:'花车巡游，获得 2,400 和一件随机道具。',
 tax:'缴纳 1,400 关税，可用防潮堤抵消。',
 exchange:'随机获赠一家公司的 20 股股票。',
 expo:'参展收入 1,200，每个已进驻的街区另加 450。',
 works:'免费翻修净值最高的可升级地产。没有合适地产时获得 1,600。'
};
export function buildAtlas(size=64,seed,revision){
 const fresh=revision===currentRevision;
 if(![32,56,64].includes(size))throw RangeError('未知地图');
 let x=(seed>>>0)^0xabc871e9;
 // Map rolls do not consume or disclose the server dice stream.
 function pick(n){
  let a=x=(x+0x6d2b79f5)|0;
  a=Math.imul(a^a>>>15,a|1);a^=a+Math.imul(a^a>>>7,a|61);
  return Math.floor(((a^a>>>14)>>>0)*n/4294967296);
 }
 function shuffle(list){
  const a=list.slice();
  for(let j=a.length-1;j>0;j--){const k=pick(j+1);[a[k],a[j]]=[a[j],a[k]];}
  return a;
 }
 const layout=fresh?makeLayout(size,seed):null;
 const fixed=new Map([[0,'start'],[size/2,'bank']]);
 const needed=['theft','jail','hospital','reverse','event','tax','fair','gift','works','raffle'];
 if(size>=56)needed.push('exchange','expo','festival','reverse');
 if(fresh){
  // Keep parcel counts unchanged. The new stop replaces a duplicate theft
  // or one of the two item stops, never the hospital, jail or bank.
  if(size===64)needed.push('hospital','robbery','tax','event');
  else needed[needed.indexOf(pick(2)?'gift':'fair')]='robbery';
 }else if(size===64){
  needed.push('hospital','theft','tax','event');
  const central=shuffle(['reverse','expo']);
  for(const [k,id] of [8,40].entries()){
   fixed.set(id,central[k]);needed.splice(needed.indexOf(central[k]),1);
  }
 }
 const pool=shuffle(needed);
 // Disperse special stops among parcels, with a protected departure on each bank.
 for(let q=0;q<4;q++){
  const stride=size/4,base=q*stride,n=pool.length/(4-q);
  const positions=Array.from({length:stride},(_,i)=>base+i)
   .filter(i=>!fixed.has(i)&&i!==1&&i!==size/2+1);
  const count=Math.round(n);
  for(let j=0;j<count;j++){
   const start=Math.floor(j*positions.length/count),end=Math.floor((j+1)*positions.length/count);
   fixed.set(positions[start+pick(end-start)],pool.pop());
  }
 }
 const slots=size-fixed.size;
 const {region,grades,names,anchorCount,scenes}=routes[size];
 const groups=shuffle(wards),anchors=names[3].slice(0,anchorCount);
 const otherCities=shuffle(names[3].slice(1)).filter(name=>!anchors.includes(name));
 const cities=shuffle([...anchors,...otherCities.slice(0,8-anchorCount)]);
 const piles=names.slice(0,3).map(shuffle);
 const prices=fresh?[[600,17],[2500,14],[4100,17],[6200,29]]:[[140,11],[270,11],[390,12],[560,15]];
 const parcels=[];
 for(let j=0;j<8;j++){
  const count=Math.floor(slots/8)+Number(j<slots%8);
  const [group,color]=groups[j];
  const tiers=count===3?[3,0,1+j%2]:[3,0,1,2,0,1].slice(0,count);
  for(const tier of shuffle(tiers)){
   const name=tier===3?cities[j]:piles[tier].pop();
   const grade=grades[tier];
   const bargain=fresh&&tier===0&&j===0;
   const price=prices[tier][0]+pick(bargain?4:prices[tier][1])*(fresh?100:10);
   parcels.push({kind:'land',name,group,color,grade,tier,price,
    desc:grade+' · '+group+'　集齐本街区 '+count+' 处地产可获得额外租金加成。'});
  }
 }
 return Array.from({length:size},(_,id)=>{
  const place=layout?{id,region,xy:layout.points[id],...(id===0?{routeName:layout.name}:{})}:
   {id,region,bridge:size===64&&(id>=6&&id<=10||id>=38&&id<=42)};
  const kind=fixed.get(id);
  if(!kind)return {...place,...parcels.shift()};
  const [name,color,desc]=stops[kind];
  return {...place,kind,name,color,desc:(scenes[kind]||'')+(fresh?updatedDescriptions[kind]??desc:desc),price:0,group:''};
 });
}

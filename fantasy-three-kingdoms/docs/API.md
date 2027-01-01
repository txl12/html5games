# 烽火将星 · 前后端约定 v3.1

同源 Cookie 会话，UTF-8。GET /api/state 可匿名取得资料。其他操作统一 POST /api/ 下列路径，Content-Type application/json。成功统一返回完整 state。失败返回 HTTP 4xx 与 {"error":"中文提示"}，409 时刷新状态。只发送约定字段。

## 军营

- register、login 接受 {account,password}。账号 3 至 24 个英文字母、数字或下划线，大小写无关。口令 6 至 72 字符。注册即登录。logout 接受 {}。
- create 接受 {name,job,deputy,formation}，每账号一角色，名字为 2 至 10 个汉字、英文字母或数字。vanguard 为武士，scholar 为文人，ranger 为异人。
- setup 接受 {deputies,formation}。deputies 是按出战顺序排列的副将 ID 数组，至少一人，不得重复。兼容单副将 {deputy,formation}。阵型为 wedge、wall 或 wind。
- train 接受 {stat}。allyTrain 接受 {deputy,stat}，缺省 deputy 为首个副将。stat 为 atk、mag、def、spd、hp 之一。每次消耗 1 点。
- allyRebirth 接受 {deputy,job,revision}。传当前副将记录中的 revision，副将满级且转世次数低于主将转职次数时可免费转为其他职业。转世后回到 1 级并重置该轮加点，保留资质、成长、无双和各职业专技熟练度。重复请求返回 409。
- maxLevel 接受 {}。测试功能将主将及当前上阵副将升至 60 级，专技、被动升至 10 级。已有加点保留，重复点击不会额外发点。启动参数 --no-test-tools 禁止此操作且保留进度。
- progress 接受 {revision,op,key}。依据 player.progress.groups 提供的操作转职或培养坐骑、天赋石和装备宝石。转职保留等级、已加点和熟练度，重新计算职业属性与技能。
- 真副将由数据库评定，旧 quality 接口返回 409。以上军营更改只能在对战和房间外进行。

## 编队

player.deputies 为上阵数组，player.deputy 与 player.ally 为首名副将 ID 和详情，player.deputyData[id] 保存所有副将的独立资料。player.maxDeputies 表示目前上限。30 级前一人，其中 20 至 29 级为暂定。30 至 39 级两人，40 级起三人。player.transferCount 为主将转职历程条数。未转职时副将最高等级为主将等级加 10，转职后解除等级差。副将转世历程条数始终不得超过主将转职历程条数。保存编队、开战、创建或加入约战、测试满级时都会校验。

## 战斗

- start 接受 {stage}。stage 为 easy、normal 或 hard。已结束的 battle 保留至下一次开战。
- turn 接受 {id,round,orders}。orders 包含己方全部存活成员各一条 {actor,action,target}。actor 为 hero、ally、ally2、ally3 之一，对面依次为 e1 至 e4。行动只能为 attack、guard、skill。主动技能按 target 指定 enemy、self 或 friend 类别中的存活目标，防御须指定自己。阵亡者不得下令。原目标在结算时已阵亡会自动追击同侧下一人。
- retreat 接受 {id,round}。撤退计负场，无成长收益。GET /api/replay?id=战斗编号 可重演本人已结束的单人战局。双人协议见 [DUEL.md](DUEL.md)。

## 公开状态

state 含 account、player、battle、room、catalog。未登录时 account、player、battle、room 均为 null。新账号建角前 player 为空。catalog 返回 jobs、deputies、enemies、stats、stages、formations、progress、testTools、maxLevel、maxSkill。

- 主将及副将均含 name、job、level、xp、nextXp、points、added、base、growth、stats、resist、skill、unique。stats 含阵型与适用的装备加成。resist 为额外法伤减免百分数。副将另含 aptitudes、growthRate、trueGeneral、distinction、history、revision。
- battle 含 id、stage、round、status、units、log、reward。status 为 active、win、lose，约战还支持 draw。round 为待提交轮次，结束后停在最后一轮。
- unit 含 id、kind、side、name、job、level、hp、maxHp、mp、maxMp、atk、mag、def、spd、effects、actions、skill、unique。side 为 us 或 them。行动消耗看 mp。skill 含命中率 hit、熟练度 xp、下级门槛 nextXp 和等级 level。unique 为被动无双，含中文条件 trigger、概率 chance、单轮上限 limit、level、xp、nextXp、desc。
- log 每条含 round、text、actor、target、action、damage、heal。action 为 unique 时表示自动触发【无双】。reward 在战斗结束后返回主将与各上阵副将的经验和升级信息。

## 被动无双计时

- 本次 API 只增加返回字段，战斗请求保持原约定。主将、副将、敌人的 unique 详情均可读取 durationText。逐将说明、来源和判定顺序见 [UNIQUE.md](UNIQUE.md)。
- durationKind 为 instant、timed、permanent 或 pending，durationRounds 依次为 0、正整数、null 或 null。effectName、guardPct、stacking 和 maxStacks 表示附加状态名、单层减伤百分数、再触发处理和层数上限。各项原作时长尚未核实，sourceStatus 为 unverified。
- unit.effects 中 source 为 unique 的状态含 name、turns、stacks 和 guardPct。turns 为下回合开始时剩余轮数，常驻为 null。这里的 guardPct 为叠加后的总量。log.action 为 uniqueStatus 时表示持续状态变化，用 actor 定位角色。追击与治疗仍使用 unique。
- 当前战局整数规则版本为 4。旧版 2、3 战斗的 unit.unique 可能不含 durationKind 等计时字段，按已开局的原快照显示，不用新 catalog 回填战局。

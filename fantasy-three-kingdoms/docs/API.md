# 烽火将星 · 前后端约定 v0.3.4

同源 Cookie 会话，UTF-8。GET /api/state 可匿名取得资料。其他操作统一 POST /api/ 下列路径，Content-Type application/json。成功统一返回完整 state。失败返回 HTTP 4xx 与 {"error":"中文提示"}，409 时刷新状态。只发送约定字段。

## 军营

- register、login 接受 {account,password}。账号 3 至 24 个英文字母、数字或下划线，大小写无关。口令 6 至 72 字符。注册即登录。logout 接受 {}。
- create 接受 {name,job,deputy,formation,gender}，gender 可取 male 或 female。兼容省略 gender 的旧请求，未选性别时返回 null。每账号一角色，名字为 2 至 10 个汉字、英文字母或数字。vanguard 为武士，scholar 为文人，ranger 为异人。
- setup 接受 {deputies,formation}。deputies 是按出战顺序排列的副将 ID 数组，至少一人，不得重复。兼容单副将 {deputy,formation}。阵型为 wedge、wall 或 wind。
- train 接受 {stat}。allyTrain 接受 {deputy,stat}，缺省 deputy 为首个副将。stat 为 atk、mag、def、spd、hp 之一。每次消耗 1 点。
- allyRebirth 接受 {deputy,job,revision}。传当前副将记录中的 revision，副将满级且转世次数低于主将转职次数时可免费转为其他职业。转世后回到 1 级并重置该轮加点，保留资质、成长、无双和各职业专技熟练度。重复请求返回 409。
- maxLevel 接受 {}。测试功能将主将及当前上阵副将升至 60 级，专技、被动升至 10 级。已有加点保留，重复点击不会额外发点。启动参数 --no-test-tools 禁止此操作且保留进度。
- progress 接受 {revision,op,key}。依据 player.progress.groups 提供的操作转职或培养坐骑、天赋石和装备宝石。转职保留等级、已加点和熟练度，重新计算职业属性与技能。
- 真副将由数据库评定，旧 quality 接口返回 409。以上军营更改只能在对战和房间外进行。

## 主将性别和招式

- gender 接受 {gender}，仅允许未选角色在军营补选一次。服务端不根据职业或立绘代选。关羽、赵云与黄月英的 gender 由模板指定，转世不变。
- technique 接受 {op,id,revision}。op 为 learn 或 equip，id 取自 player.techniques.options，revision 取自 player.techniques.revision。仅能在军营学习或装备本职业、本人性别可用的技能。试验期学习免费。装备 default 可换回原有专技。重复或过期请求返回 409。出战期间或约战房间内不能改动。
- player.techniques 中 equipped 为当前职业已装备招式，learned 为跨职业已学 ID 列表，options 为当前职业初始技能与本职业可学习的选项。每项用 learned、equipped、allowed 控制按钮。专技分别累计熟练度，结算时只提升当前装备的招式。转职保留档案与各职业装备选择。转回原职业后恢复原选择。
- catalog.techniques 共 16 项。gender 为 male、female 或 any。sourceGender 和 accessSource 区分旧渠道明确标注的六项与项目暂时开放的十项。后者的 sourceGender 为 null。B3 指[资料核对表](REFERENCE-AUDIT.md)中的历史渠道，数值、持续轮次与学习方式均为试验设定。

## 编队

player.deputies 为上阵数组，player.deputy 与 player.ally 为首名副将 ID 和详情，player.deputyData[id] 保存所有副将的独立资料。player.maxDeputies 表示目前上限。30 级前一人，其中 20 至 29 级为暂定。30 至 39 级两人，40 级起三人。player.transferCount 为主将转职历程条数。未转职时副将最高等级为主将等级加 10，转职后解除等级差。副将转世历程条数始终不得超过主将转职历程条数。保存编队、开战、创建或加入约战、测试满级时都会校验。

## 战斗

- start 接受 {stage}。stage 为 easy、normal 或 hard。已结束的 battle 保留至下一次开战。
- turn 接受 {id,round,orders}。orders 包含己方全部存活成员各一条 {actor,action,target}。actor 为 hero、ally、ally2、ally3 之一，对面依次为 e1 至 e4。常规指令为 attack、guard、skill。主动技能按 target 指定 enemy、self 或 friend 类别中的存活目标。不动使用 guard 并指定自己。阵亡者不得下令。攻击和技能原目标阵亡时自动选择同侧存活者。用药使用下述专用格式。
- retreat 接受 {id,round}。撤退计负场，无成长收益。GET /api/replay?id=战斗编号 可重演本人已结束的单人战局。双人协议见 [DUEL.md](DUEL.md)。

## 规则 7 的增量

新局 state.timer 包含 deadline（服务器 Unix 毫秒）、seconds（60）、fallback。过期不接收新指令，后台自动结算。前端无需申请代行。动作日志新增 techniqueId、miss 与毁天灭地的 phase。自动回合含 timeout 事件。详见[服务端计时与兼容性](HANDOFF34.md)。

## 规则版本 6 的指令与事件

- 下令仍只传 action=skill，服务端根据开战时的招式结算。附加 techniqueId、伤害、耗精等字段会被拒绝。unit.skill.techniqueId 在装备学习的招式时给出。
- unit.allowedActions 为当前人物允许的指令 ID，还需按精力与目标检查。乱、封时提交 guard 作为完整指令的一部分。乱在结算时随机普攻其他在场者，封跳过行动。围允许 guard 和主将用药，受到直接攻击后解除。三者均允许未被限制的队友代为用药。旧战局没有 allowedActions 时沿用原指令判定。
- 新战报在有效 actor 上记录 actorHp、actorMp，有效 target 上记录 targetHp、targetMp，均为该事件发生时的数值。毒发记为 poison，在轮初先于人物行动。双方同时毒发且全员退场时约战判平。
- 旧战局沿用原规则与原始日志。版本 5 的未决约战保留已锁指令。历史重放不受此后补选性别或新学招式影响。

## 公开状态

state 含 account、player、battle、room、catalog。未登录时 account、player、battle、room 均为 null。新账号建角前 player 为空。catalog 返回 jobs、deputies、enemies、stats、stages、formations、progress、medicines、testTools、maxLevel、maxSkill。

- 主将及副将均含 name、job、level、xp、nextXp、points、added、base、growth、stats、resist、skill、unique。stats 含阵型与适用的装备加成。resist 为额外法伤减免百分数。副将另含 aptitudes、growthRate、trueGeneral、distinction、history、revision。
- battle 含 id、stage、round、status、units、log、reward。status 为 active、win、lose，约战还支持 draw。round 为待提交轮次，结束后停在最后一轮。
- unit 含 id、kind、side、name、job、level、hp、maxHp、mp、maxMp、atk、mag、def、spd、effects、actions、skill、unique。side 为 us 或 them。行动消耗看 mp。skill 含命中率 hit、熟练度 xp、下级门槛 nextXp 和等级 level。unique 为被动无双，含中文条件 trigger、概率 chance、单轮上限 limit、level、xp、nextXp、desc。
- log 每条含 round、text、actor、target、action、damage、heal。action 为 unique 时表示自动触发【无双】。reward 在战斗结束后返回主将与各上阵副将的经验和升级信息。

## 精力与用药

- 新战局规则版本为 7，使用版本 5 引入的精力快照。以 unit.actions 为指令列表，客户端不得传入消耗、药量或库存。每条 action 的 mp 表示所需精力，restoreMp 为行动自带回复量，受 maxMp 限制。mpSource 与 restoreMpSource 分别标明来源。user 为玩家确认，pending 为待核试验参数，project 为本项目设定，legacy 为旧局规则。unit.unique 不可主动选择，触发不耗精力。
- 普攻 attack 零耗，精力为 0 仍可用。guard 仅本轮不动，无先手、减伤、回精或其他加成。旧版 guard 仍是旧防御，按当局返回的 name、desc 和数值显示。专技消耗与普攻是否回复均待核。专技精力不足时服务端拒绝整组指令。
- 主将有 medicine 行动时可提交 `{"actor":"hero","action":"medicine","item":"hp","target":"ally"}`。item 为 hp 或 mp，target 是己方存活单位，也可以是本人。出手时恢复药品对应资源，占一次行动。提交时资源已满、药品用尽或额外修改字段会被拒绝。结算前目标倒下或被补满则不换目标、不消耗药品。物品不会触发无双。
- player.inventory 是演武库存，catalog.medicines 为当前药品定义。当局用 battle.medicines 和 battle.supplies.us，含 hp 和 mp 的剩余数量。约战使用双方独立的临时药包。旧战局没有 supplies，不开放用药。log.action 为 medicine 的战报增加 item 与 restored，后者为实际恢复量。仅气血药恢复写入 heal。
- 玩家转职和加点不会重写旧战局的行动规则。新战局冻结精力上限、消耗与回复、药品定义与初始库存，结算和重新演算使用同一份规则。详见[对战存档](COMBAT.md)。

## 被动无双计时

- 主将、副将、敌人的 unique 详情均可读取 durationText。逐将说明、来源和判定顺序见 [UNIQUE.md](UNIQUE.md)。
- durationKind 为 instant、timed、permanent 或 pending，durationRounds 依次为 0、正整数、null 或 null。effectName、guardPct、stacking 和 maxStacks 表示附加状态名、单层减伤百分数、再触发处理和层数上限。各项原作时长尚未核实，sourceStatus 为 unverified。
- unit.effects 中 source 为 unique 的状态含 name、turns、stacks 和 guardPct。turns 为下回合开始时剩余轮数，常驻为 null。这里的 guardPct 为叠加后的总量。log.action 为 uniqueStatus 时表示持续状态变化，用 actor 定位角色。追击与治疗仍使用 unique。
- 旧版 2、3 战斗的 unit.unique 可能不含 durationKind 等计时字段，按已开局的原快照显示，不用新 catalog 回填战局。

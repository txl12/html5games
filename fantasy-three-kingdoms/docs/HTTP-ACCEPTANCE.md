# 烽火将星 · 编队与战斗 HTTP 验收

以 `v0.3.1`（`4200cb5`，战局版本 4）为基线。新增四项测试，沿用已有的 44 项测试。本次只增加验收和记录，保留原战斗数值与存档格式。

## 复测

在工程根目录使用 Python 3.10 或更高版本执行。第一条单独输出边界样本，第二条运行全套测试。仅使用标准库。

~~~sh
python tests/test_roster_http.py -v
python -m unittest discover -s tests -v
~~~

[新增测试](../tests/test_roster_http.py)在临时目录通过 HTTP 创建两个账号，退出服务后复制一次性资料库。为直接触达等级边界、构造正常玩法无法写入的异常旧档，仅在临时副本离线准备等级和历程。固定赵云五项资质 94%、成长 90%，便于复测技能消耗。随后在独立进程启动原版 `server.py --port 0`，两个客户端用独立 Cookie 访问环回地址。测试只通过 HTTP 返回值和重新查询的状态判断结果。测试过程中不修改服务，不接触试玩库。其余验收沿用原测试内的独立临时库和本机 HTTP 服务。

[逐项返回记录](../proof/roster-http.log)每行一个 JSON 对象，不含登录凭证、会话或房间号。[完整回归](../proof/roster-regression.log)包含测试名与通过情况。

## 规则与测试对应

席位、首次转职前的等级差、主副转职次数和同库评真采用玩家提出的约束。20 至 29 级暂沿用 1 席。综合初值权重和完全同分时并列处理按当前项目约定。详见[编队说明](ROSTER.md)。

|测试覆盖|实测结果|验收入口|
|---|---|---|
|席位及开战阵容，新增|19、20、29、30、39、40 级的副将上限依次为 1、1、1、2、2、3。逐级多带一人均返回 400，状态未更改。合法阵容保存并出战，双方人数匹配。|RosterHTTP.test_capacity_boundary_creates_exact_pve_lineup|
|等级差与转后席位，新增|30 级主将携 40 级赵云可开战。再选 41 级关羽返回 400。通过培养接口转职一次后可带 41 级与 60 级副将，携三名仍被拒。演武、约战己方与对方视图均显示 30、41、60 级。|RosterHTTP.test_gap_before_and_after_transfer_in_pve_and_duel|
|第二席转世超限，新增|主副次数分别为 0 与 1、1 与 2 时，编队、演武、测试满级、建房、入房均返回 400。十次拒绝均未改动状态。换下违规副将后可以加入同一房间。|RosterHTTP.test_extra_rebirth_in_second_slot_blocks_all_entry_points|
|超额等级与满级，已有|首席高出 11 级时不能开战、满级或建房。加入时复验双方阵容，房主或挑战方违规均拒绝。|[RoomTests.test_party_requirements_checked_when_host_guest_and_solo](../tests/test_duel.py)|
|合法转世与重复操作，已有|主将转职一次后满级副将可转世一次并开战。重复提交旧历程版本返回 409。再次满级也不能多转一次。关闭满级功能返回 403，历史进度保留。|[UpgradeHTTP.test_rebirth_requires_cap_revision_and_separate_mastery](../tests/test_v2.py)|
|同库成长与并列，已有|用固定抽取样本建角。成长 97%、资质 90% 优先于成长 96%、资质 94%。两名赵云同为 95% 成长、94% 资质时同时获真。加入同成长更高资质样本后两人失去称号。已开战快照不变。|[DistinctionHTTP.test_own_view_updates_frozen_battle_never_changes 与 test_tied_profiles_and_better_score](../tests/test_distinction.py)|
|全员锁定，已有|四人漏单、重复角色返回 400。约战首方提交后对手战况不变。已锁定方重复提交返回 409。重连恢复原状态，超时未下令方逐人补防，计时仅扣一次。|[RoomTests.test_party_limits_and_pve_order_completeness、test_four_against_four_private_round_and_uneven_match、test_pending_private_restart_timeout_and_claim 与 test_pending_and_timeout_only_tick_once_for_both_views](../tests/test_duel.py)|
|跨账号隔离，已有|另一账号不能提交本人的演武指令或读取本人的回放，分别返回 409 和 404。第三人无法代为提交约战指令或关闭房间。|[HTTPTests.test_isolation_persistence_restart_victory_and_replay](../tests/test_game.py) 与 [RoomTests.test_join_race_third_party_and_duplicate_submission](../tests/test_duel.py)|
|资源和战果去重，已有|并发培养同一坐骑，一次 200、一次 409，军资余额 88，修订号只增加一次。胜局已写入而回包丢失时，重发末轮返回 409，胜场和奖励均只记一次。|[ProgressHTTP.test_repeated_request_and_spoofed_fields](../tests/test_progress.py) 与 [RecoveryTest.test_after_commit_without_ack](../tests/test_recovery.py)|

目前只有三名不同副将。40 级的第四席请求重复使用首位副将，断言服务端首先给出超额提示。该项验证了席位上限，未实测四个不同模板。0 级仅由引擎边界测试覆盖，建角从 1 级开始。

## 专技消耗差异与回放

[2022 年渠道副将说明](https://www.9game.cn/hfhxsg2/6572890.html)描述副将智力与精力有关，熟练提高会增加精力消耗。[同年属性说明](https://www.9game.cn/hfhxsg2/6588751.html)将体质关联气血、防御，智力关联精力，力量关联攻击，敏捷关联出手先后。两页署名 GM、来源 CP。旧渠道描述无法单独确认当前版本的公式和数值。

新增 `RosterHTTP.test_advertised_cost_matches_spend_and_replay_across_training`。每次新开演武，武士与赵云首轮各对一个目标施展专技。用回合前后精力差核实服务端展示的消耗，结束后逐场重演已有战局，核对完整战报。

|状态|武士智谋|赵云智谋|各自精力上限|各自专技实耗|
|---|---:|---:|---:|---:|
|初始，专技 1 级|17|21|60|24|
|测试满级，专技 10 级|76|127|60|20|
|各分配 1 点智谋后|79|130|60|20|

当前试玩版使用五项直接属性，智谋加点不提高精力上限，专技升级降低耗精。表中升级通过测试功能同时提高角色和技能等级，未单独隔离熟练度。当前测试断言展示消耗等于实际消耗，不将这些试玩值固化为未来规则。

若后续变更耗精或属性映射，需先保留版本 4 的已开局行动和回放样本，增加跨版本续局、精力恰好够用与少 1 点、失败不扣资源以及双方约战相同判定的测试。本次只核验同版本内加点与升级前后的回放。逐将无双时长、20 至 29 级席位、转世抗性继承、真副将评分权重均未因上述旧渠道记录而调整。

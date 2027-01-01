# 核对本项目的战斗规则

先按变更范围打开[规则差异表](../../../../docs/REFERENCE-AUDIT.md)，需要按编号筛选时读[证据索引](../../../../docs/reference-evidence.json)。项目根目录相对于本文件为 `../../../..`。索引以 `scope.baseline` 和 `scope.rulesVersion` 标明所比较的项目版本。用当前代码和实测更新结论，别把这两个编号当作原游戏版本。

## 证据怎么读

- `rules[].id` 是稳定编号，`sources` 关联来源表和网页日期。`releases` 的商店条目按每段说明下方的日期和版本配对。相同文章的转载合并判断。
- 玩家最新指示决定项目行为。原作事实依据 A 级官方说明，其次为 B 级渠道历史资料、C 级玩家材料。D 是待查线索，X 已排除。旧渠道出过同名城建玩法，核对开发者、游戏形态、条目时间和人物变体。不要凭专区名称把整页都认定为官方机制。
- `passives` 按人物或变体记录，`projectSkill` 只指原创技能。原作名称、触发、时长或叠层为 `null` 代表未核实。实际战斗须结合 `durationKind` 区分瞬发、计时、常驻和待核。不能用商店动画、普通专技状态时长、每轮触发次数推定无双持续期。
- 发现冲突时写清来源、版本、谁确认了什么、现版如何处理。更新同编号的 Markdown 和 JSON，保留旧局重放所需的规则版本。新增原作资料只写事实摘要，附公开页面和日期。无法核实的渠道写入 `searchGaps`，不填假链接。

## 选取验收入口

|问题|查证|验证|
|---|---|---|
|P0-01 至 P0-04 席位、转数、真副将和完整指令|[编队说明](../../../../docs/ROSTER.md)、[评定配置](../../../../distinction.json)|[HTTP 边界](../../../../tests/test_roster_http.py)、[同库评定](../../../../tests/test_distinction.py)、[双人战斗](../../../../tests/test_duel.py)|
|P0-05 被动触发和计时|[无双规则](../../../../docs/UNIQUE.md)、[战斗表](../../../../rules.json)|[引擎与重启](../../../../tests/test_v2.py)、[实战计时](../../../../tests/browser_passives.py)|
|P0-06、P2 经验发放与培养消费|[养成说明](../../../../docs/PROGRESS.md)、[培养配置](../../../../progress.json)|[并发消费](../../../../tests/test_progress.py)、[掉包恢复](../../../../tests/test_recovery.py)|
|P1 属性、职业、控场与耗精|[机制核对](../../../../docs/MECHANICS.md)、[真实请求资料](../../../../docs/HTTP-ACCEPTANCE.md)|比较技能面板、服务端实扣和战报，再以相同种子重演|

从项目根目录按编号查询摘要和来源，示例为熟练度与精力。

~~~sh
python -c "import json,pathlib; d=json.loads(pathlib.Path('docs/reference-evidence.json').read_text(encoding='utf-8')); r=next(x for x in d['rules'] if x['id']=='P1-04'); print(r['summary'],r['decision']); print([s['url'] for s in d['sources'] if s['id'] in r['sources'] and s['url']])"
~~~

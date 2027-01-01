---
name: fantasy-three-kingdoms
description: 在烽火将星 HTML5 三国对战项目中核对参考玩法、迭代主副将养成与回合战斗、验证存档和双端约战、生成独立可回滚发行包。适用于本目录的开发、验收或发布准备。
---

# 烽火将星

从本文件上三级目录进入游戏工程。确认同时存在 `engine.py`、`rules.json`、`web/game.js`，记录规则版本与 Git 基线。范围限定在本游戏目录。若已打开对战，按现有版本恢复并保留其确定性重演。

## 按工作选资料

- 生成、导入及审核角色图集时使用 [三国角色美术技能](../three-kingdoms-art/SKILL.md)。按[副将扩充与复核](../../../docs/HANDOFF35.md)验证战场与资料。

- 核实玩法时先读 [来源与判定](references/evidence.md)，对照工程内 [配置差异](../../../docs/MECHANICS.md)、[编队](../../../docs/ROSTER.md) 和 [无双时长](../../../docs/UNIQUE.md)。产品决策以用户最新明确规则为准。标明可查证的游戏版本、资料日期和证据等级，区分玩家要求、官方记录与试验值。历史人物可保留。美术、界面、台词和数据独立制作，记录出处和哈希至 `web/assets/manifest.json`。
- 分工时读 [统筹与派发](references/coordination.md)。以一个可操作场景、改动范围和验收证据交接。需要复查时使用独立账号与临时数据库。先打通对战和成长，再按授权扩展其他玩法。
- 单机用 `python play.py`。服务端入口、输入约束和回放协议见 [API](../../../docs/API.md)。双人房间见 [DUEL](../../../docs/DUEL.md)。客户端只提交合法意图，服务端校验所有权、编队、可行动成员、对象、回合与修订号，按速度等规则结算。无双只由事件触发。明确持续回合是否含触发轮，锁定等待、重试和重连不能额外扣轮。
- 培养消费、发奖、记录回合在同一事务中完成。数据库升级先用 `backup_save.py` 对本项目库做独立快照，以副本在新实例验证迁移、隔离、旧战局重演和新写入。不要把会话、数据库、凭据或私人资料加入源码或部署包。

## 验证

从游戏目录运行相关测试。浏览器测试需安装 Python Playwright 和 Chromium，网关测试另需 `deploy/requirements.txt`。所有命令使用测试账号。

```sh
python -m unittest discover -s tests -v
python tests/test_recovery.py --browser -v
python tests/browser_pve.py --proof .cache/pve
python tests/browser_duel.py --full --proof .cache/duel
python tests/browser_passives.py --proof .cache/passives
python tests/browser_art.py --proof .cache/layout
python tests/browser_gateway.py
```

按修改范围选择测试。验证副将转世次数相等时可出战，需包含 tests/test_v2.py 中的 test_rebirth_requires_cap_revision_and_separate_mastery。涉及规则或数据升级时跑全套服务测试和掉包恢复。最后一击丢响应后，原库重启仍应认旧会话，重发返回 409 且仅计一胜一奖。去除会话的快照恢复后，旧凭据才返回 401，重新登录应恢复同一结果。详细验收可在临时副本加 --keep-backup，并从私有快照另查军资及主副将熟练度。恢复测试可用 CHROMIUM_PATH 指向已有 Chromium。用两个隔离浏览器验证双方整队锁令、断线续局和胜负，横竖屏检查时长、目标、操作按键及战报。报告实测环境，区分模拟视口与实体手机。

## 打包与交付

先审查已跟踪文件、工作区和变更范围。以独立提交为基线运行 `python release.py <新标签或提交号>`，用 `python tests/check_release.py .cache/deliver/Fantasy-Three-Kingdoms-<同一版本>-server.zip` 实启解包结果。分别保存源码、运行包和私有快照，记录版本、SHA-256、尺寸和恢复步骤。

使用 [部署手册](../../../deploy/README.md)。单进程、独立 SQLite、环回端口，保留 `/fantasy-three-kingdoms/` 前缀。公网关闭试炼工具，核对 HTTPS 同源登录、健康检查版本、资源占用与相邻服务。仅在有部署授权时切换此项目入口。回滚时保留故障库，切回前一发行目录和兼容快照副本。

GitHub 同步仅从指定 Windows 本机用已有凭据执行。确认仓库和独立 feature 分支、无额外暂存文件，再按授权推送。核对远端提交号。中断先检查目标，避免重复发布。仅在实测成功后报告上线，列明未核实规则及未运行的验收。

当前版本请先读 [v0.3.4 交接与复测](HANDOFF34.md)。以下记录仅适用于旧发行版。

# v0.3.3 视觉与战斗交接

项目根目录包含 Play.cmd、server.py 和 gateway.py。仅在本游戏目录工作。场景优先，保留旧局和数据库。现网切换由运营者另行验收处理。

1. 从干净源码启动 `python play.py`。创建男异人，在主将招式学习并装备五雷轰顶，调整阵容为赵云，打长坂截营。前两轮可观察攻击、受击和无双。要看黄月英，单独换她出战。仅本地试验环境可用满级工具，同时派出赵云和黄月英。军令切换试装、音效和减少动效。
2. [战斗事件](BATTLE_FX.md)以服务端日志为准。客户端 game.js 只把战报按顺序交给 battle-fx.js 和 battle-sound.js，禁止前端重算伤害或扣库存。每条命中只调用一次 impact。武器和飘带锚点在 anchors。姿势切换使用 art-lab/poses.css。已有两套双姿态角色和六位单姿态主将。静态图与独立矢量光效分层实现，未进行全身骨骼绑定。
3. [双姿态武将](ART32.md)和[男女主将](ART33.md)记录各自提示和来源。仅用本项目原创资源，原稿在相应版本的独立验证归档，生产只加载 WebP。后续优先加强两名副将的持械动作、散发与衣摆分层，校验移动端实战后再扩展其他人物。未核实的持续时间和性别差异见[资料记录](REFERENCE-AUDIT.md)。
4. 从 README 复跑回归。重点看 `tests/browser_events.py --record`、`tests/browser_costume.py`、`tests/browser_duel.py --full`、`tests/test_recovery.py --browser -v`。证据见 proof/clients-v33.json、proof/gender-v33.json、proof/techniques-regression.log。用浏览器视口测手机，仍需实体设备验证。
5. 只在指定 Windows 设备通过现有 Git 凭据推送 feature/fantasy-three-kingdoms。切勿上传数据库、会话、口令或测试角色数据。独立版本目录、备份、健康检查和回滚参见[部署手册](../deploy/README.md)。每个归档内有 RELEASE-COMMIT 和 SHA256SUMS。运行 `python release.py HEAD` 写入 .cache/deliver，使用 `python tests/check_release.py <server.zip>` 在临时目录复核。若上次归档已存在，用新提交号作为参数，保留旧包。

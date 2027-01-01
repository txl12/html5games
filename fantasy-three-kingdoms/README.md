# 烽火将星

一款原创汉末题材 HTML5 回合制对战游戏。每名玩家可带一至三位副将，选择阵型，分别下令。可单人演武，或用两个独立浏览器会话约战。没有广告、付费、地图或跑环。

## 快速开始

1. 解压整个目录，使用 Python 3.10 或更高版本。游戏本身只用标准库，浏览器无需联网下载资源。
2. Windows 双击 `Play.cmd`，或在此目录执行 `python play.py`。浏览器会打开可用的本机端口。保留终端窗口，退出时按 Ctrl+C。也可用 `python server.py` 固定开启 [本机入口](http://127.0.0.1:8765/)。
3. 创建新账号并记住专用口令，选择职业和主将名。一个账号对应一名主将。军营可选关羽、赵云或黄月英随行，选择锋矢、鱼鳞或雁行阵。
4. 点击「渡口初战」和「出战」。点主将或副将头像，切换一人本回合的招式。点战场人物或目标名选敌。「执行回合」同时提交己方所有指令。开局可先攻术士，精力不足时普攻或防御。胜利后回营分配属性点。
5. 双人约战时，一方在军营创建房间。另一方用同机另一浏览器或无痕窗口打开相同地址，注册第二个账号后输入房号。两个普通标签页通常共享会话。约战不发放经验。详细规则见[约战说明](docs/DUEL.md)。

## 武将培养

- 选择武士、文人或异人。专技耗精力，武将的无双按事件自动触发，战报以金色标出。触发条件和每轮次数见「武将修习」。
- 「武将修习」可切换主副将，查看初值、成长、已加点、法术抗性、技能等级和熟练度。同库同名副将按成长优先、综合初值其次排序，并列最佳者均为真。满级副将转世改换职业后回到 1 级，清空本轮加点，保留职业技能进度和无双。
- 「试炼 · 一键满级」把主将和当前上阵副将推到 60 级，专技与被动无双升至 10 级。用 `python server.py --no-test-tools` 关闭该入口并禁止接口调用，原有进度保留。
- 主将 30 级可带两名副将，40 级可带三名。未转职时副将最高超出主将 10 级。副将转世次数不能超过主将转职次数。详见[编队判定与边界](docs/ROSTER.md)。
- 在「转职与装备」中可转主将职业、培养追风、为天赋石注入元气或镶嵌宝石。军资不足时先回营演武。详见[养成规则](docs/PROGRESS.md)、[机制核对表](docs/MECHANICS.md)和[第二版接口](docs/V2.md)。

## 存档与恢复

- SQLite 存档位于 `data/game.sqlite3`。角色、每回合指令与结算结果写在服务端，退出后可以登录原账号继续。直接双击网页文件无法连接游戏服务。
- 在运行期间也可以执行 `python backup_save.py`，生成去除登录会话的独立快照，校验完整性并打印 SHA-256。私下妥善保管快照，它包含账号与口令散列。
- 验证恢复时先把快照复制到新的私有路径，例如 `data/restore.sqlite3`。运行 `python server.py --db data/restore.sqlite3 --port 8877`，在新无痕窗口访问 http://127.0.0.1:8877/ 并重新登录。此操作不覆盖原存档。不要在线单独拷贝正在使用的主库文件。
- 云端电脑重置后，需要独立保存过的快照才能找回对应进度。源码包和版本库不含玩家数据库、Cookie 或凭证。本机启动器只监听环回地址。另提供独立服务部署包，详见[部署与回滚](deploy/README.md)。

## 文档和验证

[图解与逐回合战报](docs/guide.html) · [战斗规则与平衡模拟](docs/COMBAT.md) · [接口说明](docs/API.md) · [独立验收](docs/QA.md) · [公开资料核查](docs/SOURCES.md) · [素材清单](web/assets/manifest.json)

```sh
python -m unittest discover -s tests -v
python tests/balance.py
```

浏览器复测可另装 Python Playwright 与 Chromium。以下命令会创建临时测试存档和独立的浏览器环境。

```sh
python tests/browser_pve.py
python tests/browser_duel.py
python tests/test_recovery.py --browser -v
```

## 无双时长与发行验证

无双只能由战斗事件触发。修习页展示本项目的试验时长，战报以金色标记触发、刷新和到期。持续 2 回合表示触发当轮和紧接着的一轮。常驻、单次与待核分列，暂未核实的数值详见[逐武将对照](docs/MECHANICS.md)。本版未开放主动变身或复活。

如需复测生产入口，先在独立环境安装 `deploy/requirements.txt`。浏览器验收还需 Python Playwright 与 Chromium。部署服务默认关闭试炼满级功能。

```sh
python tests/browser_gateway.py
python release.py HEAD
python tests/check_release.py .cache/deliver/Fantasy-Three-Kingdoms-HEAD-server.zip
```

发行脚本只读取已提交的工程子目录。向同一文件名重复写入不同内容会被拒绝，建议每个版本使用新的本地标签。源码包可直接启动，不要求存在 Git 历史。

# 独立部署手册

本包供负责服务器的操作者合并配置。路径为 `/fantasy-three-kingdoms/`，使用同前缀下的 `api/` 和 `healthz`。使用短轮询，不需要 WebSocket。现有站点根路径、旧游戏、LVGL、端口和存档均不属于此服务。

## 从 0.3.1 至 0.3.3 升级

新局使用规则 7。单进程从 gateway.py 启动时同时开启后台定时器，新增 round_clocks 表与到期索引，玩家离线后战斗仍继续。规则 6 的旧局不追加新定时器。旧局沿用开战时的规则，打完再到军营补选性别、学习新招。规则 4 不提供药囊，规则 5 沿用其原始专技。已选性别无需重复操作。已有角色首次读取时补入初始库存，用完后保持零。先保存独立快照，停止本游戏写入后再备份一次。复用原服务的环境、独立数据库路径和反代前缀，只切换这个游戏的只读版本目录。不要让两个版本同时写入。复查原角色、旧局和已用药的新局。旧版本不认识规则 7 的技能和计时字段，回滚前必须保留升级后数据库并用升级前快照的副本恢复，不能直接降级读取。

## 安装前

- 选择已有有效证书的独立 HTTPS 主机或配备有效证书的地址。浏览器看到的源须与 TK_ORIGIN 完全一致，不能带路径或结尾斜杠。普通远程 HTTP 会被拒绝。勿在非加密链路输入口令。
- 先查看 `ss -ltn` 和当前反向代理配置，确认示例端口 18793 与前缀均空闲。若端口已用，只改新服务环境及对应代理目标。保存一份代理配置副本与原有站点健康检查结果。
- Linux 使用独立低权限系统用户和组 `tkgame`。程序目录只读。把发行包解到全新的 `/opt/fantasy-three-kingdoms-0.3.4/`，确保其中直接包含 gateway.py。保持现有版本目录不变。用 `sha256sum -c SHA256SUMS` 核对清单。
- 应用仅一进程，SQLite 单库，无缓存集群或模型推理。使用 Python 3.11 或更新版。为本应用单独准备虚拟环境。

```sh
python3 -m venv /opt/fantasy-three-kingdoms-venv
/opt/fantasy-three-kingdoms-venv/bin/python -m pip install -r deploy/requirements.txt
```

## 启动和接入

1. 复制 example.env 到 /etc/fantasy-three-kingdoms.env，设为管理员可写，修改其中示例主机。公网保留 TK_TEST_TOOLS=0。禁止复用其他服务数据库或上传试验存档。持久目录由 systemd 的 StateDirectory 创建。
2. 将 /opt/fantasy-three-kingdoms-current 符号链接指向新版本。首次使用时核对目标不存在。后续切换先备份，记录旧链接，再更改此项目专用链接。将 service 文件安装到 /etc/systemd/system/。
3. 执行 `systemctl daemon-reload` 和 `systemctl start fantasy-three-kingdoms.service`。健康检查通过前不切换路由。以下命令在服务器本机使用，替换主机名和端口。

```sh
curl --fail --header 'Host: your-game-host.example' http://127.0.0.1:18793/fantasy-three-kingdoms/healthz
systemctl show fantasy-three-kingdoms.service -p MemoryCurrent -p TasksCurrent
```

4. 预期状态为 ok，rules 等于本包 rules.json 的 version 值（0.3.4 为 7）。按 nginx.conf.example 的注释分别合并 http 和 HTTPS server 片段。保留原 Host 和 Origin、保留路径前缀，proxy_pass 地址不加结尾斜杠。若代理类型不同，等价配置即可。可按实际测试人数启用独立访问白名单，控制注册流量。验证配置成功后再平滑重载，勿覆盖整个现网配置。
5. 对外验证 HTTPS 下的游戏首页、healthz、api/state 和四个静态资源，确认匿名状态无角色，catalog.testTools 为 false。用两个独立测试账号注册、建角、约战、重登。回测 LVGL 原入口。合格后才启用新服务的开机启动。只开放反代 HTTPS 端口，禁止暴露应用端口、数据库、备份目录和配置文件。

## 迁移、备份和回滚

只迁移同一项目的存档。在原版本目录执行以下命令。目录必须私有且位于 Web 根目录之外。

```sh
python3 backup_save.py --db /var/lib/fantasy-three-kingdoms/game.sqlite3 --folder /var/lib/fantasy-three-kingdoms/backups
```

保存输出中的路径和 SHA-256，并把经校验的快照转存到用户的另一处私有存储。活跃会话不复制，重登恢复。在线备份只含已提交的事务。迁移时先暂停本游戏新写入，最后再做一次快照，保留原库，以快照副本启动新实例验证。切勿对在线 SQLite 主文件直接做覆盖式复制。

回滚时先撤回新增路由，回测原有入口。仅停止 fantasy-three-kingdoms.service，另存故障版本数据，切回此前的专用版本链接。若旧版本不兼容新库，用升级前快照副本重建新的独立数据库路径，在环境文件中改 TK_DATABASE，复核游戏服务账号有读写权限。旧快照不含升级后的新进度，需保留故障库以便后续比对。启动后复查 healthz、账号、战报和试验对局，恢复该路径。首次接入失败时保持该路径关闭，并保留 SQLite 与日志，不删除其他站点任何文件。

参考 [Nginx 反向代理路径行为](https://nginx.org/en/docs/http/ngx_http_proxy_module.html#proxy_pass)和 [Cookie 属性](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie)。

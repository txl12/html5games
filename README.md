# 游戏放映厅

九款独立的中文 H5 游戏。联机时选择同一款游戏，由一人开房，朋友在各自设备输入四位数字房间码，保留开头的零。《四川麻将》支持 1 至 4 人，空位自动补电脑。《金湾商会》支持 1 至 6 人，可选机器人，支持手机横竖屏。《云海彼端》可单人游玩或双人联机，其余六款双人游戏也能在一台设备上同屏玩。

| [四川麻将](sichuan-mahjong/README.md) | [金湾商会](fortune-bay/README.md) | [云海彼端](beyond-clouds/README.md) |
| --- | --- | --- |
| ![四川麻将](portal/mahjong.jpg) | ![金湾商会实机画面](portal/bay.jpg) | ![云海彼端实机画面](portal/clouds.jpg) |

| 游戏 | 入口 | 玩法 | 独立分支 |
| --- | --- | --- | --- |
| [四川麻将](sichuan-mahjong/README.md) | /mahjong/ | 1 至 4 人血战到底，换三张、定缺、碰杠胡、一炮多响和荒庄结算。支持单人续局和好友房断线重连 | [codex/sichuan-mahjong](https://github.com/txl12/html5games/tree/codex/sichuan-mahjong) |
| [金湾商会](fortune-bay/README.md) | /bay/ | 1 至 6 人环球地产游戏。三国随机地图，39 款沿街建筑，可自由旋转和缩放。支持路障、换位、抢夺和遥控骰子。限时和轮次局清算后按现金排名。可同机、联机或添加机器人。默认中国双桥 64 格、限时 20 分钟 | [codex/fortune-bay](https://github.com/txl12/html5games/tree/codex/fortune-bay) |
| [云海彼端](beyond-clouds/README.md) | /clouds/ | 在 15 座浮岛之间远航，修复风塔，参加飞行试炼，布置飞空艇 | [codex/beyond-clouds](https://github.com/txl12/html5games/tree/codex/beyond-clouds) |
| [深渊同行](into-the-deep/README.md) | /deep/ | 蓝鲸遗音，驾驶员与工程师回收沉船档案并返航 | [codex/into-the-deep](https://github.com/txl12/html5games/tree/codex/into-the-deep) |
| [荒岛余生](lost-together/README.md) | /island/ | 珊瑚湾，一起搭建营地、钓鱼、造筏离岛 | [codex/lost-together](https://github.com/txl12/html5games/tree/codex/lost-together) |
| [午夜博物馆](midnight-museum/README.md) | /museum/ | 月下珍藏，怪盗和馆长交换身份进行八轮对决 | [codex/midnight-museum](https://github.com/txl12/html5games/tree/codex/midnight-museum) |
| [双人星球](little-planet/README.md) | /planet/ | 苏醒的群岛，收集日光与月露，共同建设五座小岛 | [codex/little-planet](https://github.com/txl12/html5games/tree/codex/little-planet) |
| [双生纪元](two-timelines/README.md) | /timelines/ | 落星天文台，两人相隔一百年，互通线索修复三台仪器 | [codex/two-timelines](https://github.com/txl12/html5games/tree/codex/two-timelines) |
| [极限搭档](tethered/README.md) | /tethered/ | 风车群岛，两人共用一条绳索，穿越 13 座浮岛 | [codex/tethered](https://github.com/txl12/html5games/tree/codex/tethered) |

| 深渊同行 | 荒岛余生 | 午夜博物馆 |
| --- | --- | --- |
| ![深渊同行](portal/deep.jpg) | ![荒岛余生](portal/island.jpg) | ![午夜博物馆](portal/museum.jpg) |
| 双人星球 | 双生纪元 | 极限搭档 |
| ![双人星球](portal/planet.jpg) | ![双生纪元](portal/timelines.jpg) | ![极限搭档](portal/tethered.jpg) |

## Ubuntu、WSL 和云端开发

本仓库包含九款游戏的完整源码。请使用 Node.js 22.13 或更高版本，建议使用 Node.js 24。开发环境为 WSL Ubuntu，部署环境为 Ubuntu 24.04。

    npm ci
    npm test
    npm start

默认入口为 http://localhost:8080/。配置 PORT 和 HOST 可更换端口和监听地址。让搭档通过两人都可访问的主机地址打开页面，分享 localhost 邀请只适合同机测试。独立游戏分支也能直接运行同样的命令，各自默认端口见分支说明。

## 作为 systemd 服务运行

将 main 的文件放到 /opt/html5games，确认该路径没有旧项目，并确保服务账号可读。使用普通用户安装锁定的依赖并测试。检查 [服务示例](deploy/html5games.service) 中的 Node 路径和可用端口，按需修改后安装。

    cd /opt/html5games
    npm ci --omit=dev --ignore-scripts
    npm test
    sudo install -m 0644 deploy/html5games.service /etc/systemd/system/html5games.service
    sudo systemctl daemon-reload
    sudo systemctl enable --now html5games
    sudo systemctl status html5games

示例用一个独立动态账号监听 TCP 80，需保证该端口空闲且云端安全组允许用户访问。生产环境如有域名和证书，建议让反向代理处理 HTTPS，服务绑定本地高端口，同时保留各游戏入口下 ws 的 WebSocket Upgrade 以及完整路径，如 /deep/ws。

房间仅在单进程内维护。重启会断开在线连接。请在无活动对局时更新服务。《荒岛余生》和《双人星球》的存档保存在同屏设备或联机房主的浏览器中。清除浏览器站点数据将丢失本地存档。

《四川麻将》单人对局保存在浏览器。好友房中途掉线由电脑代打，所有人均掉线后保留十分钟。服务器重启后需要重新开房。详见[麻将玩法和计分](sichuan-mahjong/README.md)。

《金湾商会》本机比赛自动保存在浏览器。联机比赛写入独立的 bay.sqlite，目录依次取 BAY_DATA_DIR、systemd 的 STATE_DIRECTORY 或工作目录下的 bay-data。超过七天未更新的联机对局会定期清理。原浏览器可通过席位凭证重连，详情见[商会手册](fortune-bay/README.md)。

《云海彼端》的航程持久化在服务器 SQLite 中。systemd 服务示例使用 /var/lib/html5games 作为独立存档目录。手动启动可指定 CLOUDS_DATA_DIR，默认写入工作目录下的 cloud-data。请使用 SQLite 在线备份或停服后备份整个目录。房间码只在航程在线时有效，换设备前请在「同行」中复制私人密钥。详见[航程存档说明](beyond-clouds/README.md#航程存档)。

## 分支同步

main 用 Git subtree 集成九款独立游戏。游戏分支更新后，在工作区干净的 main 执行相应命令，同步后重新运行测试。

    git subtree pull --prefix=sichuan-mahjong origin codex/sichuan-mahjong
    git subtree pull --prefix=two-timelines origin codex/two-timelines
    git subtree pull --prefix=tethered origin codex/tethered
    git subtree pull --prefix=into-the-deep origin codex/into-the-deep
    git subtree pull --prefix=lost-together origin codex/lost-together
    git subtree pull --prefix=midnight-museum origin codex/midnight-museum
    git subtree pull --prefix=little-planet origin codex/little-planet
    git subtree pull --prefix=beyond-clouds origin codex/beyond-clouds
    git subtree pull --prefix=fortune-bay origin codex/fortune-bay

若直接在 main 的游戏目录中开发，可用 git subtree split 分离对应目录的变更，核对后向对应游戏分支推送。

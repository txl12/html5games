# 双人放映厅

两款独立的中文 H5 双人合作游戏。打开主页选择游戏，可以在两台设备上用五位房间码联机，也能在一台设备上同屏玩。手机请横屏。所有场景和声音在浏览器中实时生成。

| 游戏 | 入口 | 玩法 | 独立分支 |
| --- | --- | --- | --- |
| [双生纪元](two-timelines/README.md) | /timelines/ | 落星天文台，两人相隔一百年，互通线索修复三台仪器 | [codex/two-timelines](https://github.com/txl12/html5games/tree/codex/two-timelines) |
| [极限搭档](tethered/README.md) | /tethered/ | 风车群岛，两人共用一条绳索，穿越 13 座浮岛 | [codex/tethered](https://github.com/txl12/html5games/tree/codex/tethered) |

[![双生纪元](portal/timelines.jpg)](two-timelines/README.md)
[![极限搭档](portal/tethered.jpg)](tethered/README.md)

## Ubuntu、WSL 和云端开发

main 已包含两个游戏的完整源码。在 Node.js 20 以上版本中运行以下命令。实际测试环境为 Ubuntu 24.04、Node.js 22 和 24。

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

示例用一个独立动态账号监听 TCP 80，需保证该端口空闲且云端安全组允许用户访问。生产环境如有域名和证书，建议让反向代理处理 HTTPS，服务绑定本地高端口，同时保留 /timelines/ws 与 /tethered/ws 的 WebSocket Upgrade 以及完整路径。

房间及游戏状态仅在单进程内维护。重启会清空在线房间。请在无活动对局时更新服务。不存在账号注册、用户资料收集或持久消息存储。

## 分支同步

main 用 Git subtree 集成两款独立游戏。游戏分支更新后，在工作区干净的 main 执行相应命令，同步后重新运行测试。

    git subtree pull --prefix=two-timelines origin codex/two-timelines
    git subtree pull --prefix=tethered origin codex/tethered

若直接在 main 的游戏目录中开发，可用 git subtree split 分离对应目录的变更，核对后向对应游戏分支推送。

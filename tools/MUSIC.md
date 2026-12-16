# 金湾商会原创配乐

三首音乐以同一支小乐队在港口的不同演出为线索。以下时长按小节计算，编码后的容器可能多出数十毫秒。

| 曲名 | 文件 | 速度与长度 | 编排 |
| --- | --- | --- | --- |
| 海风开市 · Opening Bell | title.mp3 | 128 BPM · 1:45 | 摇摆爵士。短号领奏，单簧管接句，钢琴与颤音琴交换主题，最后由铜管、木管合奏 |
| 白帆和青柠 · Lime on the Quay | day.mp3 | 114 BPM · 2:15 | 巴萨诺瓦。尼龙弦吉他切分和弦，配以沙锤、边击和拨奏低音 |
| 午夜的橱窗 · After Hours | night.mp3 | 86 BPM · 2:14 | 慢摇摆。带颤音的电钢琴、萨克斯和弦外音，留出鼓刷的空间 |

## 复现

运行游戏只需要 public 里的成品文件。重新渲染可在独立游戏根目录执行以下命令，参数可选 title、day、night，省略参数会一次生成三首。

```sh
python3 -m venv /tmp/fortune-bay-ost
/tmp/fortune-bay-ost/bin/python -m pip install numpy scipy imageio-ffmpeg
/tmp/fortune-bay-ost/bin/python -B tools/score.py
```

score.py 记录了旋律、和声、分谱、切分和摆动比例。quintet.py 使用衰减振动模态模拟原声乐器，另用共鸣峰与弯音模拟吹管乐器，用滤波噪声合成鼓刷、沙锤与镲片。音符时值、起音和声像的轻微变化来自固定种子。混音时将双声道房间混响和尾音绕回首拍，再按 −17.5 LUFS 目标响度编码为 44.1 kHz 立体声 MP3。未使用外部曲谱、音色库或录音。

public/sound.js 在首次手势后启动，使用两路媒体播放进行淡入淡出，后台标签页和静音模式会暂停音乐。骰子使用两列不同间隔的碰撞声，落地、交易、建造和结算等短音效由 Web Audio 实时合成。

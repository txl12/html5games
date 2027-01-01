# 烽火将星 · 赵云与黄月英试装

在项目根目录执行 `python server.py`，从本机打开[武将图鉴](http://127.0.0.1:8765/art-lab/index.html)。独立子路径部署时，在游戏入口后追加 `art-lab/index.html`。点头像切换武将，点站姿、出招或特写查看对应画稿。下方固定展示同一人的两种战斗姿态，便于判断小尺寸下的剪影和武器辨识度。预览页不读写游戏存档。

这批画稿采用内置 ImageGen 纯文字生成。赵云以银白甲片、蓝绸和双刃枪尖区别于其他武将，黄月英以长辫、金色鸟翼机关弩和青金飘带突出机关师形象。两位均为历史题材的独立幻想设计。未导入任何外部游戏素材、品牌、角色参考图或客户端文件。出招为静态关键帧，视觉演示不定义职业、精力、伤害、无双或变身规则。

## 图集与接入

- [原图坐标、透明通道和校验和](../web/art-lab/manifest.json)随页面保存。透明 WebP 图集为 1536 × 1024、539,494 字节。独立目录全部文件共 556,272 字节，约 543 KiB。场景与项目印章直接引用 [原有资产](../web/assets/manifest.json)，没有重复存储。首次访问仍需载入背景和印章。
- 载入 [poses.css](../web/art-lab/poses.css) 后，以 `<span class="illustration zhaoyun idle"></span>` 绘制。使用 `zhaoyun` 或 `yueying` 设定武将，用 `idle`、`strike`、`portrait` 选择画格，外层指定宽度，保持方形。两个角色的站姿、攻击和头像均朝右，敌方需要时可由原战场外层水平翻转。
- 坐标单位为源图像素，原点在左上角。按各框的长边等比缩入显示方框。下排金色弩箭与头像的发辫落在同一列的不同高度，须保留样式表内两条多边形裁切规则。将整张图机械平分成 3 × 2 会截断发辫和弩箭。

| 武将 | 站姿 x,y,w,h | 出招 x,y,w,h | 特写 x,y,w,h |
| --- | --- | --- | --- |
| 赵云 | 0,0,512,480 | 512,0,516,480 | 1028,0,508,480 |
| 黄月英 | 0,480,476,544 | 476,480,588,544 | 1024,480,512,544 |

图集由内置 ImageGen 的 RGBA PNG 转封装、压缩而来，原始稿保存在开发机 `.cache/art32/heroes-source.png`，未打入运行包。原始稿的 SHA-256 为 `42da4654cf4c321e3f04e981e9372e11f83ad1beae89861b11fb88d569954775`。原始稿可选，运行时只需现有 WebP 图集。压缩方法如下，ImageMagick 和 libwebp 版本差异可能影响输出字节。

```sh
magick .cache/art32/heroes-source.png -strip -define webp:method=6 -define webp:alpha-quality=82 -quality 82 .cache/art32/verify.webp
```

## 复核

在工程根目录运行下方 Python 片段校验文件及 600 KiB 增量预算。

```python
from pathlib import Path
from hashlib import sha256
import json
root = Path("web/art-lab")
m = json.loads((root / "manifest.json").read_text(encoding="utf-8"))
for item in m["files"] + m["sharedAssets"]:
    data = (root / item["file"]).read_bytes()
    assert len(data) == item["bytes"], item["file"]
    assert sha256(data).hexdigest() == item["sha256"], item["file"]
size = sum(p.stat().st_size for p in root.rglob("*") if p.is_file())
assert size <= 600 * 1024
print(size, "bytes")
```

本次用 Playwright 和 Chromium 143.0.7499.0 连接项目本地 HTTP 服务，在 320 × 568、390 × 844、820 × 1180、1366 × 820 四种视口下分别实点两人三姿态，共 24 组。确认切换后武将名、画格类名和按下状态一致，图集及背景请求均为 HTTP 200，无脚本错误或横向溢出。小屏可纵向滚动。这是浏览器视口测试，未在实体手机上测试。

对照区取竖屏满编战场的 22% 宽度上限，最大模拟 390 像素宽的手机。320 宽视口实测每格 70.4 CSS 像素，390 宽为 85.8 CSS 像素。游戏实战还受战场高度的 27% 限制，紧凑布局可能更小。指令头像宽 27 像素。核对时重点观察长枪尖端、青蓝月弧、弩箭光束、发辫末端及小图是否有相邻角色漏入。

## 最终提示词

```text
Use case: stylized-concept
Asset type: A single landscape TRANSPARENT game sprite atlas, exactly 3 columns x 2 rows of six isolated square cells, 3:2 overall.
Create polished, original historical Chinese fantasy RPG heroes for a mobile game. Invisible square grid, each image centered in its own cell with at least 6% transparent safety margin all around. NO background, text, grid, shadows, UI, circles, labels or borders at all. TRUE clear alpha. No overlap between sprites, no cropped feet or weapons.
Top row same male hero Zhao Yun three times. Agile, handsome adult with windswept midnight-blue high ponytail tied by a bright blue band, piercing blue eyes, elegant lean silver-white layered armor over lapis silk with gold accents, asymmetric long azure trailing silk, lightning-bright cyan spear with a bifurcated silver point. Top left full body heroic battle-ready stance turned towards the right holding the spear diagonally up right. Top middle full body low flying forward lunge towards the right thrusting his spear, strong foreshortening, bright cyan sweeping energy crescent and sharp translucent speed ribbons. Top right LARGE head and shoulders portrait at three-quarter angle, resolute eyes, high facial detail, stand-alone bust.
Bottom row same female hero Huang Yueying three times. Clever, strikingly confident adult Chinese inventor, long dark chestnut braided hair, twin looped knots with amber-gold hairpins, amber eyes, fitted jade and warm yellow layered riding tunic over dark leggings, bronze and teal gauntlets, big ingenious bronze repeating crossbow with gilded mechanical bird wings. Bottom left full body battle-ready standing pose turned towards the right with crossbow. Bottom middle full body dynamic bent knee leaping shot towards the right with the unfolded crossbow erupting in a brilliant golden bolt and vivid teal-gold energy ribbons. Bottom right LARGE head and shoulders portrait, self-assured smile, detailed eyes, stand-alone bust.
Premium modern anime game illustration, energetic clean ink contours, gleaming layered cel-shading, strong color blocking that reads at tiny mobile sizes, iconic silhouette and expressive youthful adult faces, graceful athletic 6-head-tall proportions. Each hero looks identical across their three depictions. No helmets, no generic infantry, no chibi, no branding, no other people.
```

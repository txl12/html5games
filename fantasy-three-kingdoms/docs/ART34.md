# 马超 · 狮盔长槊

原创三国历史人物幻想造型。本批用内置 ImageGen 纯文字生成，未输入第三方参考画面。造型、配色及光效已接入 v0.3.4 编队与战斗，没有设定武将等级、品阶或战斗规则。

## 素材使用

- `machao-original.png` 为 2172 × 724 原始透明三联图，`machao.webp` 保留透明通道。两幅全身姿态和一幅头像均面向右侧。
- `machao-preview.png` 为浏览器画格检查，背景使用项目原有的 `pass.webp`。`machao-thumbs.png` 展示 85.8 CSS 像素战场姿势和 27、48 像素头像。两张图都是素材预览，未连入实战。
- `machao-anchors.json` 含每格的位置、手工目测的发缨及枪尖等参考锚点。图集单位为像素，左上角为原点。定位前将每格等比居中置于正方形内，使用归一化锚点。敌方镜像后横向坐标为 100 减原值。
- 枪芒与头像发梢分处相同列的不同高度。严格按以下多边形显示，保留发梢与枪芒。小头像可将 `::before` 的缩放中心设为 68% 31%，放大 1.42 倍并限制外层溢出。
- 声明参考中的相对路径假设样式表和图集位于同一目录。接入旧图鉴时，为马超单独设置背景图和像素尺寸。以下只记录参数，不改动现有样式。

原始稿含局部白色半透明光雾，较暗背景下会看见画格边缘。预览在显示时使用下列 SVG 透明度滤镜，保留原始 WebP 不变。跃击姿势的手臂下仍有少量白色高光。网页只需放置一次 SVG 定义。

```html
<svg aria-hidden="true" focusable="false" style="position:absolute;width:0;height:0;overflow:hidden;pointer-events:none">
  <defs>
    <filter id="machao-alpha" color-interpolation-filters="sRGB">
      <feComponentTransfer>
        <feFuncA type="linear" slope="8" intercept="-6.82"/>
      </feComponentTransfer>
    </filter>
  </defs>
</svg>
```

```css
.machao {display:grid;place-items:center;aspect-ratio:1;--side:max(var(--w),724);--y:0;--h:724}
.machao::before {
  filter:url(#machao-alpha);
  content:"";width:calc(var(--w)*100% / var(--side));height:calc(72400% / var(--side));
  background-image:url('machao.webp');background-repeat:no-repeat;
  background-size:calc(217200% / var(--w)) 100%;
  background-position:calc(var(--x)*100% / (2172 - var(--w))) 0;
}
.machao.idle {--x:0;--w:714}
.machao.strike {--x:714;--w:754}
.machao.strike::before {clip-path:polygon(0 0,100% 0,100% 49%,95% 55%,95% 100%,0 100%)}
.machao.portrait {--x:1430;--w:742}
.machao.portrait::before {clip-path:polygon(5.13% 0,100% 0,100% 100%,0 100%,0 55%,5.13% 49%)}
```

透明格式的压缩命令如下。

```sh
magick machao-original.png -strip -define webp:method=6 -define webp:alpha-quality=82 -quality 82 machao.webp
```

## ImageGen 最终提示词

```text
Use case: stylized-concept
Asset type: a single EXTRA-WIDE HORIZONTAL 3:1 mobile game sprite atlas, three isolated equal SQUARE cells in one horizontal row. Real RGBA transparent background.
Primary request: Design the same original historical Chinese warrior MA CHAO in three separate depictions. A fierce, charismatic, athletic adult man of 30, sharply defined East Asian features, strong square jaw, amber-gold eyes, dark brows and a conspicuous long SILVER-WHITE mane tied in a high streaming tail. An unmistakable sculpted ROARING LION face golden war helm above his brow with flared cheek guards and a red-black horsehair plume. His entire human face is open to view. Broad lion pauldrons, fitted layered ivory and gilded lamellar armor with black lacquer insets over a deep black jumpsuit, sculptural sunburst shapes, long split wine-red and black silk banners and tassels, flared armored boots. Oversize robust golden cavalry lance with a huge leaf-shaped gilded blade, short sculpted wing guards and a scarlet horsehair tuft. Bold striking gold-black-red silhouette. No blue. Consistent identity, armor and colors across the three cells.
LEFT THIRD: complete full-body battle idle sprite. 3/4 view facing RIGHT with chin proudly lifted, boots firmly planted wide apart, body tall and confident. Holds his long golden lance diagonally upward pointing toward the top RIGHT. Entire lance and both boots visible. Banners and white mane flowing left.
MIDDLE THIRD: complete full-body, explosive airborne charging attack, leaping toward the RIGHT, front knee raised high and rear leg stretched back, arms and body driving the big lance FORWARD toward the RIGHT in a dynamic slightly downward diagonal thrust. A sharp golden spear-tip flare and two crisp curving gold energy trails behind the spear, scarlet silk flying. Strong foreshortening and distinct action pose. All feet, lance and energy streaks fit inside this middle third.
RIGHT THIRD: dramatically larger close-up head-and-shoulders portrait, fierce determined eyes looking RIGHT, detailed human features in a 3/4 view, the same gold lion helm and silver-white hair. Shoulders cropped naturally at the chest, no frame.
Style: Premium original modern animated fantasy action RPG art, polished hand-drawn anime faces, powerful 6.5-head adult proportions, confident dark ink contours and precise multilayer cel-shading. Crisp readable graphic shapes that remain clear at small size, rich metallic rim highlights, bright ivory and scarlet focal points. No chibi, no realism.
Composition constraint: 3 equally sized invisible cells, 1 row only, 3 separate cutouts. Center each cutout within its own square. Keep a generous fully transparent margin of at least 6% on every side of each individual cell. No crops on the two full-body sprites, no overlaps, no other people. Absolutely no scenery, ground shadows, panels, borders, letters, logos, labels, numbers, rankings, watermarks or text.
```

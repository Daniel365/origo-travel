# 沅弈游（OrigoTravel） · Nocturne 夜航 UI 规范

> 版本 **v1.0 · 2026.12**  
> 设计基准 **390 × 844** · 栅格基数 **4 pt**  
> Figma：[`01 · UI 规范 / 沅弈游（OrigoTravel）Nocturne`](https://www.figma.com/design/E8EMtRahbmlcvnlyKZSG84/Untitled?node-id=149-3817)（`nodeId: 149:3817`）  
> 配套文档：[组件 UI 规范](./nocturne-component-standard.md) · Figma [`09 · 组件规范 / Nocturne Components`](https://www.figma.com/design/E8EMtRahbmlcvnlyKZSG84/Untitled?node-id=149-4071)（`149:4071`）  
> 核查基准：Wot UI v2.6.0 文档（项目依赖 `@wot-ui/ui ^2.3.1`，使用具体 API 前以 `wot info` / `wot doc` 复核）。

![Nocturne 夜航设计规范](./previews/nocturne-ui-standard.png)

---

## 1. 方向与原则

**Nocturne 夜航**：深色舞台承载远方的光，瓷白界面把当下每一步说清楚。它属于旅行工具与生活编辑感的交汇，不是通用组件库的默认皮肤。

1. **夜是舞台，白是界面。** 只有 Hero、海报式区块承担深场；日常信息区一律瓷白画布 + 发丝线，不用大面积黑底压住内容。
2. **摄影是唯一的多色区。** 真实照片保留自然色并带暖橙、湖蓝、玫红三束舞台柔光；界面控件保持全中性，颜色不流入按钮、图标和普通卡片。
3. **衬线叙事，无衬线说明。** Noto Serif SC 负责标题和情绪；PingFang SC 负责界面可读性；Inter 负责数字与拉丁微标签；Playfair Display Italic 只做情绪短句。
4. **光影有方向。** 舞台光只服务于深场；正下方的中性墨影负责层级，所有阴影都带 y 偏移与柔化模糊。
5. **克制的亲近。** 标准内容卡一律 **8 px 圆角**；24 / 30 只留给媒体封面、主视觉与 AI 输入。玻璃只用于真正悬浮的层级，不把每张卡片都做成玻璃。
6. **清晰先于气氛。** 正文对比度 ≥ 4.5:1，大字 ≥ 3:1；状态变化同时依靠颜色与字重/文案；触控热区 ≥ 44 × 44 pt。

---

## 2. 色彩与表面

### 2.1 色彩令牌（Nocturne / Color）

| Token | Hex | 角色 |
|---|---|---|
| Ink / 950 | `#111111` | 主文字、主操作、激活态终点 |
| Ink / 800 | `#2B2B2D` | 墨色渐变起点（主按钮/激活胶囊） |
| Fog / 600 | `#5E5F63` | 次级文字、说明、未激活图标、占位符、链接 |
| Porcelain / 50 | `#FFFFFF` | 卡片、浮层、主按钮文字 |
| Porcelain / 100 | `#F7F7F8` | 页面画布、瓷白底 |
| Porcelain / 200 | `#F1F1F3` | 弱胶囊、metadata、禁用/次要填充 |
| Line / Hairline | `#E5E5E8` | 1 px 发丝边、分隔线 |
| Night / Abyss | `#0A0A0C` | 夜幕渐变起点 |
| Night / Dusk | `#202024` | 夜幕渐变终点 |
| Warn / 700 | `#A5412B` | **仅**待确认、超期、异常、需处理 |

**舞台光（不是界面强调色）：**

- Sunset `#FF9B6F` · 38%
- Lagoon `#3FC4E0` · 30%
- Rose `#FF6B7D` · 21%
- 只存在于深场背景，经过 LAYER BLUR（64–88）柔化；不得出现在按钮、图标、普通卡片或文字上。
- 照片上的文字统一承托在 scrim `#080B12`（80%–96%）之上。

### 2.2 配比与硬约束

| 维度 | 目标 | 说明 |
|---|---|---|
| 中性 | ≥ 95% | 黑白灰承担绝大多数面积 |
| 状态色 | ≤ 2% | 仅 Warn 700，用于待确认/超期/失败 |
| 摄影 | 独立 | 唯一允许大面积自然彩色的区域 |

- **一个主动作色**：Ink 800 → Ink 950 的墨色渐变。主 CTA、选中 chip、激活 dock pill、行程箭头共用这一套。
- **不再引入第二强调色**：没有紫色、橙色按钮或彩色图标体系。
- **Warn 不做装饰**：不用于 brand、不用于默认按钮；成功/完成使用墨色 + 文案/对勾，不用绿色。
- **照片之外无彩色渐变**；不写渐变文字。

### 2.3 表面配方

| 层次 | 配方 |
|---|---|
| 页面画布 | Porcelain 100 `#F7F7F8` |
| 标准卡片 / 分组 | Porcelain 50 `#FFFFFF` + 1 px Line/Hairline + r8 + 下沉墨影 |
| 深色舞台 | Night Abyss → Night Dusk，顶角圆弧，底部延伸进内容区 |
| 浮层 / gradient glass | 仅 Dock、喷浮芯片等悬浮层：White 92% + blur 16–28 + hairline White 95% |
| 主按钮 / 激活胶囊 | 垂直线性渐变 Ink 800 `#2B2B2D` → Ink 950 `#111111`，文字白色 |

---

## 3. 字体与层级

| 角色 | 字体 / 字号 / 行高 | 用途 | 示例 |
|---|---|---|---|
| Display | Noto Serif SC **Bold** `44 / 56` | Hero H1、情绪主标题 | 下一趟，想去哪？ |
| Section | Noto Serif SC SemiBold `20 / 26` | 页面区块标题 | 今日安排 |
| Title | Noto Serif SC SemiBold `15–24 / 22–32` | 卡片与旅程标题 | 旅行者 / 兰卡威 |
| UI Body | PingFang SC Regular / Medium / Semibold `13–14 / 20–22` | 界面正文、行标签、说明 | 一句话，生成属于你们的旅行。 |
| Caption | PingFang SC Regular / Medium `10.5–11.5 / 15–17` | 辅助说明、metadata；关键信息不小于 10.5 | 补偿、换礼服…… |
| Numeric | Inter SemiBold / Bold `14–26 / 18–32` | 时间、价格、指标、标签微字 | 13:00 · 2/5 · 98 |
| Editorial | Playfair Display Italic `13–62 / 18–78` | 情绪短句、章节水印；不做正文 | The art of wandering |

**规则**

- 先定层级再选字重：同屏尽量保持 3–4 个清晰层级，不把衬线用到长正文。
- 中文界面正文优先 PingFang SC；iOS/Android 缺失回退到系统中文无衬线。
- 数字与拉丁微标签使用 Inter，开启等宽数字（`font-feature-settings: 'tnum'`）保持列对齐。
- Playfair Display Italic 是点缀，不独立承担必须读懂的说明。
- 不设全大写长正文，不用压缩字距低于 `-0.04em`，不写渐变文字。

---

## 4. 间距与节奏

基础单位 **4 pt**，直接对应 Wot UI v2 间距令牌：

| Wot token | 值 | 用途 |
|---|---|---|
| `$spacing-super-tight` | `4` | 图文微距、title/label 间距 |
| `$spacing-tight` | `8` | 图标 ↔ 文字、紧凑堆叠 |
| `$spacing-loose` | `12` | 行内控件、行距、同级卡片间距 |
| `$spacing-extra-loose` | `16` | 卡片内边距、长文本左右边距 |
| `$spacing-super-loose` | `20` | 区块间距 |
| `$spacing-ultra-loose` | `24` | 页面左右安全边距（长文/规范） |

**页面节奏 · 390 × 844**

| 元素 | 间距 |
|---|---|
| Hero 后到首个区块标题 | `16` |
| 区块标题 → 卡片 | `8` |
| 卡片内边距 | `16` |
| 同级卡片与卡片间距 | `12` |
| 区块与区块之间 | `20` |
| 页面左右安全边距 | `24`（核心卡片容器另以 x20 / w350 对齐） |

> 呼吸留在外层：标题上方 16 px > 下方 8 px；卡片 `padding: 16px`；标题与说明、说明与行内控件间隔 4–12 px。

---

## 5. 圆角

| 半径 | 用途 | 说明 |
|---|---|---|
| **8 px** | 标准卡片、列表模块、内容容器 | **默认值**；本版组件板全面回归此档 |
| 14 px | 筛选胶囊、次选标签 | 轻量可点控件 |
| 24 px | 路线图卡、媒体封面 | 需要与摄影融合的大图卡 |
| 30 px | 主视觉、AI 输入卡 | 每屏只保留 1 个 |
| Full (999) | Dock、按钮、头像、状态胶囊 | 紧凑胶囊与圆形按钮 |

- 标准白卡（今日安排、待处理、常用功能、清单、偏好等）统一 `r8`；不要再用 24–30 px 圆角包住普通信息卡。
- 大圆角只服务有摄影/主视觉属性的容器，不是通用卡片语言。
- 嵌套在卡片内的缩略图/媒体继承外层的视觉秩序；不要卡片套卡片、每层都加圆角和阴影。

---

## 6. 光影、材质与摄影

### 6.1 向下投影（仅中性墨影 `#111111`）

| 层级 | 参数 | 用途 |
|---|---|---|
| Surface | `0 8 22` · 10% | 普通白卡、Cell 分组 |
| Raised | `0 12 28` · 16% | 需要上一层的卡片、AI 输入卡 |
| Action | `0 8 20` · 24% | 主按钮、激活胶囊 |
| Dock（双影） | `0 12 28 16%` + `0 4 16 5%` | 配合背景模糊的底栏 |

- 所有投影必须带 y 偏移和充分 blur；禁止零偏移彩色光晕当阴影。
- 舞台柔光是 **照明**，不是 elevation shadow；两者不混用。

### 6.2 玻璃

- 只允许在悬浮并覆盖在内容之上的层级使用：底部 Dock、可选顶部玻璃悬浮条。
- 配方：背景 `white 92%` / `blur 16–28` / `hairline white 95%` / 向下墨影。
- 普通内容卡一律保持不透明白瓷底，不用玻璃；不要每张卡都糊。

### 6.3 摄影

- 真实场景照片是叙事主角；保留原图自然色，不强行统一成黑白。
- 照片上的文字必须放在稳定的 scrim 渐变上（`#080B12` 80–96%），白色衬线标题 + 白色 82–86% metadata。
- 灰阶缩略图只用于列表内的小型辅助头像/缩略图；不剥夺 Hero 主图的色彩。
- 深色舞台中的照片和柔光不能溢出到正文卡片变成彩色投影或彩色文字。

---

## 7. 图标

- `20 × 20` 网格，`1.65 px` 线宽，圆头圆角；局部可到 18–22 px。
- 常态/未激活：Fog 600；激活/反白：White 或 Ink 950。
- 图标不单独承担语义：必须配文字标签或 aria-label；颜色变化之外同步改变字重/填充。
- 点击热区最小 `44 × 44 pt`；视觉尺寸可以为 20 px，通过透明外扩补齐。
- 不使用 emoji 充当图标，不使用彩色图标填充。

---

## 8. 可访问性

| 前景 / 背景 | 对比度 | 判定 |
|---|---|---|
| Ink 950 / Porcelain 100 | 17.6 : 1 | AAA |
| Fog 600 / Porcelain 100 | 5.96 : 1 | AA |
| White / Ink 950 | 18.9 : 1 | AAA |
| Warn 700 / Porcelain 200 | 5.49 : 1 | AA |

- 正文/占位符 ≥ `4.5 : 1`；大字（≥ 18.66 px bold 或 24 px regular）≥ `3 : 1`。
- 交互说明/次级信息建议 `13–14 / 20–22`；注释不得低于 `10.5 px`，必须读懂的文案不要用 caption 承压。
- 触控热区 ≥ `44 × 44 pt`；小尺寸按钮视觉高度可从 28 px 起，但透明外扩到 44。
- 选中态同时改变底色和字重（如 Medium → Semibold），不只依赖色彩。
- 状态不能只靠颜色：Warn 必须与「待确认 / 超期 / 失败」文案或图标同时出现。
- 支持动态字体与文本放大；卡片高度随文字增长，不用固定高度硬裁切正文。

---

## 9. 落地 Token 与 Wot UI 映射

建议在应用内定义语义变量，再映射到组件库 CSS 变量（不要逐组件写 hex）：

```css
:root {
  /* Nocturne core tokens */
  --nc-ink-950: #111111;
  --nc-ink-800: #2b2b2d;
  --nc-fog-600: #5e5f63;
  --nc-porcelain-50: #ffffff;
  --nc-porcelain-100: #f7f7f8;
  --nc-porcelain-200: #f1f1f3;
  --nc-line: #e5e5e8;
  --nc-night-abyss: #0a0a0c;
  --nc-night-dusk: #202024;
  --nc-warn: #a5412b;

  /* Semantic */
  --nc-bg-page: var(--nc-porcelain-100);
  --nc-bg-card: var(--nc-porcelain-50);
  --nc-text-primary: var(--nc-ink-950);
  --nc-text-secondary: var(--nc-fog-600);
  --nc-action-gradient: linear-gradient(180deg, #2b2b2d 0%, #111111 100%);
  --nc-radius-card: 8px;
  --nc-radius-chip: 14px;
  --nc-radius-media: 24px;
  --nc-radius-hero: 30px;
  --nc-shadow-surface: 0 8px 22px rgba(17, 17, 17, 0.1);
  --nc-shadow-raised: 0 12px 28px rgba(17, 17, 17, 0.16);
  --nc-shadow-action: 0 8px 20px rgba(17, 17, 17, 0.24);
}
```

| Wot UI v2.6 语义 | Nocturne 映射 |
|---|---|
| `$primary-6` | Ink / 950 `#111111` |
| `$filled-opposite` | Porcelain / 50 `#FFFFFF` |
| `$text-main` | Ink / 950 `#111111` |
| `$text-auxiliary` | Fog / 600 `#5E5F63` |
| `$border-main` / `$close-color` | Line / Hairline `#E5E5E8` / Porcelain / 200 `#F1F1F3` |
| `$danger-main` | Warn / 700 `#A5412B`（仅状态） |
| `$radius-large` | `8px`（卡片外部容器） |
| `$padding-loose` / `$padding-extra-loose` | `12px` / `16px` |

组件级变量覆写见 [组件 UI 规范](./nocturne-component-standard.md)。

---

## 10. 不要做

- 不把 24–30 px 圆角套在普通信息卡、设置列表、待办列表上。
- 不把深色、紫色或橙色渐变放进普通内容卡；舞台光不进入控件。
- 不引入紫色、绿色、橙色作为第二强调色；状态色只有 Warn 700。
- 不把照片当背景直接压小字而不加 scrim；不把图标做成彩色 emoji。
- 不写渐变文字、不叠多层零偏移彩色光晕、不滥用玻璃和阴影。
- 不用 9–10 px 字号承载必须读懂的正文与关键操作。
- 不为了装饰增加 eyebrow/小标签/分割线；每个元素要承担层级或信息。

---

## 11. 验收清单

- [ ] 中性色占绝对多数；唯一状态色只出现在待确认/超期/异常。
- [ ] 所有标准内容卡使用 r8，媒体/主视觉例外不超过规范。
- [ ] 卡片阴影为 #111 向下偏移柔影；没有彩色阴影。
- [ ] 主 CTA / 激活态统一 Ink 800→950；文字与箭头同色。
- [ ] 文本与背景对比达标；关键文字 ≥ 10.5 px；触控 ≥ 44。
- [ ] 真实照片保留自然色彩，压字处有 scrim；非照片区域不引入彩色。
- [ ] 玻璃只出现在 Dock/浮层；普通卡片保持不透明。
- [ ] 使用 [组件 UI 规范](./nocturne-component-standard.md) 的组件与 Wot 变量，不硬编码 hex。

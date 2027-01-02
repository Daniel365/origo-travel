# 沅弈游（OrigoTravel） · Nocturne 组件 UI 规范

> 版本 **v1.0 · 2026.12**  
> 对齐：**Wot UI v2.6.0 文档语义**（项目当前依赖 `@wot-ui/ui ^2.3.1`，实际属性以 `wot info` / `wot doc` 为准）  
> 视觉基准：Figma [`09 · 组件规范 / Nocturne Components`](https://www.figma.com/design/E8EMtRahbmlcvnlyKZSG84/Untitled?node-id=149-4071)（`149:4071`）  
> 基础规范：[Nocturne UI 规范](./nocturne-ui-standard.md) · Figma [`01 · UI 规范 / 沅弈游（OrigoTravel）Nocturne`](https://www.figma.com/design/E8EMtRahbmlcvnlyKZSG84/Untitled?node-id=149-3817)（`149:3817`）

![Nocturne 组件规范](./previews/nocturne-component-standard.png)

---

## 0. 总原则：借用语义，不照搬皮肤

- **保留 Wot UI 的组件行为**：props、事件、slot、禁用/加载/错误状态和无障碍默认值。
- **重映射视觉变量**：把 Wot 的默认绿色/蓝色主题映射为 Nocturne 墨白体系；业务代码不直接写 hex。
- **外部容器负责圆角**：列表/内容卡片由外层 `CellGroup` 或 `.nc-card` 提供 r8、hairline 与阴影；Cell 自身不画圆角。
- **先查再用**：项目约定使用 wot-ui 组件前先查 API（`wot info` / `wot demo` / `wot doc`），不靠记忆写 props。

### 主题语义映射

| Wot UI 语义 | Nocturne 值 | 备注 |
|---|---|---|
| `$primary-6` | `#111111` | 主操作始终墨黑 |
| `$filled-opposite` | `#FFFFFF` | 墨底上的对白 |
| `$text-main` | `#111111` | 标题、值 |
| `$text-auxiliary` | `#5E5F63` | 说明、未激活图标、占位符 |
| `$border-main` / `$close-color` | `#E5E5E8` / `#F1F1F3` | 发丝线 / 浅表面 |
| `$danger-main` | `#A5412B` | 只用于异常状态 |
| `$radius-large` | `8px` | 外卡 |
| `$padding-loose` / `$padding-extra-loose` | `12px` / `16px` | 内边距与行内节奏 |

> 不要使用 Wot 默认的 `success` 绿色、`warning` 橙黄或 `info` 蓝色作为大面积填充；语义仍保留，但视觉落到墨色 + 文案/图标或 Warn 700。

---

## 1. Button 按钮 `wd-button`

### 1.1 Wot API 对照

| 维度 | Wot UI v2 值 | Nocturne 取舍 |
|---|---|---|
| `type` | `primary / success / info / warning / danger` | 视觉只用 `primary` 一套墨色；危险操作靠文案与 Warn 文本提示，不造红色大按钮 |
| `variant` | `base / plain / dashed / soft / subtle / text` | 使用 `base / plain / soft / text` 四档 → Primary / Secondary / Subtle / Text；不使用 dashed |
| `size` | `mini 28 / small 32 / medium 40 / large 44` | `medium 40` 为默认；表单主按钮可用 `large 44`；mini/small 仅用于面板/表格内，热区仍需 ≥ 44 |
| 外形 | `round`、`block`、`hairline` | 胶囊一律 `round`；表单底部用 `block`（100%） |
| 状态 | `disabled`、`loading`、`icon`、`text` | 禁用降不透明度/换浅底；loading 禁止重复点击并显示白色旋转标记；icon-only 需 aria-label |

### 1.2 视觉规格（对应 Figma Button Board）

| 变体 | 造型 | 文字 |
|---|---|---|
| **Primary** | 高 40（尺寸 28/32/40/44），完全胶囊，垂直渐变 Ink 800 `#2B2B2D` → Ink 950 `#111111`，行动阴影 `0 8 20 / 24%` | 白 `#FFFFFF`，PingFang SC Semibold `13 / 18`，右侧箭头与文字同色 |
| **Secondary** | 白底 `#FFFFFF` + 1 px Hairline `#E5E5E8`，胶囊；无强阴影 | Ink 950，Medium/Semibold `13 / 18` |
| **Subtle** | Porcelain 200 `#F1F1F3` 底，无描边或极弱边，胶囊 | Ink 950 |
| **Text** | 无底无边，纯文字按钮 | Ink 950 Medium；按下可用 6% Ink 底 |
| **Disabled** | Porcelain 200 底，文字 Fog 600 / 整体不透明度 ≤ 0.45（按平台标准 `disabled` 统一） | 不可点击 |
| **Loading** | 墨色渐变同 Primary，左侧 16 px 旋转标记 + 「生成中…」 | 白；期间 `disabled` 防重复提交 |
| **Icon only** | 44 × 44 点击区域，视觉可 36–40 圆形，白底/hairline 或墨底白图标 | 提供 `aria-label`；不单独用图标表意 |

**Anatomy & API 表**

- 高度：mini `28` · small `32` · medium `40` · large `44`
- 圆角：`Full`（胶囊 `999`）
- 内边距：横向 `16–24`，图标 ↔ 文字 `8`
- 文字：PingFang SC Semibold `13 / 18`
- 底色：Ink 800 → Ink 950 垂直渐变（文字/图标为白）
- 状态：`default · pressed · loading · disabled`
- 变体：`primary · secondary · subtle · text`

### 1.3 落地变量示例

```css
/* 组件根节点可加自定义 class；变量名以当前 Wot 版本为准 */
.nc-button.wd-button {
  --wot-button-primary-bg: linear-gradient(180deg, #2b2b2d 0%, #111111 100%);
  --wot-button-primary-bg-active: #111111;
  --wot-button-primary-color: #ffffff;
  --wot-button-primary-plain-bg: #ffffff;
  --wot-button-primary-plain-border: #e5e5e8;
  --wot-button-primary-soft-bg: #f1f1f3;
}
```

- 文字与图标间距 8，热区不足 44 时使用透明外扩（不放大视觉）。
- 任何时候一屏只有一个 Primary；次要动作使用 Secondary/Subtle/Text。
- 主按钮不受 `success / warning / danger` 默认皮肤影响：需要警示时用文案与 Warn 700 的 icon/辅助文字说明，按钮仍保持墨色体系。

---

## 2. Text 文本 `wd-text`

### 2.1 类型语义

| `type` | Nocturne 颜色 | 用法 |
|---|---|---|
| `default` | Ink 950 `#111111` | 主文案、标题、关键信息 |
| `primary` | Ink 950（可加 Semibold） | 强调关键结论或动作，不加彩色 |
| `warning` / `error` / `danger` | Warn 700 `#A5412B` | 仅「待确认 / 超期 / 失败 / 请尽快处理」等异常 |
| `success` | Ink 950 + 对勾图标/文字 | 不用绿色 |
| `info` | Fog 600 `#5E5F63` | 提示与补充 |

### 2.2 Wot API 到视觉规范

| 能力 | 规则 |
|---|---|
| `type` | 映射见上表；业务禁传十六进制颜色，统一用语义 type 或 token |
| `size` / `line-height` | 中文 UI 正文 `13–14 / 20–22`；Caption `10.5–11.5 / 15–17`；必须读懂的文案 ≥ `10.5` |
| `mode` | `text / date / phone / name / price`：日期、价格、电话用 Wot 内置格式化；价格/日期数字区建议用 Inter 等宽数字 |
| `decoration` | 默认 none；链接可 underline，正文不靠下划线/斜体装饰 |
| `bold` | 只加在需要对比的层级（标题、数值、选中），不要整段加粗 |
| `prefix` / `suffix` | 图标/单位/状态跟随语义色；不把彩色 icon 塞入正文 |
| `lines` | 长标题/卡片摘要 `lines="2"` 做行数截断，不出现单字孤行；操作值不截断 |
| slots | `prefix / default / suffix` 用于前后缀状态；保持语义 textContent 可读 |

### 2.3 Rules（来自 Text Board）

- 中文界面用 PingFang SC；衬线只做标题与情绪短句，不做界面正文。
- 字重分四级：Regular / Medium / Semibold / Bold，关键数字/结论才升级字重。
- 正文与说明对比度 ≥ `4.5 : 1`，不用浅灰当正文。
- Warn 只给异常；完成态用墨字 + 完成图标。
- 双行截断时保证信息仍能一眼读完；Wot `mode` 负责格式化，样式只做展示。

---

## 3. Cell 单元格 `wd-cell` / `wd-cell-group`

**核心原则：Cell 是行，Card 是组。** 圆角 8 px 和阴影属于外层卡片/`CellGroup`，不属于 Cell 自己；Cell 本身 `radius = 0`，通过 1 px 发丝线、间距、对齐建立层次。

### 3.1 Anatomy · Agenda Cell 示例

Figma 验收样本（`149:4166` 所在 Card）：两行日程，高 120（行高 55 × 2 + 上下留白/发丝线），白瓷卡 `r8`：

- **01 prefix**：时间 / 图标 / 选择框。时间列宽 52，数字用 Inter SemiBold 15 / 22 Ink 950；
- **02 title**：节日/任务标题，PingFang SC Medium `15.4 / 22`，Ink 950；
- **03 label**：地址/状态副标题，Fog 600 `10.3 / 15`，与 title 间距 `4`；
- **04 suffix**：尾部媒体/状态/chevron，距正文 `12`；缩略图圆 40 × 40；状态胶囊高 22；
- **05 divider**：1 px `#E5E5E8`，从文字列起始（不横贯 prefix 到卡片边缘）；
- **06 row**：左右内边距 16，垂直居中。

### 3.2 行密度（Densities）

| 类型 | 行高 | 结构 | 典型场景 |
|---|---|---|---|
| **Agenda · 两行** | 55 px | 左右 16，前导 52，gap 12；标题 15.4/22，说明 10.3/15，上距 4 | 今日安排、时间线 |
| **Action / 菜单** | 56 px | 图标 Tile 34 + gap 12；标题 15/22，说明 11/16，尾部 chevron 18 | 我的-常用功能、设置 |
| **Task / 选择** | 39 px | 选择框 16 + gap 12；标签 13/19，尾部 pill 22，左右 16，垂直居中 | 待处理清单、偏好选择 |

> 同一组内不要混用超过两种密度；高密度 Task 若放缩略图或多行说明，升级为 Agenda 行。

### 3.3 `wd-cell` props / slots 映射

| Wot API | Nocturne 规格 |
|---|---|
| `title` | 主标题 15.4 / 22（Menu/Action 15/22），Ink 950 |
| `label` | 说明 10.3 / 15，Fog 600，`margin-top: 4` |
| `value` | 尾部值，右对齐，Ink 950；单行省略 |
| `placeholder` | 仅 `value` 为空时显示；Fog 600；长列表缺省值可用统一「—」，不要每行留空 |
| `prefix-icon` | 20 px 线稿或 slot 前导（时间/图标/check） |
| `suffix-icon` | 16–20 px，使用频率低；媒体/状态优先走 suffix slot |
| `is-link` + `arrow-direction` | 导航行显示 18 px chevron（right/up/down/left）；非导航选择行不加 chevron |
| `clickable` | 有 action 才开；按下底色 `rgba(17,17,17,.06)`（`--wot-cell-tap-bg`） |
| `size="large"` | 左右内边距 `16`；紧凑列表使用默认/自定义密度 |
| `center` | 多行/带图的行垂直居中；纯文字单行可保持基线对齐 |
| `title-width` | 表单类固定标签列宽，建议 `88px`（移动）或 96px；超出省略或换行规则提前定 |
| `value-align` | `left / right / center`；数值/短状态右对齐，长值是开头对齐 |
| `ellipsis` | 单行省略（标题/值），非关键说明可双行；不截断可操作内容 |
| `required` + `asterisk-position` | 必填星号用 Warn 700，置于标签前/后按 Wot 规则，语义同时通过 `aria-required` 表达 |
| `layout="vertical"` | 长字段/说明放标题下方；`label` 上边距 8，`value` 左对齐 |
| `slots` | `prefix / title / label / default / suffix`；复杂状态通过后缀 slot 注入胶囊/缩略图，不修改 DOM 结构层级 |

### 3.4 `wd-cell-group` 分组

- 分组标题用 Noto Serif SC SemiBold `20 / 26`（区块标题）或 `15 / 22`（卡内小标题）；标题上方间距大于下方。
- `border` 提供组内发丝线；需要卡片时优先用 `insert` 或外层 `.nc-card` 统一包 r8、hairline 与 Surface 阴影；**不要既给 group radius 24，又给每个 cell 自己圆角。**
- 组内最后一行的 divider 不显示；组与组间距 `12–20`；组内最多 4–6 行为宜，超出按语义拆组。
- 设置/偏好行：左侧 34 px icon tile（Porcelain 200 底、无描边或极弱边、圆角 8/10）放线稿图标；右侧 chevron 或当前值；危险操作才用 Warn 700 文本。

### 3.5 Cell 颜色变量映射

| Wot Cell 变量 | Nocturne |
|---|---|
| `--wot-cell-bg` | Porcelain 50 `#FFFFFF` |
| `--wot-cell-bg-active` / `--wot-cell-tap-bg` | Ink 950 @ 6% `rgba(17,17,17,.06)` |
| `--wot-cell-title-color` | Ink 950 `#111111` |
| `--wot-cell-label-color` | Fog 600 `#5E5F63` |
| `--wot-cell-value-color` | Ink 950 `#111111` |
| `--wot-cell-placeholder-color` | Fog 600 `#5E5F63` |
| `--wot-cell-icon-color` / `--wot-cell-arrow-color` | Fog 600 `#5E5F63` |
| `--wot-cell-border-color` | Line/Hairline `#E5E5E8` |
| `--wot-cell-required-color` | Warn 700 `#A5412B` |
| `--wot-cell-radius` | `0`（圆角由外卡 `8px` 提供） |
| `--wot-cell-arrow-size` | `18px` |
| `--wot-cell-padding` | `16px`（large） |

> 上表变量名以 Wot UI v2.6.0 文档为参照；升级依赖前用 `wot info wd-cell` 复核。

### 3.6 推荐落地片段

```vue
<template>
  <wd-cell-group :border="true" custom-class="nc-cell-group">
    <wd-cell
      title="日落晚宴"
      label="Cenang Beach · 已预订"
      clickable
      is-link
    >
      <template #prefix>
        <span class="nc-cell-time">19:00</span>
      </template>
      <template #suffix>
        <view class="nc-cell-thumb" aria-hidden="true"></view>
      </template>
    </wd-cell>

    <wd-cell title="双人 SPA" label="Resort" clickable>
      <template #prefix>
        <span class="nc-cell-time">21:00</span>
      </template>
      <template #suffix>
        <text class="nc-status-pill nc-status-pill--warn">待确认</text>
      </template>
    </wd-cell>
  </wd-cell-group>
</template>

<style scoped>
.nc-cell-group {
  overflow: hidden;               /* 让内部按压态/分隔线跟随外卡 r8 */
  border-radius: 8px;
  background: #ffffff;
  box-shadow: 0 8px 22px rgba(17, 17, 17, 0.10);
  border: 1px solid #e5e5e8;
}
.nc-cell-group :deep(.wd-cell) {
  --wot-cell-bg: #ffffff;
  --wot-cell-title-color: #111111;
  --wot-cell-label-color: #5e5f63;
  --wot-cell-value-color: #111111;
  --wot-cell-icon-color: #5e5f63;
  --wot-cell-arrow-color: #5e5f63;
  --wot-cell-border-color: #e5e5e8;
  --wot-cell-tap-bg: rgba(17, 17, 17, 0.06);
  --wot-cell-required-color: #a5412b;
  --wot-cell-arrow-size: 18px;
  --wot-cell-radius: 0;
  padding: 0 16px;
}
.nc-cell-time { width: 52px; font: 600 15px/22px Inter, sans-serif; color: #111111; }
.nc-cell-thumb { width: 40px; height: 40px; border-radius: 50%; background: #e5e5e8; }
.nc-status-pill { display: inline-flex; height: 22px; align-items: center; padding: 0 10px; border-radius: 999px; font-size: 10.5px; line-height: 16px; }
.nc-status-pill--warn { background: #f1f1f3; color: #a5412b; }
</style>
```

> 注：prefix 列宽、缩略图等 Agenda 特化样式用少量局部 class 控制；其余状态/交互继续由 `wd-cell` 提供，不另写一套 cell 逻辑。

---

## 4. Chip / 标签与筛选

| 类型 | 规格 |
|---|---|
| Filter · 选中 | 高 30、全圆 `r14/full`，Ink 800→950 渐变，White Semibold `12 / 18`，Action 阴影低档 |
| Filter · 默认 | 白底 `#FFFFFF`，1 px Hairline，Ink 950 Medium `12 / 18`；不加彩色点 |
| Filter · 布局 | 横向排列 gap 8–10；最多一屏一行横滑，当前项始终可见 |
| Status pill | 高 22，左右 padding 10，r11/full；底色统一 Porcelain 200 `#F1F1F3`；字号 `10.5 / 16` Medium |
| 状态语义 | 中性/已完成：Fog 600；待确认/超期：Warn 700 `#A5412B`；不用绿色 |

- 标签只放关键字或状态，不放长句。可用 Wot `wd-tag` 或语义 class 封装；色彩仍受 Nocturne 变量约束。
- 选中态必须同时改变底色（墨色）和字重（Medium→Semibold），不只变色。

---

## 5. Surface / 卡片

| 类型 | 半径 / 配方 | 使用上限 |
|---|---|---|
| **Standard** | **r8** · `#FFFFFF` · 1 px Hairline · `0 8 22 #111 10%` | 绝大多数内容、列表、表单、设置、待办 |
| **Media** | r24 · 图片 `FILL` 封面 + `#111111` scrim（约 43%，或深场 `#080B12` 80–96% 渐变）+ 白字 | 路线图卡、活动/文章封面；一屏 ≤ 2 |
| **Feature** | r30 · 白瓷/浅墨主视觉，`Raised 0 12 28 16%` 或舞台深场 | 每屏仅 1 张：Hero、AI 输入、主推卡 |

- 内容卡**一律 r8**，不要再用 24–30 圆角包住普通信息；媒体才用 r24，主视觉才用 r30。
- 卡片内边距 16；同级卡片间距 12；区块间距 20。**禁止卡片嵌套卡片**；内部需要分组时用 divider 或背景分区，不再叠一张带阴影的卡。
- 图片上的文字必须可读：Media 卡可使用 `#111111` 43% 覆盖或底部渐变 scrim；白字配 `#080B12` 80–96% 渐变，绝不能裸压图片。
- 大卡片若配 Editorial 短句，最多一句，用 Playfair Display Italic，13–18，不参与信息阅读。

---

## 6. AI Composer（特征模式）

组件规范中的 **AI 输入卡**属于页面主视觉，不是普通输入框；它把「说一句 → 生成行程」变成旅程的入口。

**规格 · 350 × 142 · r30**

- 容器：白瓷玻璃 Porcelain 50（可用 `#FFFFFF → #F7F7F8` 极轻垂直过渡），1 px Hairline，柔墨影 `0 12 32 / ~16%`；全屏只有这一个 r30 输入卡。
- 顶部：26 × 26 r13 墨色渐变 badge（`AI` 白字小标或 sparkle 线稿）+ Caption「行程助手」Fog 600 9.8/16。
- 输入句：Noto Serif SC SemiBold `17.5–20 / 26–28`，Ink 950；焦点态 1.5 px Ink 光标（opacity .9），占位文案 Fog 600 并保持相同衬线气质。
- Metadata：日期/人数等用 PingFang SC Regular `9.8–10 / 16`，Fog 600；图标 20 px 线稿。
- 主操作：100 × 36 r18，Ink 800→950，White PingFang SC Semibold `11.5 / 17`，文案「生成行程 ↑」，箭头与文字同色，Action 影。
- 禁止：紫色/橙色渐变、光球装饰、玻璃反光叠层、多颗 r30 卡片同屏竞争。

**状态**

| 状态 | 表现 |
|---|---|
| Empty | 显示占位提问句（衬线），CTA 禁用/轻量；保留明确的输入提示 |
| Focus | 光标 Ink 950 .9，不改变卡片底色；键盘弹起时卡片上移不被遮挡 |
| Filled | CTA 可用，墨色渐变保持唯一焦点 |
| Loading | CTA 文案「生成中…」+ 旋转标记，按钮禁点；不可重复提交 |
| Error | 保留用户输入；卡片内/下方用 Warn 700 文案「生成失败，请重试」+ Secondary 重试按钮，不弹红色卡片 |

---

## 7. Floating Dock 底部导航

**底部导航是整套视觉的色彩基准。** 所有激活态/主 CTA 的墨色渐变都应与 Dock 同源。

**规格（对照 Figma Dock Board）**

- 定位：x20 · y762 · w350 · h62 · r31；距屏幕左右 20，底部与安全区留白配合（Home Indicator 用 Ink 950 26%）。
- 背景：`white 92%` + `backdrop blur 28` + `1.2 px white 95% hairline`。
- 投影：`0 12 28 #111111 16%` + `0 4 16 #111111 5%`。
- Active Pill：106 × 44，r22；Ink 800→950 渐变；Action 影 `0 8 20 ~24%`；位置 x6 / x122 / x238（三 tab 等分）。
- 图标：20 × 20，1.65 px 线稿；激活 White，未激活 Fog 600。
- 标签：PingFang SC `13 / 18`；激活 White Semibold，未激活 Fog 600 Medium。
- 三 tab：规划 / 行程 / 我的；标识当前所在，不混入「发布」等临时入口。

**落地**

- 若用 `wd-tabbar` / `wd-tabbar-item`，通过外层 `custom-class`/主题变量覆写其背景、颜色、激活态与阴影；不要逐按钮硬编码颜色。若组件库内建圆角/颜色不可完全覆写，保留 `wd-tabbar` 的路由/可访问性能力，在外层自绘 pill。
- 页面内容底部留出 ≥ 90 px（Dock 下缘 824 + 安全区），避免最后一张卡被 Dock 遮住。
- 不把 Dock 样式复制到普通底部工具条；Dock 是全局导航的唯一玻璃层。

---

## 8. Empty / 反馈占位（`wd-empty`）

- 可以用 Wot `wd-empty` 的 `icon` / `icon-size` / `tip` / `image` / `bottom` 能力，但换成 Nocturne 视觉：线稿图标或灰度真实摄影的简洁空状态，不用彩色插画/emoji。
- 尺寸：图标/插图 64–88（默认 98 可下调）；文案 Fog 600 `13 / 20`；标题 Ink 950 `15–20 / 24–28`；底部操作只放一个 Primary 或 Secondary，margin-top 20。
- 文案公式：**发生了什么 + 下一步怎么做**（例：「还没有进行中的行程」+「告诉 AI 你想去哪 → 生成行程」）。
- 空状态不是装饰位：不要加无意义的大插画压过页面，不要在加载失败时用空状态掩盖重试入口。
- 加载占位使用 Porcelain 200 → Porcelain 100 的轻微骨架动画；错误用 Warn 700 文案 + 明确的重试操作；不改变主色。

---

## 9. 组件状态总表

| 组件 | Default | Pressed / Focus | Loading | Disabled | Error / Warning |
|---|---|---|---|---|---|
| Button | 见 §1 | 背景加深到 Ink 950 / 浅底 6% ink | 白色 spinner + 锁定点击 | 浅底/Fog，不响应 | 不用彩色按钮；文案/辅助 Warn |
| Text | Ink 950 | — | — | 不适用 | 仅 Warn 700 表示异常/待处理 |
| Cell | 白底 Ink/Fog | Ink 6% 底，可点击才出现 | 尾部可切 loading icon，不改变行高 | 不设 `clickable`/`is-link`；值保留但不可操作 | required星号/错误说明 Warn；不整行红底 |
| Chip | 白底描边 | 选中墨底白字 | — | Fog 600 + Porcelain 200 | 待确认用 Warn 文字，不用红底块 |
| AI Composer | 空占位、CTA 轻量 | Ink 光标 + 墨主按钮 | 生成中…禁用重复提交 | 输入不完整时 CTA 不可用 | 保留草稿 + 行内 Warn + 重试 |
| Dock | 白玻璃 + Fog 图标 | Active pill 墨渐变 + 白字 Semibold | — | — | — |

---

## 10. 实现检查清单

- [ ] 是否先查了当前 Wot UI API（`wot info wd-*`）再写代码？
- [ ] 组件颜色是否来自 Nocturne token / Wot CSS 变量，而不是逐处 hex？
- [ ] 外卡是否统一 r8 + Hairline + Surface 阴影，Cell 自身是否 radius 0？
- [ ] Cell 行密度是否对应 Agenda 55 / Action 56 / Task 39，且同组不超过两种密度？
- [ ] `is-link` 是否只用于导航行、`clickable` 只用于有动作的行？
- [ ] 空值位是否用 `placeholder`，非关键长文本是否按 lines/ellipsis 截断？
- [ ] 主按钮/激活态是否同源 Ink 800→950，文字/箭头对比是否达标？
- [ ] 触控区域 ≥ 44 × 44？加载/禁用是否防重复提交？状态是否不只靠颜色？
- [ ] Dock 是否保留底部安全区，内容不被遮挡？
- [ ] 无彩色渐变按钮、无紫色/橙色控件、无无意义玻璃叠层？

---

## 11. 参考

- [Wot UI · Button](https://wot-ui.cn/component/button.html)
- [Wot UI · Cell / CellGroup](https://wot-ui.cn/component/cell.html)
- [Wot UI · Text](https://wot-ui.cn/component/text.html)
- [Wot UI · Empty](https://wot-ui.cn/component/empty.html)
- 文档核对版本：Wot UI v2.6.0；项目 `travel-companion-app/package.json` 使用 `@wot-ui/ui ^2.3.1`。升级或在业务里用到新 prop 时，以本机 `wot` CLI / 官方文档为准。

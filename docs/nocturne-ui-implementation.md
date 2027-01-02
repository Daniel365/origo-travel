# 沅弈游（OrigoTravel）Nocturne 前端改版说明

> 对应 Figma：`E8EMtRahbmlcvnlyKZSG84` / Page 1  
> 设计基线：`09 · 设计规范`、`15 · 组件规范`、`03/04/05` 墨黑三屏、`10–14` 行程全流程、`15–21` 新用户与账户状态、`22–26` 反馈状态。  
> 代码位置：`travel-companion-app/`（uni-app + Vue 3 + Wot UI v2）。

## 1. 目标与原则

- 把原有 Wot starter 默认蓝/绿语义色，统一为 Nocturne 的 **墨黑、瓷白、雾灰** 三阶中性色；彩色只来自真实旅行照片，以及唯一的状态警示色 `Warn/700`。
- 先改公共层（主题 token、底部导航、弹层、按钮、导航、提示），再改页面。页面内不再散落色值，统一引用 CSS 变量。
- 保留现有接口、路由、鉴权和业务行为，不新增假接口。设计稿中依赖新后端能力的独立页面（验证码登录、预算录入、逐项偏好设置）先复用现有页面承载，接口就绪后再拆出独立路由。
- 复用 Wot UI v2 的组件语义（Button / Text / Cell / Empty / Popup / Tabs 等），只重排视觉 token；不复制一套与 Wot 平行的无效组件库。

## 2. 色彩与材质

| Token | 值 | 用途 |
| --- | --- | --- |
| `Ink/950` | `#111111` | 主文字、深色主按钮终点、选中态 |
| `Ink/800` | `#2B2B2D` | 主按钮/选中态渐变起点 |
| `Fog/600` | `#5E5F63` | 次级文字、说明、未激活图标（白底 ≥ 6.3:1） |
| `Porcelain/50` | `#FFFFFF` | 卡片、磨砂玻璃底 |
| `Porcelain/100` | `#F7F7F8` | 页面底色 |
| `Porcelain/200` | `#F1F1F3` | 轻胶囊、时间 chip、图标底 |
| `Line/Hairline` | `#E5E5E8` | 1px 发丝线、分隔线、浅描边 |
| `Night/Abyss` | `#0A0A0C` | 深色 Hero 起点 |
| `Night/Dusk` | `#202024` | 深色 Hero 终点 |
| `Warn/700` | `#A5412B` | 待确认、待处理、破坏性操作等唯一语义警示 |

规则：

1. 中性色承担 ≥ 95% 的界面面积；`Warn/700` ≤ 2% 且只表示状态，不做装饰。
2. 照片是唯一多色区域；深色舞台优先真实照片 + 墨色渐层，不再叠紫色、橙色特效。
3. 主操作、选中胶囊、激活导航共用同一组墨色渐变：`#2B2B2D → #111111`。
4. 轻层使用 1px hairline 与柔和墨影；阴影统一带垂直偏移，禁止 0 偏移彩色光晕。
5. 对比度：正文/占位 ≥ 4.5:1，大标题 ≥ 3:1；已知组合（Fog on 白 6.38、Fog on 瓷白 5.96、Warn on 瓷白 5.78、白 on Ink 18.88）。

## 3. 字体、字号与间距

- **展示衬线**：`Noto Serif SC / Songti SC / STSong / serif`。Hero 标题 38–44 / 48–56，页面标题 26–32 / 36–44，模块标题 19–22 / 28，卡片标题 18–20 / 28。优先系统已有字体，不额外请求网络字体。
- **UI 无衬线**：`PingFang SC / -apple-system / BlinkMacSystemFont / sans-serif`。正文 15 / 24，次级 13 / 20，微文案 11–12 / 16–18。
- **数字与英文**：`Inter / ui-sans-serif / system-ui`，统计数字用 tabular-nums，英文标句用 `Playfair Display / Georgia / serif` italic。
- **间距**：4 基准（4/8/12/16/20/24/32/40）；页面左右 20；模块间距 28；标题上留白大于下留白；避免卡片嵌套卡片。

## 4. 形状与阴影

- 胶囊：999（Chip / 主按钮 / 底部 Dock 内 Active Pill）。
- 标准内容卡：8；Tab / 次级按钮：12–14；媒体卡：24；Hero 舞台下圆角：32；AI Composer：28；Sheet 顶部：28。
- 卡片默认：白底、1px hairline、`0 12px 28px rgba(17,17,17,.08), 0 2px 6px rgba(17,17,17,.04)`。
- 浮层：白 92% 底 + 28px backdrop blur + 发丝边 + 墨影。
- 深色舞台：圆图/光圈只做空间纵深感；动效以一次缓慢 drift 或 fade 为主，不做持续高亮呼吸。

## 5. Wot UI v2 → Nocturne 组件映射

| 设计组件 | Wot UI 语义 | Nocturne 落地 |
| --- | --- | --- |
| Button | `wd-button`: `type=primary|info`, `variant=base|plain|text`, `loading/disabled/block/round` | 统一经 `NcButton` 使用；primary 墨色渐变胶囊，secondary 瓷白细边，ghost/plain 透明，text 仅文字；loading 禁点，禁用透明度 .38。 |
| Text | `wd-text` 的层级/截断语义 | 通过 `.nc-display` / `.nc-title` / `.nc-body` / `.nc-caption` 与 CSS 变量实现；正文只使用 Ink/Fog，警示使用 Warn。 |
| Cell | `wd-cell` 的 title / label / value / arrow / clickable | 菜单、日期、信息行：白瓷底 + 发丝线分隔，左侧 40px 墨线图标 tile，右侧值 Fog，可点击行带箭头；整行至少 48px 高。 |
| Empty / State | `wd-empty` 的 icon/tip/bottom 结构 | `NcEmpty`：白色卡片内 56px 浅瓷圆 + 墨线图标、衬线标题、Fog 说明、主操作按钮；用于登录、网络失败、数据为空。 |
| Tabs | `wd-tabs` 的切换语义 | 详情页大 Tab 用自绘横向胶囊导航（6 项），白瓷底、当前项墨色胶囊；日期条用横向 scroll-view 胶囊，选中为墨色。 |
| Popup / Sheet | `wd-popup` 的 `position=bottom` | `NcSheet` 包装：28px 顶部圆角、抓手、衬线标题、关闭按钮、主操作墨色胶囊。 |
| Input | 原生 `textarea` / `wd-datetime-picker` | 首页 Composer 用自动增高 textarea + 日期/人数胶囊；保留原有日期选择器与校验逻辑。 |
| Toast / Dialog / Loading | 现有全局封装 | 只改视觉：墨黑胶囊 toast、白瓷圆角 dialog、墨色 loading；不改调用接口。 |

## 6. 页面与状态

### 6.1 首页 `/pages/index/index`（对应 03 / 01）
- **默认**：Hero 用真实日落照片压深色渐层 + 衬线大标题「下一趟，想去哪？」；右上头像；右侧裁切记忆卡；下方白色发光 AI Composer 叠在舞台下缘。
- **输入**：Composer 内有「AI 行程提案」、正文 textarea、日期与人数胶囊、墨色「生成行程 ↑」；空输入给 toast；生成中禁用 + loading；登录后打开偏好 Sheet。
- **继续规划**：已登录时读取第一页最新 1 条行程，展示最近行程卡；无行程则显示瓷白提示卡，引导说出第一趟。点击去详情。
- **灵感**：三张真实照片横滑卡，点击填入示例 query；保留支持目的地说明。
- **偏好 Sheet**：同行人/节奏/强度三组胶囊；`useDefaults` 立即生成；确认生成。

### 6.2 行程列表 `/pages/trips/index`（对应 10 / 11）
- **未登录**：深色 Hero「旅途，从这里开始」+ 登录提示卡 + 去登录。
- **已登录且 0 条**：Hero 标题「第一趟，从一句话开始」；一张深色海岸空状态卡「Hello, somewhere.」+ 主按钮回到首页；三张轻灵感胶囊作为快捷起步（写入首页草稿）。
- **加载失败**：Hero 下 NcEmpty 白色卡，重试主按钮。
- **列表**：Hero 显示「我的行程」+ 趟数；最近一条成为深色封面 Feature 卡；下方白色列表卡（缩略图、标题、日期/天数、状态、预算、删除）；保留下拉刷新、触底加载、删除确认与成功 toast。
- **空/加载**：首次加载清空旧状态由 `loaded` 控制，不闪空。

### 6.3 首页等底部 Dock
- 替换 Wot 平铺 tabbar 为固定白色磨砂悬浮 Dock（左右 20、高 62、圆 31）；墨色渐变 Active Pill 根据路由移动（规划 x=6 / 行程 x=122 / 我的 x=238）。
- 三个标签：规划、行程、我的；未激活 Fog 线图标 + Fog 文字，激活白色图标 + 白色 Semibold；z-index 低于弹层。

### 6.4 行程详情 `/subTrip/detail`（对应 04 / 13 / 14 / 15 的现有数据承载）
- 保留 `loadTrip`、路由 id、所有接口流程。
- 顶部深色封面 Hero（真实照片 + 墨色渐层）+ 返回按钮；`TripSummary` 改为 Hero 下信息：衬线大标题、状态、日期人数、预算、路线与标签。
- 日期条横向滚动，选中的一天驱动 `TripTimeline` 单日视图；默认今天（行程进行中）或第 1 天。
- 六大 Tab：行程 / 签证 / 倒计时 / 行李 / 酒店 / 预算。用横向胶囊导航；内容卡统一白瓷 r8，不再使用紫色、蓝色、绿色语义文字。
- 时间轴每项为白色卡：时间、类型、标题、地点、时长、费用、状态与操作（调整/删除）；无高风险色仅 Warn。
- 酒店：保留全部/每晚/图片切换、pick、换酒店/选酒店；卡片 Nocturne 样式。
- 预算：总览由旧彩色渐变改为墨黑渐变卡 + 白色数字；分类条全部用 Ink/Fog；金额保留。
- 风险清单：白卡 + 左侧墨/Warn 状态条；建议行普通正文。
- 底部固定白色磨砂工具栏：调整顺序 / 一键优化 / 导出，保留原事件与权限判断。
- 权限：登录后可改、非本人只读保持原逻辑。

### 6.5 行程排序 `/subTrip/sort`
- 只换视觉：白瓷页面、无紫/蓝、拖拽卡 r8 + hairline + 墨色拖拽把手，保留 `moveTripItem` 和保存逻辑。

### 6.6 我的 `/pages/mine/index`（对应 05 / 16 / 17）
- **未登录**：Hero「我的」+ 访客卡 + 去登录/注册；保留隐私说明、语言入口。
- **已登录**：Hero 真实照片 + 衬线「我的」+ 手写感 `Voyage` 水印 + 编辑入口；白瓷 Profile 卡（cover 照片、白泛光渐变、墨色圆形 T、昵称、同行人/偏好、统计 1/7/2 用真实数据）；菜单卡（个人资料 / 偏好设置 / 语言）；黑墨 Guide 卡（去规划）；退出登录。
- **弹层/设置**：偏好、语言、隐私继续可用；颜色去蓝，保留原逻辑。

### 6.7 登录 `/subUser/login`（对应 18）
- 保留全部登录/注册 Tab、字段校验、图形验证码、倒计时与错误处理；改为纸面/深色双段 Hero + 白瓷大表单卡 + 墨色主按钮。微信/手机号入口按现有能力保留。
- 不实现支付或会员假页面：现有账户接口暂无权益数据。

### 6.8 全局反馈
- `GlobalToast`：墨色胶囊 + 白字 + 状态图标（success 用白色对勾，warning/error 用 Warn 淡底/字），不是绿色/红色块。
- `GlobalDialog`：白瓷卡 r24 + 衬线标题 + 墨色主按钮 / 透明次按钮。
- `GlobalLoading`：深色半透明遮罩（不用蓝紫）+ 白色 loading 图标 + 白字。

## 7. 代码结构与验收

- `src/styles/nocturne.scss`：全局 token、Wot 语义覆盖、排版工具类、通用卡片/胶囊、公共组件全局样式。
- `src/components/NcButton.vue`、`NcSheet.vue`、`NcEmpty.vue`、`NcBrand.vue`、`NcHero.vue`：公共组件。
- `src/layouts/tabbar.vue`：自绘悬浮 Dock。
- 页面：`pages/index/index.vue`、`pages/trips/index.vue`、`pages/mine/index.vue`、`subTrip/detail.vue`、`subTrip/sort.vue`、`subUser/login.vue`。
- 子组件：`subTrip/components/*.vue` 与 `components/Global*.vue` 全部 token 化。
- 文案：新增的键必须同时补齐 `zh-Hans`、`zh-Hant`、`en`。
- 验收：`pnpm lint`、`pnpm type-check`、`pnpm build:h5`；浏览器以 390×844 截图检查无横向溢出、无 Wot 蓝/紫残留、对比度达标；网络/空/加载态可用。

## 8. 当前能力边界（不造假）

| 设计稿 | 当前真实能力 | 处理 |
| --- | --- | --- |
| 19 登录 / 20 手机号 / 21 验证码 | 现有 `login/register` 表单 + 图形验证码；短信验证码/微信一键登录无后端 | 改版登录页覆盖 18/19；手机号/验证码独立页待接口 |
| 03 路线分类 | 示例 query + 目的地列表，无 `/templates` 分类筛选接口 | 用本地三张灵感照片卡呈现，点击回填 |
| 13 行编辑 | 接口只暴露单项删除、优化、重排 | 时间轴操作保留当前三项，不添加不存在的编辑接口 |
| 14 选酒店 | 已有 `hotelPicks`、pick/换酒店/选酒店 | 在详情酒店 Tab 完整保留 |
| 15 预算 | 仅读预算与已录金额，无逐日/逐项录入开关接口 | 预算总览与占比真实展示；新增/编辑接口就绪后再写 |
| 22 优化 | 已有优化/建议流程 | 保留并统一 Sheet 风格 |
| 23 分享导出 | 已有 markdown/打印导出 | 保留并统一 Sheet 风格 |
| 24 设置偏好 | 偏好遵守只在生成时生效，无独立往返接口 | 首页生成前偏好 Sheet 承载 |
| 25 首次空态 | 已实现 | 首页/行程列表 |
| 26 章节骨架 | 已接入各详情 Tab / 状态卡 | 真实加载/失败/空态 |

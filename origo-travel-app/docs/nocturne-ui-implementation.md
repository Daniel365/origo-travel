# 沅弈游（OrigoTravel） 客户端 · Nocturne 夜航 UI 改造说明

> 适用仓库：`travel-companion-app`（uni-app · Vue 3.4 · TypeScript 5.5 · Pinia 2 · Wot UI 2 · UnoCSS）  
> 设计依据：[Nocturne UI 规范](../../docs/design/nocturne-ui-standard.md) · [Nocturne 组件规范](../../docs/design/nocturne-component-standard.md) · [全量页面地图](../../docs/design/nocturne-full-pages.md)  
> 视觉基准（Figma fileKey `E8EMtRahbmlcvnlyKZSG84`，Page 1）：首页 `120:1498` · 行程 `120:1587` · 我的 `120:1667`；规范 `149:3817` · 组件 `149:4071`；概念状态 `154:*`

## 1. 改造前架构结论

### 1.1 目录与职责

| 层 | 位置 | 结论 |
|---|---|---|
| 入口 | `src/main.ts`、`src/App.vue`、`src/App.ku.vue` | 应用入口是 `App.vue`；`App.ku.vue` 由 `@uni-ku/root` 自动挂载为全局根模板（`wd-config-provider` + `ku-root-view` + 全局反馈组件）。改造前它的 `useManualTheme().themeVars` 会把默认蓝色主色阶写成 `.page-wraper` 的行内 CSS 变量，是本次改造前主题不统一的主要来源。 |
| 页面 | `src/pages/{index,trips,mine}` | 主包只放 3 个 tab；`definePage()` 由 uni-pages 生成 `src/pages.json`。 |
| 分包 | `src/subTrip/{detail,sort}`、`src/subUser/login` | 详情、排序、登录；详情子组件与工具放分包内。 |
| 公共 UI | `src/components/`、`src/layouts/` | `AppNavbar`、全局 loading/toast/dialog、tab layout。 |
| 数据 | `src/api/`、`src/store/` | 全部经由 `alovaInstance`；只有 `userStore` 是实际业务 store。 |
| 文案 | `src/locales/{zh-Hans,zh-Hant,en}.json` | `i18nText()` 取文案，三包键必须一致；小程序端手动替换 `{placeholder}`。 |

### 1.2 主题为什么此前不生效

- `src/App.vue` 只 `@use '@wot-ui/ui/styles/theme/index.scss'`，Wot 语义仍是默认蓝/绿/橙；`src/uni.scss`、`src/theme.json` 也保留脚手架默认色。
- `App.ku.vue` 实际参与运行：它调用 `useManualTheme`，把 6 套彩色主色（默认蓝）作为**行内 style** 写到 `.page-wraper` 上，优先级高于全局 CSS 变量覆盖，也与 Nocturne「界面全中性、摄影是唯一多色区」冲突。审查时若只看 `main.ts` 的 `App.vue` 导入会误判它未挂载；以运行态 DOM 的 `style="--wot-primary-6: #1C64FD"` 与 `data-v` 样式为准。
- 页面大量直接写 `var(--wot-primary-6)`、`var(--wot-danger-main)`、`#db2777`、`rgba(28,100,253,.1)`，卡片统一 24rpx 圆角，没有层级/表面规范。
- 仓库无任何本地照片，首页/行程/我的缺少真实摄影素材。

**决策**：不恢复多色主题切换。把 Wot 语义变量整体重映射为 Nocturne 中性墨白（`$primary-6 → Ink 950`、`$danger-main → Warn 700`），只在舞台与摄影上保留暖橙/湖蓝/玫红。`App.ku.vue` 保留全局 provider 壳与反馈组件，但移除 `useManualTheme`、`themeVars` 和动态 `theme`，仅固定 `theme="light"`；`useManualTheme` / `manualThemeStore` 等旧主题文件不再被引用，后续可单独清理。

## 2. 令牌与主题落点

### 2.1 核心变量（`src/styles/nocturne.scss`）

| CSS 变量 | 值 | 用途 |
|---|---|---|
| `--nc-ink` | `#111111` | 主字、主操作终点 |
| `--nc-ink-800` | `#2B2B2D` | 墨色渐变起点 |
| `--nc-fog` | `#5E5F63` | 次字、说明、未激活图标 |
| `--nc-canvas` | `#F7F7F8` | 瓷白画布 |
| `--nc-mist` | `#F1F1F3` | 浅胶囊、弱表面 |
| `--nc-line` | `#E5E5E8` | 发丝线 |
| `--nc-abyss` | `#0A0A0C` | 深场 |
| `--nc-dusk` | `#202024` | 深场次级 |
| `--nc-warn` | `#A5412B` | 仅待确认 / 超期 / 异常 |

- Wot 覆盖落在 `page`、`body`、`html body .page-wraper.wot-theme-light` 等选择器上：`--wot-primary-1..10`、`--wot-text-*`、`--wot-border-*`、`--wot-filled-*`、`--wot-danger-main` 等；业务 CSS 不再新增 hex（舞台光和照片 scrim 例外）。`.page-wraper.wot-theme-light` 用 `html body` 提高权重，确保压过 Wot 按需注入的 `.wot-theme-light[data-v-*]` 作用域主题变量。
- `App.vue` 引入顺序：Wot theme → `./styles/nocturne.scss`；`App.ku.vue` 不再注入行内 `--wot-primary-*`，Wot 组件（如 datetime picker 的取消/完成）继承 Nocturne 墨色主操作。
- 字体：标题 `Noto Serif SC`（回退 `Songti SC` / `serif`），UI `PingFang SC`，数字与拉丁微标签 `Inter`，情绪水印 `Playfair Display Italic`；不内嵌字体文件，依赖系统字体栈，H5 可按需在 `index.html` 引入。
- H5 ≥ 540px：`uni-page-body` 限宽 430px 居中，保持移动端版心。
- 已移除所有 `#db2777`、蓝色 rgba 与旧 success/warning 表面色，状态色只走 Warn 与墨色。

### 2.2 表面与形状

- `.nc-card`：白底、1px `--nc-line`、r8、`0 8px 22px rgba(17,17,17,.10)`。普通信息卡统一使用它，禁止 24rpx。
- 媒体/主视觉：r24；每屏只允许一个 r30 Hero/AI 输入大圆角。
- 玻璃：仅顶部导航返回圆钮、Hero chips 与底部悬浮 Dock（`white 92% + blur`），普通卡片不透明。
- 阴影只使用墨色向下偏移；没有彩色阴影。

## 3. 公共层改造

| 文件 | 行为 |
|---|---|
| `src/components/NcHero.vue` | 深色摄影舞台：真实照片 + 暗 scrim + 暖橙/湖蓝柔光 + 细环 + Playfair 水印；`size: home | page | detail`；`back` 返回圆钮，`rightIcon` 右上操作；`brand` 显示 沅弈游（OrigoTravel） 标识；默认插槽承载标题之下的内容。 |
| `src/components/NcBrand.vue` | 沅弈游（OrigoTravel）. 字标 + 下弧笑线 + `The art of wandering` tagline；深场白字 / 白底墨字。 |
| `src/components/NcButton.vue` | 封装 `wd-button`，保留 Wot 的 loading/disabled/事件；`primary` 墨渐变胶囊、`secondary` 白底发丝线、`ghost` 深场玻璃、`text` 纯文字、`danger` 只用于破坏性确认。 |
| `src/components/NcSheet.vue` | 封装 `wd-popup` 底部面板：抓握条 + eyebrow + 衬线标题 + 说明 + 关闭圆钮；用于首页偏好、行程优化/导出。 |
| `src/components/NcEmpty.vue` | 空/错/未登录状态：衬线标题 + 说明 + 1 主 1 次动作；`dark` 变体用于深场空卡。 |
| `src/components/AppNavbar.vue` | 详情/排序/登录之外的内页浅色导航：状态栏补偿 + 48px 栏 + 返回圆钮 + Noto Serif 标题。 |
| `src/layouts/tabbar.vue` | 白玻璃悬浮 Dock：三 tab 规划 / 行程 / 我的，墨渐变 ActivePill 平移；保持 `router.pushTab` 与 z-index 9，底部留白 ≥ 90px。 |
| `src/utils/nocturne.ts` | 目的地 → 本地摄影图映射 `tripCover()`；日期区间格式 `tripDateRange()`。 |

素材：`src/static/nocturne/*.jpg` 取自 `demo-v3/img`（hill、cenang、street、beach、gurney、mangrove、airport、alor、batu；已压到 960px、JPEG 76–80 质量）。`petronas.jpg` 源文件损坏未拷贝，需要时补 CC 授权原图。

## 4. 页面与状态对照

| 页面 | 改造要点 | 保留的交互契约 |
|---|---|---|
| 首页 `pages/index/index.vue` | 休息日 Hero（beach）；白 AI Composer 与日期/人数 chip；Noto Serif textarea；日期使用原始 `wd-datetime-picker`；最近的旅行卡；灵感横向卡片；偏好 Sheet 改自绘 chips | 示例补齐、登录校验→登录页、目的地拉取一次、生成 loading + 跳详情、偏好默认值/确认。旅行列表读取失败容错。 |
| 行程列表 `pages/trips/index.vue` | 深色 Hero；未登录空态；空列表深场卡 + 三个快捷起点；有数据时首卡深色 featured，其余墨白行卡 | `onShow` 拉取、下拉刷新、触底分页、删除确认后移除、快捷起点写入 `tc:home-draft` 并跳首页、失败重试。 |
| 我的 `pages/mine/index.vue` | 深色摄影 Hero；个人卡（已登录头像/昵称/套餐/统计，未登录访客与登录 CTA）；当前行程深墨卡 + 彩色封面窗口 + 真实进行中进度；出行清单/旅行偏好（有真实行程才展示对应统计）；Guide 卡；设置分组（套餐/次数、语言） | `onShow` 刷新用户与最近行程、语言 action sheet 切换、退出确认。 |
| 行程详情 `subTrip/detail/index.vue` | 按 `trip.id` 映射封面 Hero；标题 + 状态/日期/人数；工具栏（优化/排序/导出/分享）；自定义横向 tabs（行程/签证/倒计时/行李/酒店/预算）；按 tab 渲染子面板；B 计划/仪式卡 | 加载/失败重试；优化 Sheet 调 `optimize(action)`；导出 Sheet：复制基础/完整、Markdown 下载、打印、视频提示；分享调 `copyText`；排序跳转。 |
| 行程排序 `subTrip/sort/index.vue` | 浅色导航 + 说明；深色/白卡分组行；拖动把手保留 | 触摸拖拽 + 固定行高 + 跨日移动，保存调用 `updateItinerary`，成功/失败状态。 |
| 登录/注册 `subUser/login/index.vue` | 深色摄影 Hero + 摄影底表单卡；登录/注册分段切换；保留邮箱/密码/昵称字段与校验 | 注册密码 ≥ 8、校验 toast、成功后 `setSession` 返回或回首页、请求错误由请求层统一提示。 |
| 详情子组件 | `TripSummary` 深场摘要卡；`TripTimeline` 白卡按天，时间列 Inter、时长为 pill、条目类型、转场行、待确认/核对/删除动作；`CountdownPanel` 倒计时进度 + 分组卡（超期只用 Warn）；`PackingPanel` 分组卡 + 计数 + warn 提示；`HotelPanel` 酒店候选卡（已选墨标、外链弱化）；`BudgetPanel` 汇总卡；`VisaPanel` 三卡；`RiskList` 只保留 Warn/墨色状态行 | 组件 props/emit 与原有后端数据结构保持一致，未新增假接口。 |

## 5. 后端能力边界（不伪造功能）

当前 `src/api/index.ts` 只有邮箱密码注册/登录、目的地列表、行程生成/列表/详情/删除/更新行程/酒店/清单/优化。因此：

- 视觉稿中手机号 OTP、微信登录、分享外链/PDF、预算编辑、添加地点、行程体检确认、语言独立页等 **没有对应接口**，本改造不实现假流程：登录页仍为邮箱密码；导出中的“分享”只复制文本/Markdown；优化仅保留现有三种动作；清单勾选走既有 `updateChecklist`。
- 首页快捷起点通过 `uni.setStorageSync('tc:home-draft', query)` → `switchTab` 后由首页 `onShow` 消费并移除（H5 与小程序端均可用）；不改变路由。
- 行程“进行中/待办/第几天”基于 `startDate`、`days` 与 `daysFromToday()` 本地计算，不依赖演示数据的固定日期。
- 未登录时“我的”与“行程”只展示引导态；最近行程接口失败按无数据处理。

## 6. 验证

- 静态检查：`pnpm type-check` 通过；`pnpm lint` 0 error（仅模板换行类 warning）；`pnpm lint:wot` / `wot doctor` 通过；`pnpm build:h5` 构建成功。
- 动态 key 扫描：所有 `i18nText()` 字面 key 在三份语言包中存在；中文、繁体、英文互切无 raw key。
- 浏览器走查（本地 mock 数据；Ego Chrome 最小视口 500×884，版心 390/430）：首页（Hero、AI Composer、日期选择、偏好 Sheet、继续规划、灵感）、行程未登录/空/列表/featured、我的未登录/已登录/设置与语言 Sheet、详情总览与 6 tabs、优化 Sheet、排序页、登录；核对卡片 r8、阴影、热区、底部 Dock 与底部工具栏不遮内容、无 console 报错。
- 回滚：仓库非 git，改造前旧页面内容可从会话记录/备份恢复；新文件集中在 `src/styles/nocturne.scss`、`src/static/nocturne/`、`src/components/Nc*.vue`、`src/utils/nocturne.ts`，可与旧文件分开取舍。

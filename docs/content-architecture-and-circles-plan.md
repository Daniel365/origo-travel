# 沅弈游 MetaTravel：内容架构、行程收口与圈子规划（v3）

> 覆盖需求 1–5 与后续两项补充要求（接口命名 skill、圈子底部导航全平台开放）。
> 日期：2026-12-31 · 适用四仓：`meta-travel-backend` / `meta-travel-app` / `meta-travel-console`（`meta-travel-agent` 无需改动）。
> v2 更新：按实际落地代码校准页面路径与执行状态；新增 §6 接口命名规范 Skill、§7 底部导航平台口径。

---

## 0. 现状诊断（基于代码取证）

| 问题 | 取证 | 结论 |
|---|---|---|
| 同一个行程四处重复 | `meta-travel-app/src/pages/index/index.vue:37,68-72,227-247`（首页「继续规划」）、`src/pages/trips/index.vue:24-32,181-205`（行程页「FEATURED JOURNEY」）、`src/pages/mine/index.vue:17-19,28-34,96-112,228-253`（我的页「旅行中」+ 档案副标题） | 三处都读 `tripApi.list` 的首条，口径还不一致（`mine` 优先「进行中」，其余纯 `list[0]`）；详情 `subTrip/detail/index.vue:65-72` 又重复状态/日期 |
| 内容库只有目的地一份 KB | 后端 `Destination` 的 jsonb（regionGroups/geoRule/tips/hotels/packing/countdown/visa/landing）+ `scripts/seed/malaysia.json`；无 route/prompt/attraction/country 实体 | 用户端「推荐路线/示例」是硬编码 `EXAMPLES` / `INSPIRATIONS` / `QUICK_STARTS`，后台改不了 |
| 提示词与景点不是内容资产 | `src/pages/index/index.vue:198-207` 仅自由文本 `query`；`ItemType='sight'` 只是行程项类型标签 | 没有可维护的「提示词模板」与「景点/体验」目录 |
| 跳转三套 API 混用 | `router.push/pushTab/back` + `uni.navigateTo/navigateBack` + `uni.switchTab`（`src/api/core/handlers.ts:30`、`subTrip/detail/index.vue:76-81`、`subUser/login/index.vue:56-61`、`membership/index.vue:167-174`） | 401 绕过路由守卫、登录不回跳来源页、返回兜底不统一 |
| 无社交能力 | 后端无 circle/post/comment/like/favorite 实体与接口；用户端「分享」只是行程导出（`subTrip/detail/index.vue:122-167`） | 需要从零建圈子 |

---

## 1. 内容主权模型：回答「路线 / 提示词 / 景点 / 国家，怎么维护」

**唯一内容根是「国家/目的地」（已有 `Destination` 表），其余内容全部挂在它下面；行程（`Trip`）只是用户实例，永远不是内容源。**

```
国家 / 目的地  Destination.code（如 malaysia）  ← 后台「目的地知识库」维护（已有）
├── 推荐路线  RecommendedRoute（绑定 destinationCode，含天数/主题/覆盖城市/亮点）
│     └── 提示词模板  PromptTemplate（可绑定 destinationCode + routeCode，也可通用）
└── 景点 / 体验  Attraction（绑定 destinationCode + regionCode，可被路线引用）
                                       │
                                       ▼
                     用户一键选模板 → 填入/生成 → Trip（用户实例）
```

### 1.1 五类内容的职责与维护位置

| 内容 | 后端实体 | 后台维护页 | 用户端消费点 | 是否可生成行程 |
|---|---|---|---|---|
| 国家 / 目的地 | `destination`（已有，jsonb 知识库） | `/destinations`（已有） | 首页「目的地」卡片、行程封面 | 间接（提供 KB 约束） |
| 推荐路线 | `recommended_route`（新增） | `/routes`（新增） | 首页「精选路线」→ 路线详情 → 一键生成 | 是（带出默认提示词） |
| 提示词模板 | `prompt_template`（新增） | `/prompts`（新增） | 首页「灵感提示词」→ 填入输入框 / 直接生成 | 是 |
| 景点 / 体验 | `attraction`（新增） | `/attractions`（新增） | 首页「目的地亮点」、路线详情「途经景点」 | 作为提示词片段拼入 |
| 行程 | `trip`（已有，用户实例） | `/trips`（只读） | 行程 tab（唯一主场）→ 详情 → 排序/导出/分享到圈子 | — |

**治理铁律**
1. 后台是唯一内容写入口，用户端只读消费；示例文案不再硬编码在 vue 里。
2. 所有内容表带 `enabled` + `sortOrder`：停用即从用户端消失，不改代码。
3. 一条推荐路线可关联一个默认提示词模板（`promptCode`），景点通过 `regionCode` 与 `Destination.regionGroups` 对齐（不同区域组不可混排，沿用 `geoRule` 约束）。
4. 种子数据：已为 `malaysia` 补 2 条路线、4 条提示词、6 个景点，让首页与内容页「有东西可看」，之后全在后台维护。

### 1.2 数据契约（后端新增实体）

- `RecommendedRoute` / `recommended_route`：`code`(unique)、`destinationCode`、`title`、`subtitle`、`days`、`theme`、`cities`(jsonb string[])、`highlights`(jsonb string[])、`promptCode`(nullable)、`coverUrl`、`enabled`、`sortOrder` + BaseEntity。
- `PromptTemplate` / `prompt_template`：`code`(unique)、`title`、`content`、`destinationCode`(nullable=通用)、`routeCode`(nullable)、`tag`、`enabled`、`sortOrder` + BaseEntity。
- `Attraction` / `attraction`：`code`(unique)、`destinationCode`、`regionCode`、`name`、`category`、`summary`、`recommendedMin`、`tags`(jsonb string[])、`enabled`、`sortOrder` + BaseEntity。

后端 app 端新增只读公共接口（与 `destinations` 一致，无需登录）：
`GET /content/routes`、`GET /content/prompts`（可按 destinationCode/routeCode 过滤）、`GET /content/attractions`（可按 destinationCode/regionCode 过滤）；并扩展 `GET /destinations` 返回 `countryName`/`regionGroups` 等已有字段。

---

## 2. 行程去重：单一入口原则

**规则：行程只有一个主场（行程 tab），其余页面只允许「快捷入口」，不允许再渲染行程大卡。**

| 位置 | 现在 | 改后 |
|---|---|---|
| 首页 `src/pages/index/index.vue` | 「继续规划」大卡（最近行程） | 保留一个**轻量文字入口**「最近行程 · {title} →」（一行，不渲染封面/预算/状态），点击直达行程详情；首页主体让位给「目的地 / 推荐路线 / 提示词 / 景点」 |
| 行程 tab `src/pages/trips/index.vue` | FEATURED 大卡 + 列表 | **唯一行程主场**：FEATURED 大卡（进行中优先，否则最近更新）+ 全量列表 + 删除 / 快捷示例 |
| 我的 `src/pages/mine/index.vue` | 「旅行中」大卡 + 档案副标题塞行程标题 | 移除「旅行中」大卡；档案副标题改为身份信息（偏好/会员）；保留「我的行程 N 条 →」统计入口跳行程 tab |
| 行程详情 `src/subTrip/detail/index.vue` | 与列表重复显示状态/日期 | 详情只保留时间线与摘要，不重复三项状态胶囊 |

**落地口径**：行程 tab 的 featured 按「进行中优先、否则最近更新」取一次；首页与我的页不再自行从 `list[0]` 推导「当前行程」，避免三处口径分叉。`src/utils/tripStatus.ts` 是后续可选的进一步抽象，当前以行程 tab 单点计算为准。

---

## 3. 模块内容与跳转章则（回答「内容少、跳转乱、没有章则」）

### 3.1 四层内容架构

| 层 | Tab | 职责（这一层解决什么问题） | 允许的去向 |
|---|---|---|---|
| **发现层** | `首页` | 选国家/目的地 → 看推荐路线/景点 → 挑提示词 → 生成行程 | 目的地/路线/景点只读详情 + 生成后跳行程 tab |
| **行程层** | `行程` | 我的全部行程（唯一主场）、进行中置顶、删除、示例 | 行程详情 → 排序 / 导出 / 分享到圈子 |
| **社交层** | `圈子`（新增） | 第二朋友圈：分享旅游计划与照片，评论/点赞/收藏 | 动态详情、关联行程详情、发布页 |
| **身份层** | `我的` | 资料、会员、偏好、语言、登录/退出 | profile / membership / login，不再展示行程卡 |

TabBar 从 3 项扩展为 4 项：`首页 / 行程 / 圈子 / 我的`（`src/pages.config.ts`、`src/layouts/tabbar.vue`、`src/composables/useTabbar.ts` 同步，详见 §7）。

### 3.2 五条跳转铁律

1. **单一归属**：每类内容只有一个 tab 主场；行程只在「行程」tab 成列，圈子只在「圈子」tab 成流，内容目录只在「首页」成列。
2. **上行收敛**：子页返回只回所属主场或上一级（detail→trips，profile/membership→mine，route/attraction 详情→home）；禁止跨层横跳。
3. **统一路由出口**：所有跳转走 `@wot-ui/router` 命名路由；页面内禁止散落 `uni.navigateTo/uni.switchTab` 硬编码路径。后续可抽 `src/router/navigation.ts` 集中封装（本轮未做，避免无关重构）。
4. **登录回流**：受保护页与 401 拦截器统一带 `redirect` 到 login；登录成功后回跳 `redirect`，无则回当前 tab。
5. **主场必有内容**：每个 tab 首屏必须有「可浏览列表 + 一个明确动作」；禁止空跳转和只放按钮的壳页。

### 3.3 已落地收敛点

- `src/composables/useTabbar.ts`：四项 tab 与 `switchTab` 口径统一。
- `src/api/core/handlers.ts:30`：401 走统一登录回流，不再各处硬编码 `uni.navigateTo`。
- `src/pages/index/index.vue` 与 `src/pages/trips/index.vue`：示例来源统一到后端 `PromptTemplate`，去掉 `tc:home-draft` 双轨；首页新增 `subTrip/destination/index.vue` 目的地详情。

---

## 4. 圈子（第二个朋友圈）

### 4.1 能力范围

- **两类动态**：`plan`（分享旅游计划，可关联已有 `Trip`，展示计划标题/目的地/天数/日期；也可自由写下计划）、`photo`（分享旅游拍照，最多 9 张图 + 文案 + 目的地标签）。
- **互动**：评论、点赞、收藏；本人可删自己的动态与评论；收藏列表在圈子 tab 的「收藏」筛选内查看；后台可隐藏/恢复/删除违规动态与评论。
- **可见性**：默认公开，登录用户可发布与互动；未登录可浏览动态流，互动时走统一登录回流。

### 4.2 后端数据契约

| 实体 / 表 | 关键字段 |
|---|---|
| `CirclePost` / `circle_post` | `userId`、`type`(`plan`\|`photo`)、`title`、`content`、`tripId`(nullable)、`destinationCode`(nullable)、`planSnapshot`(jsonb nullable：`{title,destinationCode,days,startDate,totalCny}`)、`images`(jsonb string[])、`tags`(jsonb string[])、`status`(`active`\|`hidden`)、`likeCount`、`commentCount`、`favoriteCount` + BaseEntity |
| `CircleComment` / `circle_comment` | `postId`、`userId`、`content`、`status` + BaseEntity |
| `CircleLike` / `circle_like` | `postId`、`userId`、`@Unique(['postId','userId'])` + BaseEntity |
| `CircleFavorite` / `circle_favorite` | `postId`、`userId`、`@Unique(['postId','userId'])` + BaseEntity |

### 4.3 后端接口（`/api/v1`）

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/circle/posts?page&pageSize&type&destinationCode&keyword` | 动态流（公开，带 `liked`/`favorited`、作者昵称、评论数） |
| GET | `/circle/posts/:id` | 动态详情 + 评论列表 |
| POST | `/circle/posts` | 发布（登录；`type=plan` 传 `tripId` 时自动生成 `planSnapshot`） |
| DELETE | `/circle/posts/:id` | 删除本人动态（级联清理点赞/收藏/评论） |
| POST / DELETE | `/circle/posts/:id/like` | 点赞 / 取消（幂等，维护 `likeCount`） |
| POST / DELETE | `/circle/posts/:id/favorite` | 收藏 / 取消（幂等，维护 `favoriteCount`） |
| GET | `/circle/favorites` | 我的收藏 |
| POST | `/circle/posts/:id/comments` | 评论（维护 `commentCount`） |
| DELETE | `/circle/comments/:id` | 删除本人评论 |
| POST | `/circle/uploads` | 图片上传（JSON `{dataUrl}`，校验 MIME/≤3MB，落盘 `uploads/circle`，返回 `{url}`） |
| GET | `/uploads/circle/:name` | 公开读取上传图片 |

管理端接口（`/api/v1`，`ActiveAdminGuard`）：`GET /circle/admin/posts`、`PATCH /circle/admin/posts/:id/status`、`DELETE /circle/admin/posts/:id`、`DELETE /circle/admin/comments/:id`。

### 4.4 用户端页面

- `src/pages/circles/index.vue`（tab 主页）：「全部 / 计划 / 照片 / 收藏」筛选 + 动态流（卡片含作者、时间、目的地、图片九宫格、计划快照、评论/点赞/收藏数）+ 右下角发布按钮。
- `src/components/CirclePostCard.vue`：动态卡片与互动复用组件。
- `src/subCircle/publish/index.vue`：选择类型（旅游计划 / 旅游拍照）→ 选关联行程或自由填写 → 选择图片上传 → 填文案/目的地/标签 → 发布。
- `src/subCircle/detail/index.vue`：动态详情 + 评论列表 + 评论输入 + 点赞/收藏/删除。
- 收藏入口在 `pages/circles/index.vue` 的「收藏」tab 内，不另开分包页。
- API 与类型：`src/api/index.ts` 的 `circleApi` + `src/api/types.ts` 增补；文案写入 `src/locales/{zh-Hans,zh-Hant,en}.json` 三语同步，走 `i18nText()`。
- 页面注册：`src/pages.config.ts` 增 `pages/circles/index`、`subCircle` 分包；`src/pages.json` 由 `UniHelperPages` 生成，平台口径见 §7。

### 4.5 管理端页面

- `/circles`：动态审核列表（用户名/类型/目的地/状态/时间）、隐藏/恢复、删除，评论查看与删除。
- `/routes`、`/prompts`、`/attractions`：内容 CRUD，沿用 `DataTable + Dialog + OptionSelect` 现有模式。
- 左侧菜单归入「内容与供给」组（`/destinations`、`/routes`、`/prompts`、`/attractions`、`/circles`），与元弈的「用户资产审核」同逻辑；`/system-users` 归入「系统与权限」组。

---

## 5. 执行顺序与验收

| 阶段 | 内容 | 验收 |
|---|---|---|
| P0（已完成） | 需求 1 系统用户管理 + 需求 2 菜单分组 | 后端 `pnpm build`、前端 `tsc --noEmit && pnpm lint` |
| P1（已完成） | 后端：内容三表 + 只读接口 + 圈子四表 + CRUD/互动/上传接口 + 管理端审核接口 | `pnpm build` 通过；接口清单可用 |
| P2（已完成） | 管理端：`/routes`、`/prompts`、`/attractions`、`/circles` + 菜单补齐 | `tsc --noEmit && pnpm lint && pnpm build` |
| P3（已完成） | 用户端：内容消费首页、行程去重、圈子 tab 与分包页、三语文案 | `pnpm type-check && pnpm lint && pnpm build:h5 && pnpm build:mp-weixin` |
| P4（已完成） | 种子数据 + 端到端功能验收 | `pnpm db:init` seed 成功；后台改内容 → 用户端可见；发布/评论/点赞/收藏闭环；API 冒烟与页面 HTTP 200 |

**风险与边界**：图片上传当前落本地 `uploads/circle`（开发/单机部署），生产可替换为对象存储，接口契约不变；所有 >= 24 小时前的演示内容走后台 seed，不硬编码在前端。

---

## 6. 接口命名规范 Skill（对齐 shen-quan）

**技能位置**：`.agents/skills/meta-travel-api-naming/SKILL.md`（会话技能目录自动加载），配套对照表 `.agents/skills/meta-travel-api-naming/references/route-mapping.md`。
**取证来源**：`/Applications/MyWork/shen-quan/.agents/skills/shenquan-pro-orchestrator/references/backend.md` §4–5 与 `shen-quan-pro-backend/apps` 路由统计（`list` 133 / `details` 89 / `delete` 60 / `create` 51 / `update` 51）。

### 6.1 强制基本原则（MUST，不因项目习惯妥协）

新增业务接口，动作后缀必须从下面五个里选，语义一一对应：

| 动作 | 后缀 | HTTP | 返回 |
|---|---|---|---|
| 列表 | `/list` | `GET`（推荐）或 `POST`（shen-quan 查询体） | 分页对象 `{ items, total, page, pageSize }` |
| 详情 | `/details` | `GET` | 单对象；不存在返回明确错误码 |
| 新建 | `/create` | `POST` | 新对象或 `{ id }` |
| 更新 | `/update` | `PUT` / `PATCH` | 更新后对象 |
| 删除 | `/delete` | `DELETE` | `{ id }` 或空（优先软删） |

配套硬规则：
1. 后缀即动作：路径用 kebab-case 资源名 + 动作后缀，动词不进 controller 前缀。
2. 语义唯一：五个动作已覆盖时，禁止再造 `get` / `info` / `fetch` / `remove` / `add` / `save` 同义后缀。
3. 跨端同词：`apps/app` 与 `apps/console` 同资源共用同一动作后缀；差异只在鉴权与字段可见性。
4. 前端对齐：两端 API namespace 方法名与后端后缀一一对应（`list/details/create/update/delete`）。
5. 领域动作（点赞、收藏、审核、上传等）另起清晰动宾后缀，不套五动作名。

### 6.2 建议层（SHOULD，不强制）

- Controller 在 `apps/`、service/entity 在 `libs/middleground`，双应用共用 service；本仓拆 `create`/`update` 两个 service 方法也可。
- shen-quan 的 `onSave`（有 `uuid` 即更新，否则创建）+ `getList`/`getDetails`/`onDelete` 四件套、`POST /list` 查询体、`ResponseBuilder` 包装等，只作参考，不要求本仓改造存量。
- 免登录接口显式 `@Public()`；批量用 `batch-update`/`batch-delete`，状态流转用 `update-status`。

### 6.3 兼容与迁移

- **存量不强改**：现有 `/trips`、`/auth/me`、`/circle/posts`、`/destinations` 等 RESTful 路由保持可用。
- **新增即合规**：新模块、新资源、新 controller 一律按 §6.1 落地。
- **渐进收敛**：需要统一的存量资源先加规范后缀别名，前端切完再下线旧路由；具体对照见 skill 的 `references/route-mapping.md`。

---

## 7. 底部导航与平台开放口径

### 7.1 四项 tab 与全平台开放

底部导航固定四项：`首页 / 行程 / 圈子 / 我的`，对应 `src/pages.config.ts` 的 `tabBar.list`、`src/composables/useTabbar.ts` 的 `tabbarList`、`src/layouts/tabbar.vue` 的 4 格 dock（`pillStyle` 按 `activeIndex * 100%` 平移）。

**圈子不是 H5 独占**：`pages/circles/index`、`subTrip/destination/index`、`subCircle` 分包与 tabBar 的 circles 项，在 `src/pages.json` 中统一注册为 `H5 || MP-WEIXIN`（App 端同样可见）。发布页的图片读取已按平台分支处理：H5 用 `FileReader + fetch`，非 H5 用 `uni.getFileSystemManager().readFile` 的 base64 输出。

### 7.2 `pages.json` 平台守卫的成因与处理

`src/pages.json` 是 `@uni-helper/vite-plugin-uni-pages` 生成文件，但会**继承旧文件中的平台注释**。先只跑 H5 构建时，新增页面会被标成 `// #ifdef H5`，导致小程序端少了圈子 tab 与分包。

处理方式（已完成）：
1. 清除 `src/pages.json` 中圈子和目的地相关条目的 `// #ifdef H5` / `// #endif` 守卫，并把 `subCircle` 的 `PLATFORM: H5` 改为 `H5 || MP-WEIXIN`。
2. 分别执行 `pnpm build:mp-weixin` 与 `pnpm build:h5`，让插件合并两份平台结果。
3. 最终 `src/pages.json` 中 `pages/circles/index`、`subTrip/destination/index`、`subCircle` 与 tabBar circles 项均为 `H5 || MP-WEIXIN`，两端构建全绿。

**后续规则**：新增页面后，至少跑一次 H5 与微信小程序双端构建，确认 `pages.json` 没有残留单平台 `// #ifdef H5` 守卫；`pages.json` 不手工维护页面内容，只允许按上述方式消除平台注释后由生成器重建。

---

## 8. 第二轮实景复核与收口（2026-12-31）

### 8.1 登录 500

**根因不是业务代码**：Docker Desktop daemon 未运行，`tc-postgres`(54320) / `tc-redis`(63790) 容器停着，`AuthService` 查询用户或 `QuotaService`/`AttemptLimiter` 访问 Redis 时抛未捕获异常，被全局异常过滤器包装成 `COMMON_INTERNAL_ERROR`。

**处置**：启动 Docker Desktop → `docker compose -f meta-travel-backend/docker-compose.local.yml up -d`。复测：错误密码返回 401 `AUTH_INVALID_CREDENTIALS`，注册+登录返回 200。**不做假修复**（不加吞异常兜底把 500 变 401）。

**顺带修复的真 bug**：`CirclePageQueryDto.page` / `pageSize` 缺 `@Type(() => Number)`，query string 到 class-validator 仍是字符串，`@IsInt()` 拒掉 `page=1`，导致圈子页一直显示「内容暂时没加载出来」。补 `@Type(() => Number)` 后 `GET /api/v1/circle/posts?page=1&pageSize=12` 正常。

### 8.2 Wot UI 与自研组件的边界（不强迁、分层收口）

用户端是 Nocturne 24 屏定制视觉，不是 Wot 默认皮肤。全量替换会大面积破坏样式，因此按职责分三类而非一刀切：

| 分类 | 组件 | 策略 |
|---|---|---|
| **A. 功能原语（用 Wot + 变量覆写）** | `wd-button`（已由 `NcButton` 包）、`wd-popup`（`NcSheet`）、`wd-dialog`、`wd-toast`、`wd-loading`、`wd-input`、`wd-datetime-picker`、`wd-search` | 统一走 Wot，交互/a11y/平台行为交给组件库；在 `src/styles/nocturne.scss` 与页面 scoped 变量里覆写圆角/背景/字号，不改视觉 |
| **B. 视觉骨架（保留自研）** | `NcHero`、`NcBrand`、`NcEmpty`、`AppNavbar`、`CirclePostCard`、胶囊/卡片/图片流 | 这些是 Nocturne 的设计语言本体（夜色 hero、衬线标题、卡片阴影），Wot 无等价组件，保留自研 |
| **C. 本轮新增落地** | 圈子页搜索框 `input` → `wd-search`（`variant="filled"` + `--wot-search-*` 覆写） | 已落地并截图验证，外观与原 Nocturne 搜索框一致；替换前 `wot info wd-search` 查 API，替换后 `pnpm lint:wot` + 双端构建验证 |

**规则**：新增功能型控件优先选 Wot 并用 CSS 变量适配 Nocturne；新增视觉装饰/品牌表达保留自研；禁止为了「全 Wot」批量改写既有页面。存量原生控件按页面迭代顺手收口，不做全量迁移。

### 8.3 图 1「继续规划」样式问题

现象：空态把 `还没有正在规划的行程` 塞进黑色胶囊，与右侧提示、箭头互相挤压。

原因：`.home__recent-link-title` 只有 `flex:1` 没有 `min-width:0`，flex item 默认 `min-width:auto` 导致长文本不省略撑破一行；空态误复用了有行程时的黑 pill 样式。

修复：空态改 `.home__recent-link--empty`（透明底、弱化文案「还没有正在规划的行程 · 把脑海里的那个地方，先写下来。」+ 箭头），标题补 `min-width:0`；有行程时保留黑 pill `继续规划` + 单行省略标题。

### 8.4 图 2「灵感目的地」重复与内容主权收口

现象：首页同时出现「推荐路线」胶囊、「灵感目的地」胶囊、「灵感目的地」图片卡三处，且后两处是硬编码 `EXAMPLES` / `INSPIRATIONS`，与后台维护的 `recommended_route` 语义重叠；「换一个灵感」实际只是填第一条示例。

**规划口径**：首页只保留**一个推荐入口**，数据主权归后台内容库（`Destination` → `RecommendedRoute` / `PromptTemplate` / `Attraction`）：

| 区块 | 唯一数据源 | 呈现 | 点击行为 |
|---|---|---|---|
| 推荐路线 | `contentApi.routes()` | 横向图片卡（`coverUrl` + 天数徽章 + 标题 + 副标题） | 命中关联 `promptCode` 时填 `prompt.content`，否则填 `${days}${cities}` |
| 灵感提示词 | `contentApi.prompts()` | 横向标签胶囊（优先 `tag`） | 填 `prompt.content` 到输入框 |
| 景点清单 | `contentApi.attractions()` | 首页不放入口，只在目的地内容页「景点清单」tab 展开 | 单一出口 `goDestination()` |

已删除首页硬编码 `EXAMPLES` / `INSPIRATIONS`、`tc:home-draft` 双轨草稿与 11 个废弃文案键（三语同步）；hero 记忆卡点击改走首条后台推荐路线。

**验收**：`pnpm type-check` / `pnpm lint` / `pnpm build:h5` / `pnpm build:mp-weixin` 全绿；ego-browser H5 实景截图确认首页空态、推荐路线图片卡、圈子 `wd-search` 均正常，圈子列表加载恢复。

## 9. 第四轮：站点配置 COS 化与未支持目的地兜底（2026-12-31）

### 9.1 页面背景封面：STS 临时密钥 + 前端直传 COS

对齐 `shen-quan` 的 `tencent-cos.provider.ts` / `cosUtils.ts` 方案，避免后端引入 multipart 与长期密钥：

- 后端 `apps/console/src/upload/cosUpload.service.ts` + `cosUpload.controller.ts`：用 `qcloud-cos-sts` 按单文件 policy（`name/cos:PutObject`）下发临时密钥；所需 env：`COS_SECRET_ID` / `COS_SECRET_KEY` / `COS_BUCKET` / `COS_REGION` / `COS_APP_ID`（已写入 `.env.example`）。
- 控制台 `src/lib/cosUpload.ts`：用 `cos-js-sdk-v5` 上传后把返回的 HTTPS 地址写入 `site_config.extra.covers`。
- 封面位 6 个：`homeHero` / `homeGuide` / `tripsHero` / `destinationHero` / `circlesHero` / `mineHero`；未配置时客户端用 `public/covers/` 对应的本地兜底图。
- 用户端 `src/config/siteCovers.ts` + `src/store/siteConfigStore.ts` 的 `cover(key)` getter 统一读取，首页/行程/圈子/我的/目的地页全部替换硬编码静态图。

### 9.2 出行兴趣可配置

- `site_config.extra.preferenceOptions`：`{ code, label: { 'zh-Hans', 'zh-Hant', en }, enabled, sortOrder }[]`，默认 `beach / nightMarket / temple / foodStreet`。
- 管理端「站点配置」新增兴趣选项编辑器（编码、三语、启停、增删）；用户端首页偏好抽屉只渲染 `enabled` 项，选择结果存 `app_user.pref_interests`（jsonb）并贯通 `Prefs.interests` → Agent prompt。
- 顺带修复 `SiteConfigService.save` 缓存失效口径：`get()` 按 `${CACHE_KEY}:${platform || 'all'}` 缓存，保存后逐键删除 `:all/:app/:console`，避免后台保存后 300s 读到旧值。

### 9.3 未支持目的地不再生成失败

- 后端 `TripsService.matchDestination` 未命中时不再抛 `TRIP_DESTINATION_UNSUPPORTED`，改合成 `ai-generic` Destination（空城市/预算，`inferDestinationName` 提取查询里的地名）。
- Agent `query_parser.pick_group` 对空 `region_groups` 返回 `RegionGroup(code="all", cities=[])`；`plan_validator.filter_region` 放行；`mock_provider` 非 Malaysia 走 `_generic_draft` 按天数/兴趣生成 7 天骨架；`openai_provider` 条件化 `city_rule` 并注入 interests。
- 验收：Agent 62 个 unittest 全绿；ego-browser 实测「7天冰岛自驾」生成 `AI-GENERIC · 冰岛自驾 7 天` 完整行程，封面 override 与兴趣禁用即时生效；`npm run check` / `npm run build` 全绿。

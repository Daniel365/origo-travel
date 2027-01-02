# 访客逻辑、C 端用户角色维护与数据库表命名规范方案（需求 1、2）

> 状态：方案定稿，随本文档执行落地（先写文档，再执行）。
> 参考基准：`/Applications/MyWork/shen-quan`（`shen-quan-pro-backend` + `shen-quan-pro-app` + `shen-quan-pro-console`）。
> 落地主体：`origo-travel-backend`（NestJS + TypeORM 双应用）、`origo-travel-console`（Next.js 16）、`origo-travel-app`（uni-app + Vue 3）。
> 用户授权口径：**「随便改，不用兼容」**——本次直接重命名存量表、切换新路由，不做旧表名兼容视图与旧路由双写。

---

## 1. shen-quan 机制提炼与取舍

### 1.1 shen-quan 做对了什么（照搬）

1. **访客独立成表 `app_guest`，绝不在 `app_user` 建伪账号**：不存密码/手机号/角色数组，避免污染账号体系；访客与正式用户是两类 Principal（`principal_type = 'account' | 'guest'`）。
2. **固定内置访客角色 `GUEST`**：`app_role` 中 `code = 'GUEST'`、`type = 4` 的系统角色；不可删除、不可改编码/类型、不可分配给正式 `app_user`。
3. **JWT 显式区分访客身份 + 守卫白名单**：访客 token 走统一 JWT 验签，非 `@Public()` 路由必须显式声明 `@AllowGuest()` 才放行，否则直接拒绝（shen-quan 返回 401 `auth.guestNotAllowed`）。
4. **设备哈希复用 + 服务端活跃/过期时间**：请求头 `X-Device-Id` 只落 `sha256` 哈希（不落明文设备 ID）；同设备未过期访客直接复用，不重复建行。
5. **身份双轨与表前缀严格分离**：C 端用户域一律 `app_` 前缀（`app_user`、`app_guest`、`app_role`、`app_user_<子域>`），后台管理域一律 `console_` 前缀（`console_user`、`console_role`）；业务域用领域一级前缀；跨域基础设施用 `common_`。
6. **表名集中枚举 `DbNameEnum`**：所有 `@Entity` 引用集中常量，不写裸字符串表名。

### 1.2 shen-quan 的坑（本次主动修正，不照抄）

| shen-quan 现状/瑕疵 | origo-travel 本次对策 |
|---|---|
| 访客登录成功后**不迁移任何数据**，`bound_user_uuid` 字段只有读取从未写入 | 正式注册/登录携带 `guestToken`（或 `x-guest-token` 头）时，在事务里把访客行程迁移到 `app_user` 名下，并写入 `app_guest.bound_user_id / bound_at`、状态改为 `converted`、旧访客 token 即刻失效 |
| 设备复用访客时**不刷新 `expires_timestamp`**，活跃用户也会中途过期 | 复用时同时顺延 `expiresAt` 与签发新 JWT |
| `AppRoleController` **漏加权限注解**，任意已登录后台账号都能增删改 C 端角色 | 读接口 `admin + operator`，角色写接口与用户分配角色接口强制 `@Roles(ConsoleRole.admin)` |
| 只有 `common_request_log` 原始入参，查「谁给谁加了/撤了角色」困难 | 新增结构化审计表 `app_user_role_log`（`user_id`、`old_role_ids`、`new_role_ids`、`operator_id`、`created_at`） |
| 只有 `@AllowGuest` 白名单，**没有访客业务试用配额**，且访客 JWT 里 `role` 硬编码 `'admin'` 易误导 | 新增 `app_guest.trial_used_count`（终身试用生成额度）+ IP 维度兜底限流；guest token 不设 `role` 字段，`principalType = 'guest'` |
| 主键列叫 `uuid`、时间戳同时存 `varchar created_at` 与 `bigint created_timestamp` 四列 | 沿用 origo 自身更规范的 `BaseEntity`（`id` uuid PK + `timestamptz created_at/updated_at`），TS 属性 camelCase + `@Column({ name: 'snake_case' })` |
| C 端正式用户 JWT `role` 硬编码 `'admin'` | 不写入误导性 `role`，用 `principalType` 判别 |

### 1.3 与 origo-travel 现有架构的适配点

- origo 目前是**单 JWT 模型**（用户 token 默认 `7d`，无 refresh token 接口，靠 `tokenVersion` 撤销）；因此访客 token 同样采用**单 JWT**，默认有效期 `JWT_GUEST_EXPIRES_IN=7d`，不额外造一套 5m access + 1d session refresh 体系。
- origo 的 `plan`（`free` / `member`）是**会员套餐档位**，不是权限角色。本次**保留 `plan` 表达会员档位**，另建 `app_role` + `app_user.role_ids` 表达 C 端业务角色（如领队/创作者/体验官等），两者解耦互不混用。

---

## 2. 数据库表命名规范与全量改名方案（需求 2）

### 2.1 前缀分类法（全库强制）

| 一级前缀 | 职责边界 | 规则 |
|---|---|---|
| `console_` | 后台管理系统专用账号/权限/日志 | 绝不用 `user_` 裸前缀，与 C 端严格分开 |
| `app_` | C 端身份、访客、角色、用户个人资产子表 | 用户扩展子表统一用 `app_user_<子域>` 二级前缀 |
| `trip_` | 行程主表与行程子表（`trip_day` 等未来扩展） | 不再使用裸单词 `trip` |
| `circle_` | 圈子社区（帖子、评论、点赞、收藏） | 现有前缀已规范，保留 |
| `destination_` | 目的地知识库、景点 POI、推荐路线等目的地主数据 | 收敛裸单词 `destination`、`attraction` 与无域前缀 `recommended_route` |
| `membership_` | 会员套餐与权益配置模板 | 用户持有记录归 `app_user_`，不混放 |
| `ai_` | AI 提示词模板、生成日志等 AI 引擎域 | 收敛裸 `prompt_template` |
| `notification_` | 站内信消息、模板、偏好、外发队列 | 收敛裸 `message_template` 与裸 `notification` |
| `common_` | 跨域公共配置、站点文案、验证码等基础设施 | 直接对齐 shen-quan `common_` 命名（`common_system_config` 等） |

统一后缀约定：`_translation`（多语言）、`_log`（日志流水）、`_record`（业务不可变流水）、`_outbox`（外发队列表）、`_preference`（偏好设置）。

**常量与列约定**：
- 新建 `DbNameEnum`（`libs/middleground/src/entities/dbName.ts`）作为全部表名的**唯一事实源**，所有 `@Entity(DbNameEnum.XXX)` 引用它，禁止裸字符串。
- 数据库列名一律 `snake_case`；主键统一 `id`（uuid）；外键列统一 `<实体>_id`（如 `user_id`、`role_id`、`guest_id`），多值外键数组用 `<实体>_ids`（`role_ids` jsonb）。
- 时间列一律 `timestamptz`（禁止学 shen-quan 把 `created_at` 声明成 `varchar`）。

### 2.2 全量表名映射（原 23 张 + 新 3 张 = 26 张）

| 现表名 | 新表名 | 变化原因 |
|---|---|---|
| `console_user` | `console_user` | 保留（`console_` 前缀规范） |
| `app_user` | `app_user` | 保留（`app_` 前缀规范），新增 `role_ids` 列 |
| `user_benefit_selection` | **`app_user_benefit_selection`** | 用户直接点名的 `user_xxx`：归 C 端用户子表二级前缀 `app_user_` |
| `trip` | **`trip_itinerary`** | 裸单词表名 → `trip_` 域 + 实体名；新增可空 `guest_id` 列、`user_id` 改为可空 |
| `circle_post` / `circle_comment` / `circle_like` / `circle_favorite` | 不变 | 已有 `circle_` 域前缀 |
| `destination` | **`destination_country`** | 裸单词 → `destination_` 域（国家级目的地知识主档） |
| `attraction` | **`destination_attraction`** | 裸单词 → `destination_` 域，与目的地知识库同域（景点 POI） |
| `recommended_route` | **`destination_route`** | 无明确域前缀 → `destination_` 域推荐路线 |
| `membership_plan` / `membership_benefit` | 不变 | 已有 `membership_` 域前缀 |
| `prompt_template` | **`ai_prompt_template`** | 提示词模板归 `ai_` 域，与 `ai_generation_log` 同域 |
| `ai_generation_log` | `ai_generation_log` | 保留 |
| `notification` | **`notification_message`** | 裸 `notification` → `notification_` 域 + 实体名 |
| `message_template` | **`notification_template`** | 裸 `message_` → 归入 `notification_` 消息域 |
| `notification_preference` / `notification_outbox` | 不变 | 已合规 |
| `system_config` | **`common_system_config`** | 归 `common_` 公共基础设施域，与 shen-quan 同名 |
| `site_config` | **`common_site_config`** | 同上 |
| `site_config_translation` | **`common_site_config_translation`** | 同上 |
| `email_captcha` | **`common_email_captcha`** | 同上，与 shen-quan `common_email_captcha` 同名 |
| —（新增） | **`app_guest`** | 临时访客表 |
| —（新增） | **`app_role`** | C 端角色表（含内置 `GUEST`） |
| —（新增） | **`app_user_role_log`** | C 端用户角色变更审计表 |

改名的 12 张表全部使用 `ALTER TABLE old_name RENAME TO new_name;` 原地改名：**PostgreSQL 会自动保留全部行数据、主键约束、外键关联与表上索引，零数据丢失**。历史约束/索引名不影响功能，不要求改。

---

## 3. 访客逻辑详细设计（需求 1 · 上半部分）

### 3.1 `app_guest` 表结构

继承 `BaseEntity`（`id` uuid 主键、`created_at`、`updated_at`）：

| 列名 | TS 属性 | 类型 | 说明 |
|---|---|---|---|
| `nickname` | `nickname` | varchar(64) | 默认 `访客${id.slice(0, 4)}` |
| `status` | `status` | varchar(16) | `AppGuestStatus`：`active` / `disabled` / `converted`（已转化正式账号） |
| `role_id` | `roleId` | uuid | 指向 `app_role` 内置 `GUEST` 行的 `id` |
| `role_code` | `roleCode` | varchar(64) | 角色编码快照，固定 `'GUEST'` |
| `device_id_hash` | `deviceIdHash` | varchar(64) index | `sha256(X-Device-Id)`，只存哈希不存明文 |
| `language` | `language` | varchar(16) nullable | 语言偏好（`zh-Hans` / `zh-Hant` / `en`） |
| `source` | `source` | varchar(64) nullable | 入口来源标识 |
| `first_ip` / `last_ip` | `firstIp` / `lastIp` | varchar(64) nullable | 首次/最近访问 IP |
| `user_agent` | `userAgent` | varchar(512) nullable | 最近 UA |
| `last_active_at` | `lastActiveAt` | timestamptz | 最近活跃时间 |
| `expires_at` | `expiresAt` | timestamptz index | 过期时间（复用时顺延） |
| `trial_used_count` | `trialUsedCount` | int default 0 | 已消耗的 AI 生成试用次数（终身计数） |
| `bound_user_id` | `boundUserId` | uuid nullable | 转化绑定的正式 `app_user.id` |
| `bound_at` | `boundAt` | timestamptz nullable | 转化绑定时间 |

### 3.2 JWT 载荷与守卫决策矩阵

- `TokenService`（`TokenAudience.user`）扩展 `sign({ id, role?, tv?, guest? })`：签发访客 token 时 claims 为 `{ sub: guest.id, aud: 'user', pt: 'guest' }`，**不写 `role` 字段**，`expiresIn` 取 `JWT_GUEST_EXPIRES_IN`（默认 `7d`）。
- `AuthPrincipal` 增加可选字段 `principalType?: 'user' | 'guest'`（缺省视为 `'user'`，存量代码零报错）。
- `AuthedRequest` 增加 `guest?: AppGuest`；新增 `@AllowGuest()` 元数据装饰器与 `@CurrentGuest()` 参数装饰器（从 `request.guest` 读取）。

| 路由标记 | 无 token / 无效 token | 正式用户 token | 访客 token |
|---|---|---|---|
| `@Public()` | 匿名放行（`principal` 为空） | 放行并挂 `principal`（best-effort） | best-effort 校验签名后挂 `principal = { id: '', principalType: 'guest' }`，绝不报错拦死公开内容 |
| 非 Public 且**无** `@AllowGuest()` | 401 `COMMON_UNAUTHORIZED` | 校验 `status` + `tokenVersion` 后放行 | **401 `AUTH_GUEST_NOT_ALLOWED`**（拒绝原因与 shen-quan 对齐，前端引导登录） |
| 非 Public 且**有** `@AllowGuest()` | 401 `COMMON_UNAUTHORIZED` | 走正式用户校验后放行 | 查 `app_guest`：`status='active'`、未过期、`bound_user_id IS NULL` 才放行，挂 `request.guest` 与 `principal = { id: '', principalType: 'guest' }`；否则 401 `AUTH_GUEST_INVALID` |

关键点：
- 访客通过守卫后 `principal.id` 故意置为**空字符串**，防止任何未改造的 `TripsService` / `QuotaService` 代码把 `principal.id` 误当 `userId` 写入 `app_user` 外键。
- 后台管理守卫（`ConsoleJwtGuard` + `ActiveAdminGuard`）使用独立 `CONSOLE_JWT_SECRET` 与 `aud='console'`，访客 token 物理上不可能通过后台鉴权。
- 禁用访客（后台 `update-status` 改为 `disabled`）**立即生效**：因为非 Public 路由每次都实时查 `app_guest.status`，不依赖 JWT 黑名单。

### 3.3 访客创建/复用与防刷限流

配置项（env）：
- `GUEST_ENABLED`：默认 `true`（`false` 时 `POST guest/create` 返回 403 `AUTH_GUEST_DISABLED`）。
- `JWT_GUEST_EXPIRES_IN`：默认 `7d`（同时决定 `app_guest.expires_at`）。
- `GUEST_TRIAL_GENERATE_LIMIT`：默认 `1`（每个访客终身可体验的 AI 行程生成次数）。
- `GUEST_CREATE_IP_LIMIT`：默认每小时每 IP 可创建 `20` 个访客（Redis `CacheService.incr` + `expire`，key `rl:guest-create:<ip>`，超限返回 429 `COMMON_RATE_LIMITED`）。
- `GUEST_IP_DAILY_TRIAL_LIMIT`：默认每 IP 每天可消耗 `5` 次访客试用生成（key `quota:guest-ip:<ip>:<businessDate>`，TTL 48h），防止恶意清 localStorage 换 `deviceId` 无限白嫖 AI 生成。

创建/复用流程（`POST /api/v1/guest/create`，`@Public()`）：
1. 校验开关与 IP 限流（Redis 异常降级放行，不阻塞正常业务）。
2. `deviceId` 优先取 Header `x-device-id`，兜底取 body `deviceId`；须为 16–128 位字符串，不合法则服务端生成 `randomUUID()` 并随响应返回，前端落本地存储。
3. 计算 `device_id_hash`，查 `status='active'` 且 `expires_at > now` 的最新一条访客：
   - 命中：顺延 `expires_at`、`last_active_at`、`last_ip`、`user_agent`、`language`，重新签发 JWT（`isNewGuest = false`）。
   - 未命中：先 find-or-create 内置 `GUEST` 角色（保证即使漏跑 seed 也能工作），插入 `app_guest` 并签发 JWT（`isNewGuest = true`）。
4. 返回：`{ token, deviceId, isNewGuest, expiresAt, guest: { id, nickname, principalType: 'guest', roleCode: 'GUEST', trialLimit, trialUsedCount, trialRemaining } }`。
5. `GET /api/v1/guest/account-info`（`@AllowGuest()`）：返回当前访客最新资料与剩余试用次数。

### 3.4 访客在 C 端的业务能力边界

- **默认可用（`@Public()`）**：浏览目的地/景点/推荐路线、浏览圈子帖子与评论。
- **显式 `@AllowGuest()` 开放**：
  1. `GET guest/account-info`（访客自身信息）；
  2. `POST trips/generate`、`POST trips/generate/stream`（访客试用生成行程，走访客专属试用配额而非 `app_user` 每日配额）；
  3. `GET trips/list`、`GET trips/details/:id`（访客可查看自己生成的行程，`WHERE guest_id = :guestId`）。
- **不对访客开放**：圈子发帖/评论/点赞/收藏、会员购买、偏好设置、`/auth/me` 等——一律要求正式登录（未标 `@AllowGuest()`，后端自动返回 401 `AUTH_GUEST_NOT_ALLOWED`）。前端访问受保护页面前仍按 `userStore.isLoggedIn` 做登录引导。
- **访客生成配额实现**：新增 `AppGuestService.consumeTrial(guestId)` 原子 SQL：
  `UPDATE app_guest SET trial_used_count = trial_used_count + 1 WHERE id = $1 AND status = 'active' AND trial_used_count < $limit RETURNING id`，影响行数 0 时抛 `TRIP_GENERATE_LIMIT_REACHED`（429）；AI 生成失败时补偿减回 `trial_used_count` 与 IP 计数。
- **`trip_itinerary` 归属**：`user_id` 改为 `nullable: true`，新增 `guest_id`（uuid, nullable, 索引）。正式用户行程 `user_id` 非空；访客行程 `guest_id` 非空、`user_id` 为 NULL。`TripsService.detail` 的所有者判断改为 `(trip.userId && trip.userId === userId) || (trip.guestId && trip.guestId === guestId)`。

### 3.5 访客 → 正式账号的数据合并（登录/注册时触发）

- 前端在 `POST auth/login` 和 `POST auth/register` 请求体中附带可选 `guestToken?: string`（当前本地 guest token）。`LoginDto` / `RegisterDto` 增加 `guestToken?: string` 字段。
- `AuthService.login` / `register` 在成功校验凭证拿到 `user` 后调用 `GuestMergeService.mergeIntoUser({ guestToken, userId })`：
  1. 用 `TokenService(user)` 验签 `guestToken`，确认 `pt === 'guest'` 且 `aud === user`（无效或过期直接忽略，不影响正常登录注册）。
  2. 事务内执行：
     - `UPDATE trip_itinerary SET user_id = $1, guest_id = NULL WHERE guest_id = $2`（迁移访客期间生成的全部行程到正式账号名下）；
     - 更新 `app_guest`：`status = 'converted'`、`bound_user_id = userId`、`bound_at = now()`。
  3. 之后该 guest token 再访问任何接口都会因 `status !== 'active'` / `bound_user_id` 非空返回 401，前端登录成功后立即清空本地 guest token 并切换到正式 token。

### 3.6 App 端静默引导（`origo-travel-app`）

对齐 shen-quan `shen-quan-pro-app` 的三件套模式（只用 `uni` storage API，兼容 H5/小程序/App）：
1. `src/api/core/guestSession.ts`：独立 storage key（`guest_access_token`、`guest_device_id`、`guest_expires_at`），读写/清除函数，提前 30s 视为过期。
2. `src/api/core/guest.ts`：
   - `getDeviceId()`：首次生成 UUID 并持久化，供 `X-Device-Id` 头与 `guest/create` 使用；
   - `ensureGuestSession(): Promise<boolean>`：单飞 Promise 防并发；已有正式 `token` 直接返回 `false`；本地 guest token 未过期返回 `true`；否则调 `Apis.guest.create`（带 `meta: { silent: true, public: true, noAuthRedirect: true }`）；失败清脏 token、**静默降级为匿名**不弹错误 toast。
3. `instance.ts` `beforeRequest`：恒发 `X-Device-Id`；有正式 token 用正式 Bearer，否则挂 `getGuestToken()`。
4. `handlers.ts` 401 分支：对**携带的是访客 token** 的请求返回 401 时，只清除本地 guest token 并后台静默重建，**绝不调用 `userStore.logout()` 或强制跳登录页**（把 guest token 与正式用户登录态严格隔离）。当正式用户未登录且访问 `@AllowGuest()` 的访客受限动作返回 `AUTH_GUEST_NOT_ALLOWED` 时，同样只做静默提示不踢登录态。
5. `App.vue`：`onLaunch` 与 `onShow`（节流）在未登录时调用 `ensureGuestSession()`；`userStore.logout()` 清空正式态后调用 `ensureGuestSession(true)` 建立新访客身份（正式登录 `setSession` 时同步清空本地 guest token）。
6. 登录页 `src/subUser/login/index.vue`：调 `login` / `register` 时带上 `guestToken: getGuestToken()`（若有），登录成功后 `setSession` 已清理 guest session。
7. 三语文案：`zh-Hans.json` / `zh-Hant.json` / `en.json` 同步补齐 `guest.*` 文案（访客体验次数用完引导登录、访客身份标识等），界面文案一律 `i18nText()`。

---

## 4. App 用户角色维护详细设计（需求 1 · 下半部分）

### 4.1 `app_role` 表与内置 `GUEST` 角色

| 列名 | TS 属性 | 类型 | 说明 |
|---|---|---|---|
| `code` | `code` | varchar(64) unique | 角色编码，如 `GUEST`、`CREATOR`、`GUIDE` |
| `name` | `name` | varchar(64) | 展示名称 |
| `description` | `description` | varchar(255) default '' | 描述 |
| `type` | `type` | varchar(16) default `'normal'` | `AppRoleType`：`normal` / `guest` |
| `permissions` | `permissions` | jsonb default `'[]'` | C 端权限码字符串数组（如 `['trip:generate']`，供业务权限判定扩展） |
| `status` | `status` | varchar(16) default `'active'` | `AccountStatus`：`active` / `disabled` |
| `built_in` | `builtIn` | boolean default false | 系统内置标记（种子 `GUEST` 为 `true`） |

保护规则（Service 层硬约束，与 shen-quan 对齐并加固）：
- 新建/更新任何角色都**禁止**把 `code` 设为 `GUEST` 或 `type` 设为 `guest`（该值只能由系统种子/find-or-create 产生，全局唯一）。
- 内置 GUEST 角色：禁止删除；`code`、`type`、`status` 锁定不可改（保证访客链路永远可用），仅允许改 `name` / `description`。
- 分配角色给 `app_user` 时：逐个校验 `roleIds` 在 `app_role` 中存在且 `status = 'active'`，且**拒绝包含 GUEST 角色**（抛 400 `APP_ROLE_GUEST_NOT_ASSIGNABLE`）。
- 删除普通角色：事务内从所有持有该角色的 `app_user.role_ids` 数组中移除该 id（查出 `role_ids @> '["id"]'::jsonb` 的用户批量更新）。

### 4.2 `AppUser` 与审计表变更

- `AppUser` 新增 `roleIds: string[]`（`role_ids` jsonb default `'[]'`），存 `app_role.id`（与主键 `id` 命名一致）。注释明确：`roleIds` 是业务角色，`plan`/`planCode` 是会员套餐，互不等价。
- 新表 `app_user_role_log`：`user_id`（uuid, index）、`old_role_ids`（jsonb）、`new_role_ids`（jsonb）、`operator_id`（uuid，执行操作的后台 `console_user.id`）。
- `AuthService` 的 `UserProfile` 响应增加 `roleIds: string[]`（或附带 `roles: { id, code, name, permissions }[]`），方便 App 前端做角色能力判断。

### 4.3 Console 后端接口（严格五动作规范）

**C 端角色 `AppRolesController`（`@Controller('app-roles')`）**：

| 路由 | 方法 | 角色守卫 | 说明 |
|---|---|---|---|
| `/api/v1/console/app-roles/list` | GET | admin, operator | 分页 + `keyword`/`status` 过滤，每条附 `userCount`（使用该角色的用户数） |
| `/api/v1/console/app-roles/details/:id` | GET | admin, operator | 角色详情 |
| `/api/v1/console/app-roles/create` | POST | **仅 admin** | 新建普通角色（禁建 `GUEST`） |
| `/api/v1/console/app-roles/update/:id` | PUT | **仅 admin** | 更新角色（GUEST 锁定 code/type/status） |
| `/api/v1/console/app-roles/delete/:id` | DELETE | **仅 admin** | 删除角色并清理用户关联（GUEST 拒删） |

（实际前缀以后端全局 `api/v1` + console 应用前缀为准，与现有 `/system-users/list` 保持一致。）

**用户管理 `UsersController` 扩展**：
- 补齐五动作 `GET users/details/:id`：返回用户详情 + 解析后的 `roles` 对象数组。
- `GET users/list` 增加可选 query `roleId`（按角色过滤，SQL `role_ids @> :rid::jsonb`）；返回列表项均带 `roleIds` 与 `roles: { id, code, name }[]`（批量查角色表组装，无 N+1）。
- 新增具名领域动作 `PATCH users/update-roles/:id`（对齐现有 `PATCH users/update-status/:id` 风格）：`@Roles(ConsoleRole.admin)`，body `{ roleIds: string[] }`；校验非 GUEST 且启用后保存，若集合有变化则写入 `app_user_role_log`。
  - 说明：角色变更后**不强制 `tokenVersion + 1`**（避免把在线用户直接踢下线），角色权限随下次 `auth/me` 拉取生效。

**访客管理 `GuestsAdminController`（`@Controller('guests')`）**：
- `GET guests/list`（admin, operator 可读）：分页、`keyword`（昵称/设备哈希前缀）与 `status`（`active`/`disabled`/`converted`）过滤。
- `PATCH guests/update-status/:id`（仅 admin）：`{ status: 'active' | 'disabled' }`，封禁/解封访客；因 `ActiveUserGuard` 每次实时查库，封禁即刻生效。只提供查询与封禁，不提供修改访客角色入口（访客角色恒为 `GUEST`）。

### 4.4 Console 前端页面（`origo-travel-console`）

1. `/users`（C 端用户管理）：
   - 列表新增「角色」列（Badge 展示角色名）与「角色」筛选下拉（数据来自 `Apis.appRole.list`）。
   - 行操作新增「分配角色」（仅 `admin` 可见可用，且非只读 `denied`/`read` 权限态），点击打开本次新封装的右侧 `<Drawer size="sm">`：多选框列出所有 `status='active'` 且非 `GUEST` 的角色，勾选保存调 `PATCH users/update-roles/:id`。
2. 新增 `/app-roles`（C 端角色管理）：
   - 列表展示编码、名称、类型（普通/内置访客）、状态、权限码数量、关联用户数、更新时间；非内置角色支持右侧 `<Drawer size="sm">` 新建/编辑/删除二次确认。
   - GUEST 行标记「系统内置」徽标，隐藏删除按钮，编辑抽屉中禁用 `code`、`type`、`status` 输入。
   - 权限：`pageAccess({ role, readResource: 'app-roles', writeResource: 'app-roles' })`。
3. 新增 `/guests`（访客管理）：
   - 列表展示昵称、状态徽标、试用已用次数/上限、来源、设备哈希（截断显示）、最近活跃、过期时间、转化账号 ID；支持状态筛选；`admin` 可一键封禁/启用（`useConfirm` 确认）。访客角色列固定展示 `GUEST`（只读）。
4. 权限与导航收口：
   - `lib/permissions.ts`：`ResourceKey` 增加 `'app-roles' | 'guests'`；`ROLE_GRANTS.operator` 追加 `'!app-roles:write'`、`'!app-roles:delete'`、`'!guests:write'`（operator 可查看角色与访客列表，不可写）。
   - `appShell.tsx`「用户与会员」分组新增两项：`/app-roles`（图标 `Shield`/`KeyRound`，`requires: 'app-roles:read'`）与 `/guests`（图标 `UserClock`/`UsersRound`，`requires: 'guests:read'`）；`zhCN.ts` 的 `nav.items` 与 `enums.appGuestStatus` / `appRoleType` 同步补键。
5. Swagger API 生成物：后端编译启动后，通过本地 Nest Swagger 导出 OpenAPI JSON 并用 `alova gen`（wormhole）重新生成 `src/api/apiDefinitions.ts` 与 `src/api/globals.d.ts`（两端均如此，不手工改生成文件）。

---

## 5. 错误码新增

在 `libs/core/src/errorCodes.ts` 追加并登记 HTTP 状态：

| ErrorCode | HTTP | 触发场景 |
|---|---|---|
| `AUTH_GUEST_NOT_ALLOWED` | 401 | 访客 token 访问了未标 `@AllowGuest()` 的受保护接口 |
| `AUTH_GUEST_INVALID` | 401 | 访客不存在、被禁用、已过期或已转化为正式账号 |
| `AUTH_GUEST_DISABLED` | 403 | 全局开关 `GUEST_ENABLED=false` 时请求创建访客 |
| `APP_ROLE_NOT_FOUND` | 404 | 角色 id 不存在 |
| `APP_ROLE_CODE_EXISTS` | 409 | 角色 `code` 重复 |
| `APP_ROLE_GUEST_PROTECTED` | 400 | 删除/篡改/创建内置 `GUEST` 角色 |
| `APP_ROLE_GUEST_NOT_ASSIGNABLE` | 400 | 尝试把 `GUEST` 角色分配给正式 `app_user` |

---

## 6. 数据迁移与执行步骤

1. **后端先行**：新增 `DbNameEnum` 替换全部 `@Entity` 表名 → 新增 `AppGuest` / `AppRole` / `AppUserRoleLog` 实体并注册进 `ENTITIES` → 扩展 `Trip`（`userId` nullable + `guestId`）与 `AppUser`（`roleIds`）。
2. **SQL 原地改名脚本**：`origo-travel-backend/scripts/sql/rename-tables-2027.sql`（12 条 `ALTER TABLE IF EXISTS ... RENAME TO ...`），同步更新 `scripts/sql/system-config.sql` 中的 `INSERT INTO system_config` → `common_system_config`。
3. **本机数据库执行**：先连本机原生 PG（`127.0.0.1:54330`）执行 `rename-tables-2027.sql`；再运行 `dbInit`（`synchronize: true` 自动建新 3 张表与新列、保留改名后全部存量数据），并在 `dbInit` 中补 `seedAppRoles()` 幂等写入 `GUEST` 角色。
4. **编译与 API 契约**：`origo-travel-backend` 跑 `pnpm build` + `tsc`；临时启动本地 Swagger（或脚本导出 OpenAPI JSON）运行两端 `alova gen` 更新前端 API 类型。
5. **前端落地**：按 §3.6、§4.4 改 `origo-travel-app` 与 `origo-travel-console`。
6. **验收**：
   - PG 实际表清单 = 26 张且全部是带规范前缀名，抽查原 `destination` / `trip` / `system_config` 行数与改前一致；
   - 后端 `lint` / `type-check` / `build` 全过，console 与 app 的 `type-check` / `lint` 全过；
   - 实测接口闭环：`guest/create` → 带 guest token 调 `trips/list` 成功、调 `circle` 发帖接口返回 401 `AUTH_GUEST_NOT_ALLOWED` → 登录/注册带 `guestToken` 后 `trip_itinerary.user_id` 完成迁移且 `app_guest.status='converted'`、原 guest token 失效；
   - 角色闭环：`app-roles/create` 正常、`create` 传 `code='GUEST'` 报 `APP_ROLE_GUEST_PROTECTED`、给用户分配 GUEST 角色报 `APP_ROLE_GUEST_NOT_ASSIGNABLE`、分配普通角色写 `app_user_role_log` 成功。

## 7. 端到端验收补充（2027-01-01 实跑）

- 发现并修复一个库表与实体不同步导致的真实缺陷：`TripItinerary.userId` 与 `AiGenerationLog.userId` 实体早已 `nullable: true`，但数据库（`DB_SYNCHRONIZE=false`）中 `trip_itinerary.user_id` 与 `ai_generation_log.user_id` 仍为 `NOT NULL`，导致访客首次生成在 `saving` 阶段报 `null value in column "user_id" of relation "trip_itinerary" violates not-null constraint`。
- 新增并已在本地库执行迁移脚本 `origo-travel-backend/scripts/sql/guest-trip-owner-nullable-2027.sql`（`DROP NOT NULL` 两列 + 幂等补 `guest_id` 索引），同时补齐到部署流程。
- 实测通过闭环：
  1. 全新设备 `POST /guest/create` 自动建访客（`roleCode=GUEST`），`trialRemaining=1`；H5 首页未登录自动预热访客会话。
  2. 访客 `POST /trips/generate/stream` 完整走完 `parsing → kb_match → assembling → validating → saving` 并返回行程详情；`trialUsedCount=1`、`trialRemaining=0`。
  3. 同一访客第二次生成在 `parsing` 后返回 SSE `event: error` / `code: TRIP_GENERATE_LIMIT_REACHED`；前端捕获该 code 弹出「登录转正合并行程」对话框。
  4. 访客 `GET /trips/list` 按 `guestId` 返回自己生成的行程；携带 `guestToken` 注册/登录后 `mergeIntoUser` 将行程改挂 `userId` 并置空 `guest_id`（访客行标记 `status=converted`、`boundUserId`），新用户 `GET /trips/list` 立即可见该行程。
  5. 管理端 `/users` 支持按角色筛选、`PATCH /users/update-roles/:id` 分配/回收角色（拒绝分配 `GUEST`、写 `app_user_role_log` 审计，仅 admin 可操作）；`/app-roles` 角色 CRUD 与内置 `GUEST` 保护实测通过；`/guests` 访客列表/封禁/转正状态展示正常。


---

## 附：字段命名统一（snake_case 全链路落地记录，2027-01-02）

用户拍板：「字段命名统一用下划线」。最终口径如下（覆盖 DB、后端 TS 实体属性、DTO/HTTP JSON、URL query 参数与错误信封）：

| 层 | 规则 | 示例 |
|---|---|---|
| PostgreSQL 表 / 列 | `snake_case` | `app_user.plan_code`、`destination_kb_audit.audit_status` |
| TypeORM 实体 TS 属性名 | `snake_case`（与 DB 列名一致，不再双名映射） | `user.plan_code`、`guest.bound_user_id` |
| DTO 属性（请求 / 响应）与 OpenAPI | `snake_case`（Swagger 插件直接产 snake schema，无 transformKeys） | `device_id`、`privacy_accepted`、`page_info.page_size` |
| HTTP JSON 响应（含嵌套 JSONB） | 统一 `snake_case` | `page_info`、`trip_id`、`days[].start_time`、`budget.total_cny`、`kb-audits.payload.field_changes` |
| URL query 参数 / `extraQueryKeys` | `snake_case` | `?destination_id=...`、`?role_id=...`、`?post_id=...` |
| 错误信封 | `{ success, code, status_code, data }` | `status_code`（前端从 HTTP status 读取，console 同步改 `body.status_code`） |
| 路由路径 | `kebab-case` | `/kb-audits/collect-status`、`/users/update-risk/:id` |
| 后端内部 TS 函数参数 / 局部接口 | 保持惯用 `camelCase`（仅跨 DB 与 HTTP 边界做显式映射） | `service.generate({ userId, guestId })` |
| DB JSONB 内部存储 | 保持原 camel 结构不动（避免迁移存量 JSONB 数据），只在 HTTP 出口转换 | `dest.budget_base` 存 `flightCny`，接口输出 `flight_cny` |
| 外部第三方 / Agent Python 契约 | 保持其原生 camelCase（`AgentClient` 内部映射），不回传 Agent 原字段 | Python `latencyMs` / `riskLevel` 由 `agentClient.ts` 解析 |
| 设备指纹 HTTP Header | 保持 HTTP 惯用 Header 名 | `X-Device-Id` / `X-Device-Fingerprint`（非 JSON body 字段） |

### 关键实现机制
- 实体属性用 TS Language Service `rename` 全量重命名为 `snake_case`（列名本就 snake，因此 27 张实体表与 PG `information_schema.columns` 对齐校验 **0 缺失列**）。TypeORM 属性名即列名，所有查询键（`where`/`order`/`select`/`create`/`save`/`update`/`increment`）与 SQL 别名属性路径同步改为 snake。
- DTO / Response DTO 接口字段全部 `snake_case`；`alova gen`（`pnpm gen:api`）重新生成两端 `apiDefinitions.ts` 与 `globals.d.ts`（未手改生成文件）。
- JSONB 输出蛇形化：
  - `libs/core/src/fieldCase.ts` 提供 `camelToSnakeDeep` / `snakeToCamelDeep` / `SnakeKeys<T>`（正确处理连续下划线与纯字母缩写）。
  - `JsonbSnakeInterceptor` 注册于 `AppBootstrap.configure`，针对 `days`/`budget`/`budget_base`/`payload`/`review_selections`/`apply_result` 等 JSONB 子树做幂等转换，使 HTTP 输出与 DTO 类型严格一致。
  - `TripViews.detail` / `TripViews.kb` 内部也调用 `camelToSnakeDeep`，确保 SSE（`reply.hijack` 绕过 Nest 拦截器）的 `trip` 负载同样全 snake。
  - 入参方向（如 `destinations.service.ts`）用 `toEntityData` 将 snake 入参转回 camel 写入 JSONB。

### 本次扫描修掉的隐蔽实体映射缺陷（均因 TS 泛型/Record 擦除未被 tsc 拦截）
1. `content.service.ts` `Record<string, unknown>` where 键 `destinationCode`/`routeCode`/`regionCode` → snake（修掉公开内容接口 500）。
2. `guest.service.ts` `mergeIntoUser` `createQueryBuilder().update().set()` 里的 `boundUserId`/`boundAt`/`userId`/`guestId` → snake（修掉访客转正合并写库失败）。
3. `circle.service.ts` `auditFields`（7 个审核字段）与 `increment/decrement` 的 `'likeCount'`/`'favoriteCount'`/`'commentCount'` → snake（修掉点赞收藏计数与评论审核字段落库）。
4. `auth.service.ts` `increment` `'tokenVersion'` → `'token_version'`（3 处）与 `AppUserIdentity` 的 `user_id`/`union_id`/`bound_at`（改密码递增 token_version 即时踢旧 token 生效）。
5. `notification.service.ts` `PreferenceBooleanKey` `'likeEnabled'` 等 → `'like_enabled'`（修复 `noImplicitAny: false` 下 `pref[prefKey]` 静默取 undefined 导致通知开关失效）。
6. `users.service.ts` 列表内层 `roleIds` → `role_ids`；`circleAdmin.service.ts` `listComments` `where.post_id` 过滤。
7. 错误信封 `InterfaceResult` 输出 `status_code`，`GlobalExceptionFilter` 用 `body.status_code` 取 HTTP 状态码。

### 验收记录
- 后端 `tsc --noEmit` 0 错；Console `tsc --noEmit` 0 错；App `vue-tsc --noEmit` 0 错；工作区 `npm run check` 三端全绿（0 errors）。
- 27 张实体表 TypeORM metadata vs PG 实际列名一致性检查：missing=0、extra=0。
- 21/21 真实 HTTP + DB 落库冒烟通过（公开内容过滤、访客创建/免费 SSE 全事件 snake/带 guest_token 注册合并写库/旧 token 失效、users 筛选与风控、圈子发帖审核点赞收藏评论计数与审核字段、通知偏好开关读写、kb-audits 含嵌套 payload 全 snake、目的地 JSONB 全 snake、改密 token_version 失效旧 token）。
- ego 浏览器实测 `/kb-audits`（列表+统计+审核抽屉 45 个候选 POI/溯源链接/通过拒绝按钮完整渲染）、`/destinations`（含待审核数量角标）、`/users`、`/app-roles`、`/guests` 与 H5 首页（推荐路线正常拉取）均无运行异常。

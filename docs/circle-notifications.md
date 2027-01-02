# 圈子消息通知与 Socket.IO 技术方案

> 状态：已定稿，按本文实施。参考实现：`shen-quan-pro-backend/libs/middleground/src/integration/notePush`（WS 通知渠道）与 `wechatPushMessage`（微信模板消息）。
> 范围：origo-travel-backend（`apps/app`）、origo-travel-app、origo-travel-console（模板管理可后续接）。

## 1. 目标

1. 圈子互动产生 **站内通知**：点赞、收藏、评论（以及系统通知预留）。
2. 通知实时送达：**Socket.IO** 长连接推送（替代 SSE 做通知；SSE 只留给 AI 生成进度，见 `ai-generation-realtime.md`）。
3. **微信模板消息**：绑定微信的用户在命中模板与偏好时收到服务通知；未配置凭据/未绑定时静默跳过，绝不影响主流程。
4. **消息模板**：标题/正文/微信模板 ID 全部落库，可从 seed 初始化并增删改查，代码不写死文案。
5. **通知偏好**：用户在「我的 → 消息通知」统一开关：点赞、收藏、评论、系统通知、微信提醒；关闭的类型不再产生通知。

## 2. 数据模型（`libs/middleground/src/entities`）

### 2.1 `notification`（`Notification`，表名 `notification`）

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` | uuid PK | BaseEntity |
| `userId` | uuid, index | 接收者 |
| `actorId` | uuid nullable | 触发者（系统消息为空） |
| `type` | varchar(32) | `like` / `favorite` / `comment` / `system` |
| `title` | varchar(160) | 渲染后的标题快照 |
| `content` | varchar(1000) | 渲染后的正文快照 |
| `postId` | uuid nullable | 关联圈子动态 |
| `commentId` | uuid nullable | 关联评论 |
| `extra` | jsonb default `{}` | `{ postTitle, commentExcerpt, actorName, actorAvatar, postCover }` |
| `readAt` | timestamptz nullable | 已读时间 |
| `dedupeKey` | varchar(160) nullable, unique | 幂等键 |
| `wechatStatus` | varchar(16) default `skipped` | `skipped` / `sent` / `failed` |
| `wechatError` | varchar(255) nullable | 失败原因（截断） |

索引：`(userId, createdAt desc)`、`(userId, readAt)`。`dedupeKey` 规则：点赞 `like:{postId}:{actorId}`、收藏 `favorite:{postId}:{actorId}`、评论 `comment:{commentId}`。点赞/收藏只通知一次（取消再点不重复通知），评论每条一次。

### 2.2 `notification_preference`（`NotificationPreference`，表名 `notification_preference`）

`userId` PK（唯一）、`likeEnabled`、`favoriteEnabled`、`commentEnabled`、`systemEnabled`、`wechatEnabled` 均为 boolean 默认 `true`。无记录时按全默认 `true` 处理，首次更新时 upsert。

### 2.3 `message_template`（`MessageTemplate`，表名 `message_template`）

| 字段 | 类型 | 说明 |
|---|---|---|
| `code` | varchar(64) unique | `circle.like` / `circle.favorite` / `circle.comment` / `system.notice` |
| `name` | varchar(64) | 中文名，如「圈子点赞」 |
| `translations` | jsonb | `{ "zh-Hans": {title,content}, "zh-Hant": {...}, "en": {...} }` |
| `wechatTemplateId` | varchar(128) nullable | 微信模板 ID，空则不发微信 |
| `wechatPage` | varchar(255) nullable | 小程序 page 或公众号 url（含 `{postId}` 占位） |
| `wechatData` | jsonb default `{}` | `{ "thing1": "{actor}", "thing2": "{excerpt}", "time3": "{time}" }` |
| `enabled` | boolean default true | 总开关（站内+微信） |
| `wechatEnabled` | boolean default true | 微信通道开关 |

占位符：`{actor}` 触发者昵称、`{postTitle}` 动态标题（无则内容前 20 字）、`{excerpt}` 动态内容前 40 字、`{comment}` 评论内容前 60 字、`{time}` `YYYY-MM-DD HH:mm`。渲染时缺失值替换为空串。服务启动时（OnModuleInit）对不存在的 code 幂等插入默认模板（见 §5），不覆盖已修改的模板。

## 3. 触发与投递流程

```
CircleService.like / favorite / addComment
  └─ 核心互动成功落库后，try { await notifications.notifyCircleEvent(...) } catch { logger.warn }
        ├─ 接收者 = 动态作者；actor === 接收者 → 跳过
        ├─ 读取偏好；对应类型开关为 false → 跳过（不建站内、不发微信）
        ├─ 读取 message_template（enabled=false → 跳过）
        ├─ 按接收者语言（AppUser 无 locale 字段时用 zh-Hans）渲染 title/content
        ├─ insert notification（dedupe 冲突 → 静默跳过）
        ├─ Socket.IO：room `user:{recipientId}` 发 `notification` 与 `notification:unread`
        └─ 微信：prefs.wechatEnabled && template.wechatEnabled && recipient.wechatOpenId && 环境变量齐全
              → 异步发送，回写 wechatStatus/wechatError（失败不影响接口返回）
```

要点：通知是**旁路**，任何一步失败不得让点赞/收藏/评论接口报错；微信发送不阻塞 HTTP 响应（`void this.sendWechat(...)`）。评论通知正文取评论前 60 字，extra 带 `postTitle`、`commentExcerpt`、`actorName`、`actorAvatar`。

## 4. 接口契约（App 端，全部需登录）

统一响应信封 `{success,data,message}`。

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/v1/notifications/list?page=1&pageSize=20&type=&unreadOnly=` | `data:{list: NotificationItem[], total, page, pageSize, unreadCount}`，按 createdAt 倒序 |
| GET | `/api/v1/notifications/unread-count` | `data:{count}` |
| POST | `/api/v1/notifications/read/:id` | 标记单条已读（仅本人），`data:{id, unreadCount}` |
| POST | `/api/v1/notifications/read-all` | 全部已读，`data:{unreadCount:0}` |
| DELETE | `/api/v1/notifications/delete/:id` | 删除单条（仅本人），`data:{id}` |
| GET | `/api/v1/notification-preferences/details` | `data:{likeEnabled,favoriteEnabled,commentEnabled,systemEnabled,wechatEnabled}` |
| PUT | `/api/v1/notification-preferences/update` | body 为上述字段的任意子集（boolean），返回完整偏好 |

`NotificationItem`：`{id,type,title,content,read,readAt,postId,commentId,extra,createdAt}`（`read = !!readAt`）。`type` 取值 `like|favorite|comment|system`。

控制器建议：`apps/app/src/notification/notification.controller.ts`（`@Controller()`，方法路径写全 `notifications/list` 等，避开 `:id` 与静态段冲突的写法问题）与 `notificationPreferences` 或合并在同一 controller；`@CurrentUser()` 取 `principal.id`。

错误码：新增 `NOTIFICATION_NOT_FOUND`（不存在或非本人，统一按不存在处理，避免探测）。参数校验用 class-validator DTO。

## 5. 默认模板（seed，zh-Hans / zh-Hant / en）

| code | 站内标题 / 正文 | 微信示例字段 |
|---|---|---|
| `circle.like` | `{actor} 赞了你的动态` / `{excerpt}` | `thing1={actor}`, `thing2={excerpt}`, `time3={time}` |
| `circle.favorite` | `{actor} 收藏了你的动态` / `{excerpt}` | 同上 |
| `circle.comment` | `{actor} 评论了你的动态` / `{comment}` | `thing1={actor}`, `thing2={comment}`, `time3={time}` |
| `system.notice` | `系统通知` / `{excerpt}` | `thing1={excerpt}`, `time3={time}` |

英文示例：`{actor} liked your post`。繁体对应翻译。模板缺 code 时通知服务内置一份同文案兜底，保证不因缺模板失败。

## 6. 微信模板消息 Provider

独立服务 `apps/app/src/notification/wechat-template.service.ts`（或 `providers/wechat-template.provider.ts`）。

- 环境变量：`WECHAT_APP_ID`、`WECHAT_APP_SECRET`（仓库已有 `.env.example` 键）；新增 `WECHAT_TEMPLATE_MODE`（`miniProgram` 默认 / `officialAccount` / `off`）。
- `access_token`：`GET https://api.weixin.qq.com/cgi-bin/token?grant_type=client_credential&appid=...&secret=...`，用 Redis 缓存键 `tc:wechat:access_token`，TTL = `expires_in - 300` 秒；发送失败且 errcode 为 40001/42001 时清缓存重试一次。
- 小程序：`POST https://api.weixin.qq.com/cgi-bin/message/subscribe/send?access_token=...`，body `{touser: openid, template_id, page: wechatPage?, miniprogram_state: 'formal'|'developer'|'trial'(env WECHAT_MP_STATE 默认 developer), data: {字段:{value:String}}}`
- 公众号：`POST https://api.weixin.qq.com/cgi-bin/message/template/send?access_token=...`，body `{touser: openid, template_id, url: wechatPage?, data: {字段:{value:String}}}`
- 任何环境变量缺失、模式 `off`、无 openid、无 templateId → 返回 `{status:'skipped', error}`；HTTP/errcode 非 0 → `{status:'failed', error}`。
- 平台限制写入代码注释与文档：小程序一次性订阅需用户在小程序内主动订阅，模板字段类型（thing/name/time 等）需与微信后台模板匹配；本服务不伪造成功。

## 7. Socket.IO 实时通道（与 AI 生成共用）

`apps/app/src/realtime/realtime.module.ts` + `realtime.service.ts`（Nest 生命周期内创建 Socket.IO `Server`，挂到 Fastify 的 `app.getHttpServer()`，`path: '/socket.io'`，`transports: ['websocket','polling']` 均可；允许 CORS 与现有 HTTP 一致：开发放开、生产读 env，参考 AppBootstrap 的 CORS 配置，禁止 `origin:true + credentials:true` 裸配）。

- 握手鉴权：`socket.handshake.auth.token`（Bearer JWT）或 cookie `tc_token`；用 middleground `TokenService(TokenAudience.user).verify()` 校验，失败 `next(new Error('unauthorized'))`。成功后加入 room `user:{id}`。
- 服务端事件：
  - `connection:established` `{ uid, timestamp }`
  - `notification` `{ data: NotificationItem & {unreadCount}, eventType: 'circle.like'|'circle.favorite'|'circle.comment'|'system.notice', timestamp }`
  - `notification:unread` `{ count, timestamp }`
  - `ai:generate:progress` `{ taskId, stage, progress, aiAssist?, message? }`
  - `ai:generate:done` `{ taskId, tripId, aiAssist }`
  - `ai:generate:error` `{ taskId, code, message }`
- 供业务方调用的 `RealtimeService` API：`emitToUser(userId: string, event: string, payload: unknown): void`、`isReady(): boolean`（未启动时静默 no-op，不抛错）。
- 多实例扩展：配置了 `REDIS_HOST` 时使用 `@socket.io/redis-adapter`（`createAdapter(pub, sub)`）；若依赖不可用可退化为单实例内存 adapter，但须在启动日志标注。
- 依赖：`socket.io`（后端）；不使用 SSE 承接通知。

## 8. App 端实现

- **Socket 单例** `src/utils/socket.ts`：不新增 npm 依赖。用 `uni.connectSocket` 实现最小 Socket.IO v4 websocket 客户端（H5 与小程序通用）：
  - URL：H5 用 `location` 同源（开发环境经 Vite 代理 `/socket.io`，`vite.config.ts` 代理需加 `ws:true`；生产经网关）；非 H5 用 `VITE_API_BASE_URL` origin。
  - 握手：连接 `/socket.io/?EIO=4&transport=websocket` → 收到 `0{...}` 后发 `40{"token":"<JWT>"}` → 收到 `40{...}` 即连接成功；服务端 `2` 心跳回复 `3`；`42["event",payload]` 分发；`41` 服务端断开后按退避重连（1s/2s/4s…上限 30s）。
  - 导出：`connectSocket()`（登录后调用，读 `useUserStore().token`）、`disconnectSocket()`（登出时调用）、`onSocketEvent(event: string, handler: (payload:any)=>void): () => void`、`isSocketConnected(): boolean`。断线重连后自动重放鉴权并恢复本地订阅表。
  - 在 `App.vue` 或 `store/userStore` 登录/恢复会话后 `connectSocket()`，登出 `disconnectSocket()`。
- **消息中心** `src/subUser/messages/index.vue`（route name `messages`，`pages.config.ts` 用 definePage 注解）：顶部「全部 / 只看未读」筛选、全部已读按钮、列表（类型图标/标题/正文/相对时间/未读圆点，点击 → 标记已读并跳转圈子详情 `subCircle/detail/index?id=`，评论类带 `commentId` 可滚动定位可选）、左滑或按钮删除（`wd-swipe-action` 或简单按钮，Wot 组件优先）、空态 `nc-empty`、下拉刷新/触底加载、失败重试。进入页面及收到 socket 事件时刷新；未读数同步到「我的」入口徽标与 tab 可选。
- **通知设置** `src/subUser/notify/index.vue`（route name `notifySettings`）：`wd-cell-group` + `wd-switch`（或 `wd-cell` 自定义右侧）五项：点赞、收藏、评论、系统通知、微信提醒；说明文案 `notify.settingsDesc`、`notify.wechatHint`。切换即保存（失败回滚并 toast；成功轻提示节流），从 `GET notification-preferences/details` 加载。
- **我的页** `src/pages/mine/index.vue`：新增入口「消息通知」（带未读 `wd-badge`，点击进 messages）与「通知设置」（点击进 notifySettings）；未读数登录后拉取并监听 socket 更新。文案键 `mine.messages` / `mine.notificationSettings` 已在三语言包预置。
- 文案一律 `i18nText('notify.xxx')`，三语言键已预置在 `src/locales/{zh-Hans,zh-Hant,en}.json` 的 `notify` 与 `mine` 节点，不要改键名。
- API 定义写入 `src/api/apiDefinitions.ts`（`notifications.*`、`notificationPreferences.*`）并同步 `src/api/globals.d.ts` 的请求/响应类型（文件自动生成，可手工补到对应接口声明处，保持格式）。

## 9. 验收

1. A 发帖，B 点赞 A 的动态：A 的 `/notifications/list` 出现 1 条 `like`（B 取消再点赞不重复）；A 在线时 Socket.IO 推送 `notification` 与 `notification:unread`。
2. B 评论、收藏同理各产生 1 条；A 给自己点赞/评论不产生通知。
3. B 关闭 `likeEnabled` 后点赞不再产生通知；重新打开后恢复。`wechatEnabled=false` 时 `wechatStatus='skipped'` 且不请求微信。
4. 未配置 `WECHAT_APP_ID/SECRET` 时接口仍成功，通知 `wechatStatus='skipped'`；配置完整且用户有 `wechatOpenId` 时走真实微信接口并回写 `sent/failed`。
5. 消息中心列表/筛选/已读/删除、设置五项开关持久化、我的页入口与未读徽标、Socket 断线重连后能继续收通知。
6. `pnpm type-check`、后端 `nest build app`、改动文件 eslint 通过。

## 10. 风险与边界

- 微信模板字段类型与订阅授权由微信平台约束，无法联调时以 `skipped/failed` 如实落库，不伪造成功。
- **【已落地 事务性 outbox】** 通知写入与互动写入已同一事务：点赞/收藏/评论在 `dataSource.transaction` 内写互动数据 + `notification_outbox` 事件；事务失败两者一起回滚。后台 relay 从 `onApplicationBootstrap` 启动，`FOR UPDATE SKIP LOCKED` + 租约认领，失败指数退避（默认 2s 起、上限 5 分钟、最多 5 次），超过进入 `dead` 死信并记录 `last_error`；通知创建按 `outboxId` 幂等，重投只补发未成功通道（微信已 `sent` 不重发）。`notifySystem` 同样走 outbox（`system.notice` 模板，可按 `dedupeKey` 幂等）。
- Socket.IO 单实例房间依赖本机连接；多实例必须启用 Redis adapter。
- **【调研后已落地】** 微信 `errcode=-1`（系统繁忙）、网络异常、HTTP 429/5xx 现在按 1s/2s 退避重试最多 2 次（对齐 WxJava 的 `-1` 重试策略）；`43101`（用户未订阅/已取消订阅）不再告警，直接返回 `skipped` 落库。
- **【调研后已落地】** 微信 `access_token` 增加单飞与 Redis/内存缓存，token 失效（40001/42001）只刷新一次并重放一次，避免并发打爆 `/cgi-bin/token`。
- **【调研后已落地】** Socket.IO 服务端只启用 `websocket` 传输（无需 sticky session）；客户端收到鉴权拒绝/服务端断开时不再自动重连，改由 App 前后台切换或重新登录显式重连。
- **【已落地】通知 outbox 核心实现**：
  - 实体 `NotificationOutboxRow`（表 `notification_outbox`，TypeORM 实体，开发库需 `pnpm db:init` 同步建表）：`topic`(`circle`/`system`)、`payload` jsonb、`dedupe_key` 唯一（入队 `ON CONFLICT DO NOTHING` 即去重）、`status`(pending/processing/done/dead)、`attempts/max_attempts`、`available_at`、`locked_at/locked_by`、`last_error`、`completed_at`。
  - 入队 `NotificationService.enqueueCircleEvent(event, manager?)` / `notifyCircleEvent`（失败只记日志）；`CircleService.like/favorite/addComment` 事务内入队，提交后 `notifications.kick()` 立即触发 relay（同时每秒轮询兜底）。
  - relay 参数可用环境变量覆盖：`NOTIFICATION_OUTBOX_POLL_MS`(1000)、`LEASE_MS`(60000)、`BATCH`(20)、`MAX_ATTEMPTS`(5)、`RETRY_BASE_MS`(2000)、`RETRY_MAX_MS`(300000)，见 `.env.example`。
  - 验收实测：B 对 A 帖子先取消再点赞/收藏/评论，A 只收到 like/favorite/comment 各 1 条（重赞不重复）；强制未知 topic 在 `max_attempts=2` 时两次后进入 `dead` 且 `last_error` 正确；relay 无报错日志。
- 微信真实发送仍需配置可用的 `WECHAT_APP_ID/SECRET` 与模板 ID、用户 openid 后联调；未配置时按设计返回 `skipped` 并记录原因。

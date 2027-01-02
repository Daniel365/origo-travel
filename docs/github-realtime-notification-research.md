# 实时生成与通知：GitHub / 官方实践调研与落地记录

> 调研日期：2027-01-01
> 关联设计：[`circle-notifications.md`](./circle-notifications.md)、[`ai-generation-realtime.md`](./ai-generation-realtime.md)
> 目标：针对两份设计文档风险章节中的薄弱点，查 GitHub / 官方文档里成熟项目怎么做，并把能落地的部分直接落到代码。

## 1. 我们原来的风险点

| # | 模块 | 原风险 | 后果 |
|---|---|---|---|
| 1 | AI 生成 SSE | 客户端中途断开后只能看到失败，无法拿到已完成的行程 | 用户重试浪费 AI 额度、可能重复建行程 |
| 2 | Socket.IO 多实例 | 单机内存房间，多实例/长轮询需要 sticky session | 推送丢失或部署受限 |
| 3 | Socket.IO 断线 | 鉴权拒绝/服务端主动断开后客户端自动重连 | 死循环握手、无效流量 |
| 4 | 微信模板消息 | 无重试；43101 与真实失败混在一起告警 | 瞬时失败直接丢；日志噪音 |
| 5 | 微信 access_token | 并发下可能多次刷新，缓存靠单进程 | 打爆 token 接口、触发频率限制 |
| 6 | 通知落库 | 互动写入与通知写入非事务 | 极端并发下丢一条通知 |

## 2. 外部实践调研

### 2.1 Socket.IO 官方：交付语义、状态恢复、多节点

- **Delivery guarantees**（<https://socket.io/docs/v4/delivery-guarantees>）：Socket.IO 默认是 **at-most-once**；需要 at-least-once 时，官方示例是客户端在收到消息后回执，服务端持久化消息并在重连时按偏移重放、客户端按唯一 ID 去重。官方明确说「恢复不是自动的」，要自己做持久化。
- **Connection state recovery**（<https://socket.io/docs/v4/connection-state-recovery>）：开启 `connectionStateRecovery` 后，临时断线会恢复 `socket.id`、rooms、`data` 并重放错过的包；但官方兼容表写明 **Redis adapter 不支持（PUB/SUB 不能持久化包），Redis Streams adapter 才支持**；`skipMiddlewares` 还可能让被封禁用户绕过校验，需谨慎。
- **Using multiple nodes**（<https://socket.io/docs/v4/using-multiple-nodes>）：官方要求多节点时启用适配器（Redis adapter 等）；**如果客户端只用 WebSocket 传输（不开 polling），则不需要 sticky session**；开了 HTTP 长轮询才需要粘性会话。

**对我们的启示**：
1. 我们的生成任务本来就有服务端状态（行程、配额、进度事件），与其依赖 Socket.IO 的短期状态恢复，不如把「任务快照」做成权威状态源，客户端断线后通过 HTTP 查询恢复——这同时覆盖跨实例、刷新页面、切换前后台。
2. 服务端只开 `websocket`，可以去掉 sticky session 约束；Redis adapter 继续负责跨实例广播通知。
3. 不启用 `connectionStateRecovery`（与现有 Redis pub/sub adapter 不兼容，且会引入鉴权跳过风险）。

### 2.2 SSE 生产实践：sse-starlette

- 项目：<https://github.com/sysid/sse-starlette>
- 它的 README 把几个生产坑写在明面上：默认 **15s ping 保活**；客户端断开通过 `request.is_disconnected()` 感知；反向代理要关闭缓冲/调大读超时；并明确 SSE 是「单向、基于 HTTP 长连接」，断线重连与续传需要业务自己保证。

**对我们的启示**：Nest/Fastify 用 `reply.hijack()` 手写 SSE 没问题，但必须假设连接一定会断；关键不是把流做得多稳，而是**断开后业务结果可查、可续**。另外保活/代理缓冲属于部署项，本次用状态接口兜底，nginx 配置保留为部署清单项。

### 2.3 NestJS 官方生态：`@nestjs/outbox`

- 项目：<https://github.com/nestjs/outbox>
- 官方定位：**Transactional outbox**——消息与业务数据在同一数据库事务写入，提交后由 relay 发布，带**租约（leases）、重试、死信表**；inbox 负责消费端去重。支持 PostgreSQL，可对接 Prisma/Drizzle/TypeORM 等（`fromPrisma(pool)` 等适配器）。
- 这是「互动成功但通知丢了」「通知发了两次」这类问题在微服务里的标准答案：**先落库、再投递、可重试、可去重**。

**对我们的启示**：我们当前的 `dedupeKey` 唯一约束已经解决了「重复」，但「原子性」还没解决。完整引入 outbox 需要新表 + relay 进程/定时器，超出本次最小改动；但设计文档里应明确把它列为规模化后的演进方向，而不是假装现状已经 exactly-once。

### 2.4 微信生态：WxJava 的重试与 43101 处理

- 源码：<https://github.com/binarywang/WxJava/blob/develop/weixin-java-miniapp/src/main/java/cn/binarywang/wx/miniapp/api/impl/WxMaMsgServiceImpl.java>
- 关键实现：`sendSubscribeMsg` 统一 POST 后解析 `errcode`，非 0 抛 `WxErrorException`，由上层重试框架决定是否重试。
- 社区实践：WxJava 针对微信返回 `errcode=-1`（系统繁忙）增加了重试（commit `bf35797`，issue #1387 相关讨论）；同时微信文档/社区共识是 **43101（用户拒绝或取消订阅）不是系统错误，重试无意义**，应视为业务终态而不是告警故障。

**对我们的启示**：
- 瞬时错误（`-1`、网络异常、HTTP 429/5xx）→ 有限次指数退避重试（1s、2s），仍失败才记 `failed`。
- 43101 → 直接 `skipped`，降级为 debug 日志，不重试、不告警。
- token 失效（40001/42001）与业务错误分开：清缓存、强制刷新一次、重放一次，不并入普通重试循环，避免放大。
- 并发首次发送时对 `access_token` 获取做单飞（single-flight），防止缓存击穿打爆 `/cgi-bin/token`。

### 2.5 通知基础设施参考：Novu

- 项目：<https://github.com/novuhq/novu>
- 开源通知基础设施，核心抽象是 **workflow（触发→步骤→渠道 provider）+ subscriber preferences + 模板/i18n + 投递日志**；渠道（in-app / email / sms / push）通过 provider 插件化，偏好由订阅者维度统一管理。

**对我们的启示**：我们的方向（通知类型目录、三语模板、用户通知设置、站内 + 微信双通道）与 Novu 的模型一致；本次调研聚焦投递可靠性，不重做通知领域模型。

## 3. 已落地的改进

### 3.1 后端（`origo-travel-backend`）

| 文件 | 改动 |
|---|---|
| `apps/app/src/trips/generate-task.store.ts`（新增） | `GenerateTaskStore`：任务快照 `{taskId,userId,status,stage,progress,aiAssist,destination,tripId,code,message,updatedAt}`；优先写 Redis（`trips:generate:<taskId>`，TTL 3600s，经 `CacheService` 带 `tc:` 前缀），不可用时回退进程内 Map（上限 500）；`get` 校验 `userId` 归属，防止越权读任务 |
| `apps/app/src/trips/trips.controller.ts` | 生成流开始即落 `running` 快照，进度事件串行落库（不阻塞流写出），完成/失败落终态；新增 `GET /api/v1/trips/generate/status/:taskId`，返回 `GenerateTaskView`；任务不存在或不属于当前用户统一返回 `{taskId,status:'not_found'}` |
| `apps/app/src/app.module.ts` | 注册 `GenerateTaskStore` 为 provider |
| `apps/app/src/realtime/realtime.service.ts` | Socket.IO 传输改为 `['websocket']` 单传输，去 sticky session 依赖 |
| `apps/app/src/notification/wechat-template.service.ts` | 瞬时错误 1s/2s 退避重试最多 2 次；43101 归为 `skipped` 且不告警；40001/42001 单次刷新重放；`access_token` 获取单飞 + Redis/内存缓存 |

### 3.2 用户端（`origo-travel-app`）

| 文件 | 改动 |
|---|---|
| `src/utils/generateStream.ts` | 新增 `GenerateTaskState` 类型与 `fetchGenerateState()`，走统一 API base + Bearer token |
| `src/pages/index/index.vue` | SSE `NETWORK_ERROR`/`UNKNOWN` 断流后轮询 `generate/status/:taskId` 恢复进度与最终行程（1.5s 间隔、最长 120s）；用 `finishHandled` 防重复完成；Socket `connection:established` 时补拉一次状态；任务确认丢失才报错，避免原错误提示覆盖已恢复的结果 |
| `src/utils/socket.ts` | 新增 `stopReconnect()`：收到鉴权拒绝/服务端断开后不再自动重连，改由 App 初始化、登录、前后台切换显式重连，避免死循环握手 |

### 3.3 文档

- `docs/circle-notifications.md` §10：补充已落地的重试/43101/token 单飞/WS 传输改进，以及 outbox 后续建议。
- `docs/ai-generation-realtime.md` §8：补充任务快照 + 状态接口 + 断流恢复机制说明。

## 4. 验证证据

1. **构建与静态检查**
   - 后端 `pnpm exec nest build app` 退出码 0；改动文件 `eslint` 退出码 0。
   - App `pnpm type-check` 退出码 0；`index.vue` / `generateStream.ts` / `socket.ts` eslint 退出码 0。
2. **SSE 断流恢复实测（本地原生 PostgreSQL/Redis，非 Docker）**
   - 用真实用户 JWT 调用 `POST /api/v1/trips/generate/stream`（`taskId=recover1798764786`，请求「京都 3 天文化游」），`curl -m 2` 强制中断连接。
   - 立即轮询 `GET /api/v1/trips/generate/status/recover1798764786`，返回：
     `status=done, progress=100, stage=done, aiAssist=true, tripId=41cac8fd-db10-49e0-ac7b-3cd174573bc7`。
   - Redis 中可见 `tc:trips:generate:recover1798764786` 键；未带 token 请求状态接口返回 401；不存在的 `taskId` 返回 `{status:"not_found"}`。
   - 验证后已删除测试行程与 Redis 测试键。
3. **微信模板消息单元测试（mock `global.fetch`，真实 `WechatTemplateService` 编译产物）**
   - 瞬时错误：`errcode=-1` 连续 2 次后成功 → `sent`，消息请求 3 次、token 请求 1 次，耗时约 3.0s（1s+2s 退避）。
   - 未订阅：`43101` → `skipped`，仅 1 次消息请求，无重试、无 token 刷新，日志级别 DEBUG。
   - token 失效：首次 `40001` → 刷新 token 后重放成功（token 2 次、消息 2 次）。
   - 并发单飞：5 个并发 `send` 共享 1 次 token 请求，5 条消息全部 `sent`。

## 5. 未做与后续建议

- **通知事务性**：**已落地自研轻量 outbox**（表 `notification_outbox` + 同事务入队 + `SKIP LOCKED` 租约 relay + 指数退避 + 死信；详见 `docs/circle-notifications.md` §10）。未引入 `@nestjs/outbox` 依赖本身。
- **SSE 心跳**：本次依赖任务进度事件 + 状态接口兜底，未额外加固定 ping；生产 nginx 需 `proxy_buffering off`、`proxy_read_timeout` 大于生成时长。
- **Socket.IO 状态恢复**：明确不启用 `connectionStateRecovery`；若未来换成 Redis Streams adapter 再评估。
- **微信真实联调**：真实模板字段/订阅授权仍需公众平台配置后联调，本次仅验证逻辑分支；任何环境变量缺失继续如实 `skipped/failed`。

## 6. 参考链接

- Socket.IO Delivery guarantees: <https://socket.io/docs/v4/delivery-guarantees>
- Socket.IO Connection state recovery: <https://socket.io/docs/v4/connection-state-recovery>
- Socket.IO Using multiple nodes: <https://socket.io/docs/v4/using-multiple-nodes>
- sse-starlette: <https://github.com/sysid/sse-starlette>
- @nestjs/outbox: <https://github.com/nestjs/outbox>
- WxJava `WxMaMsgServiceImpl`: <https://github.com/binarywang/WxJava/blob/develop/weixin-java-miniapp/src/main/java/cn/binarywang/wx/miniapp/api/impl/WxMaMsgServiceImpl.java>
- Novu: <https://github.com/novuhq/novu>

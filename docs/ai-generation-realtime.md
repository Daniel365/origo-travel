# AI 生成实时化：SSE 进度流 + Socket.IO 任务事件

> 状态：已定稿，按本文实施。前置：`circle-notifications.md` §7 的 `RealtimeModule` / Socket.IO 网关（同一实例、同一连接）。
> 范围：origo-travel-backend（`apps/app`）、origo-travel-agent（核对能力边界即可）、origo-travel-app（H5 首页）。

## 1. 现状与问题

- 首页 `pages/index/index.vue` 点「生成行程」→ `Apis.trips.generate`（`POST /api/v1/trips/generate`），后端同步等待 Agent（最长 `AGENT_TIMEOUT_MS`，默认 90s），前端只有一个 loading；用户不知道卡在哪一步，也不知道是命中知识库还是 AI 在补。
- 后端 `TripsService.generate()` 已具备：目的地匹配（未收录 → `ai-generic` 交给 Agent 的 LLM 生成）、配额、Agent 调用、校验、保存。Agent 侧 `PlanService` 对未收录目的地走 AI 生成分支。
- 缺的是：**过程可见**（分段进度）、**系统缺数据时 AI 辅助的显式标识**、**生成任务完成后的跨端通知**。

## 2. 目标

1. 生成过程以 **SSE**（`text/event-stream`）流式返回真实阶段进度，前端展示阶段文案与百分比；最终事件带完整行程。
2. 明确 `aiAssist`：目的地不在系统知识库（`ai-generic`）时为 `true`，前端展示「系统暂未收录，AI 正在为你辅助生成…」；命中知识库为 `false`。
3. 每个任务带 `taskId`；同一用户的 Socket.IO 连接收到 `ai:generate:*` 事件（多标签页/多端同步、通知中心可扩展）。
4. 原同步 `POST /trips/generate` 保持兼容（小程序/App 等不支持流式读取的端继续用）。
5. 不改变配额、校验、保存、失败回滚逻辑；不伪造阶段——每个阶段事件必须在真实步骤发生时发出。

## 3. 阶段定义

| stage | progress | 触发时机 | 额外字段 |
|---|---|---|---|
| `parsing` | 8 | 入口：参数校验通过、开始配额/目的地匹配前 | — |
| `kb_match` | 22 | 目的地匹配完成 | `aiAssist:boolean`, `destination:{code,name}` |
| `ai_generating` | 45 | `aiAssist===true`，调用 Agent（AI 辅助生成）期间 | `aiAssist:true` |
| `assembling` | 50 | `aiAssist===false`，调用 Agent（知识库编排）期间 | `aiAssist:false` |
| `validating` | 80 | Agent 返回、校验通过后、保存前 | — |
| `saving` | 92 | 开始落库（trip + 用量日志） | — |
| `done` | 100 | 保存完成 | 走 `result` 事件 |

> 阶段是真实里程碑，没有定时器推进。耗时长的阶段（`ai_generating`/`assembling`）保持当前百分比直到下一步发生。若 Agent 返回不支持目的地错误等，发 `error` 事件后结束。

## 4. 接口契约

### 4.1 `POST /api/v1/trips/generate/stream`（新增，需登录）

- 请求体：与 `GenerateDto` 相同，额外可选 `taskId?: string`（uuid 或 ≤64 位 `[A-Za-z0-9_-]`；缺省服务端生成）。
- 请求头：`Authorization: Bearer <token>`（普通鉴权，不用 EventSource，故无 query token 问题；也不存在浏览器自动重连导致重复生成）。
- 响应头：`200`，`Content-Type: text/event-stream; charset=utf-8`，`Cache-Control: no-cache, no-transform`，`Connection: keep-alive`，`X-Accel-Buffering: no`。
- 事件格式（每条 `event:` + `data:` + 空行，`data` 为单行 JSON）：
  - `event: progress` → `{taskId, stage, progress, aiAssist?, destination?, message?}`
  - `event: result` → `{taskId, trip: TripView, aiAssist}`
  - `event: error` → `{taskId, code, message}`（`code` 用现有 ErrorCode 字符串，如 `TRIP_DESTINATION_UNSUPPORTED`、`TRIP_QUOTA_EXCEEDED`）
- 心跳：每 15s 写 `: ping\n\n`；结果/错误写出后 `end()`。
- 早于任何阶段就失败（如配额不足）也先发 `error` 事件再结束；HTTP 状态保持 200（流已建立后无法改状态码）。参数 DTO 校验失败仍由 Nest 返回 400 JSON（流未建立）。
- 校验失败后可读最后一条 `error`，前端弹 toast 并恢复按钮。
- 路由需放在 `GET /trips/:id` 之类动态段之前不会冲突（方法路径为 `generate/stream`，与现有 `@Post('generate')` 并列；确认现有 controller 路径写法）。
- 鉴权：`@CurrentUser()`，正常 `ActiveUserGuard`。

### 4.2 Socket.IO 任务事件（复用 §7 `RealtimeService.emitToUser`）

- `ai:generate:progress` → `{taskId, stage, progress, aiAssist?, destination?, message?}`（与 SSE `progress` 同 payload，双写）
- `ai:generate:done` → `{taskId, tripId, aiAssist}`（SSE 写 `result` 同时发）
- `ai:generate:error` → `{taskId, code, message}`
- 仅发给发起用户 room `user:{principal.id}`。`RealtimeService` 未就绪时 no-op。

### 4.3 原同步接口（保持）

`POST /trips/generate` 行为不变，内部复用同一 `generateCore({ dto, userId, onProgress?, taskId? })`；无 `onProgress` 时零额外开销。

## 5. 后端实现要点（`apps/app/src/trips`）

1. `TripsService`：抽出 `generate` 主体，增加可选 `onProgress?: (e: GenProgress) => void` 与 `taskId?: string` 参数（可用 options 对象，保持原调用处只改 service 内部）。在真实节点调用 `this.progress(onProgress, {...})`。`aiAssist` 以目的地匹配结果 `code === 'ai-generic'` 判断；`kb_match` 事件的 `destination` 取 `{code, name}`。
   - 配额检查发生在 `parsing` 之后、`kb_match` 之前；配额不足直接抛错 → 流式层捕获发 `error`。
   - 现有 `generate` 内若已向 agent 请求之前落配额/生成日志，保持原顺序与失败回滚不变。
2. `TripsController`：新增 `@Post('generate/stream')`，注入 `@Res() reply: FastifyReply`；先写头（`reply.hijack()` 后用 `reply.raw.writeHead(200, headers)`，或 `reply.raw.writeHead` 前 `reply.hijack()`，按 Fastify 实际行为实现），心跳定时器，`try { await service.generate({...dto, onProgress}) → write result + socket done } catch (err) { write error event } finally { clearInterval; reply.raw.end() }`。请求体仍走全局 ValidationPipe（DTO 校验发生在 handler 前）。`ClientDisconnected`：若 `reply.raw.writableEnded`/destroyed 则停止写入但不要抛错。
   - `CodedError` 取 code：`err instanceof CodedError ? err.code : ErrorCode.COMMON_INTERNAL_ERROR`（按 core 实际 ErrorCode 键名核对）；`message` 取 `err.message`。
   - 生成中客户端断开：继续完成并落库（避免浪费已调用 AI 的配额），只是不再写 SSE。
3. 进度类型 `GenProgress`、`GenStage` 定义在 `trips` 目录的 `generate-progress.ts`（导出给 realtime 无关）。
4. `taskId`：controller 入口生成 `crypto.randomUUID()`（Node `node:crypto`）若请求未带；校验格式。
5. 不改 Agent 协议；`ai-generic` 路径已有。若发现 `matchDestination` 对未收录目的地不返回 `code:'ai-generic'`，以实际实现为准并在 `aiAssist` 判定处写注释（以“是否命中真实知识库目的地”为语义）。

## 6. App 端（H5 流式，其他端回退）

- 新增 `src/subTrip/composables/useGenerateStream.ts`（或 `src/utils/generateStream.ts` + composable）：
  - `streamGenerate({ payload, token, taskId?, onProgress, signal })`：H5 用 `fetch(baseURL + '/trips/generate/stream', {method:'POST', headers:{Authorization,Content-Type:'application/json'}, body, signal})`，`baseURL` 取 `import.meta.env.VITE_H5_API_BASE_URL || '/api/v1'`；读取 `response.body.getReader()`，`TextDecoder('utf-8', {stream:true})` 解码，按 `\n\n` 切事件块（兼容 `\r\n`），解析 `event:`/多行 `data:`，逐个回调 `onProgress`；`result` resolve `{trip, aiAssist, taskId}`；`error` reject 带 `code,message`；HTTP 非 200 尝试解析 JSON 信封错误。
  - 非 H5（`#ifndef H5` 条件编译）直接回退调用现有 `Apis.trips.generate`（通过回调上报 `parsing` 8 → `assembling` 50 → `done` 100 的保守阶段可省略，直接等结果），接口签名一致。
- 首页 `pages/index/index.vue`：生成时创建 `AbortController`，调用 `streamGenerate`（传入 `taskId = crypto.randomUUID?.() || random`）；维护 `genProgress`（`percent`, `stage`, `aiAssist`）；把原来的生成中提示替换为阶段文案 + `wd-progress`（Wot 组件，先 `wot info wd-progress` 核对 API）与百分比；阶段文案映射 `home.genParsing/genMatching/genAiAssist/genAssembling/genValidating/genSaving/genDone`（三语言键已预置）。`aiAssist` 为 true 且阶段进入 `ai_generating` 时显示 `home.genAiAssist`；`kb_match` 阶段显示 `home.genMatching`。成功 `router.push({name:'tripDetail',params:{id:trip.id}})`；失败 `toast.error` 取后端 message / 本地化兜底；`finally` 复位 loading/progress；页面 `onUnload`/组件卸载 `abort()`。若用户重复点击，防重入。
- Socket 联动（可选加分，若 `@/utils/socket` 已存在）：`connectSocket()` 后监听 `ai:generate:progress`（同 taskId 更新进度）、`ai:generate:done`（非本页发起时刷新最近行程）、`ai:generate:error`。用 `onSocketEvent` 并保存取消函数，卸载时全部取消。若 socket 模块尚未就绪，可延后到集成阶段再接入，不阻塞 SSE 主链路。
- 不修改 `src/locales`、不改 `apiDefinitions.ts`（流式用 fetch，不走 alova）。

## 7. 验收

1. `curl -N -X POST http://127.0.0.1:3001/api/v1/trips/generate/stream -H "Authorization: Bearer $TA" -H 'Content-Type: application/json' -d '{"query":"冰岛 7天","startDate":"2027-03-01","prefs":{"group":"couple","pace":"normal","level":"mid","interests":[]}}'` → 依次收到 `progress`（parsing→kb_match[aiAssist:true]→ai_generating→validating→saving）与 `result`（带 trip 与 aiAssist:true）。
2. 命中知识库（如「马来西亚 5天」）→ `kb_match.aiAssist:false`，阶段为 `assembling`，无 `ai_generating`。
3. 无 token → 401 JSON；配额不足 → 仍为 200 流，收到 `error` 事件后可读 code；非法 DTO → 400。
4. 首页输入未收录目的地：按钮区展示阶段文案与进度条，`ai_assist` 阶段显示 AI 辅助文案，最终跳转行程详情；生成中离开页面不会继续占用按钮状态。
5. Socket.IO 连接用户能同时收到 `ai:generate:progress/done`；未连接或 Redis 未配置不影响 SSE。
6. `pnpm type-check`、后端 `nest build app`、改动文件 eslint 通过；首页在 5174 H5 实测通过。

## 8. 风险

- Fastify 下 SSE 需 `reply.hijack()` 后直接操作 `reply.raw`，否则 Nest 仍会尝试序列化返回值；务必手动 `writeHead` 并 `end`。
- 反向代理（Vite dev / nginx）可能缓冲 SSE：已在响应头声明 `X-Accel-Buffering: no`，Vite 代理默认不缓冲；生产 nginx 需 `proxy_buffering off`（写入部署文档即可，本次不改 nginx）。
- 客户端中途断开仍会完成生成，配额与数据保持一致；不要因写流失败而回滚已完成的行程。
- **【调研后已落地】** SSE 断开不再只能靠前端猜：后端把任务快照写入 `GenerateTaskStore`（Redis，TTL 1h，失败回退进程内 Map，按 userId 校验归属），新增 `GET /api/v1/trips/generate/status/:taskId`。App 在 `NETWORK_ERROR`/`UNKNOWN` 断开时轮询该接口恢复进度与最终 `tripId`，最多 2 分钟；Socket.IO `connection:established` 时也会补拉一次状态。
- **【调研后已落地】** Socket.IO 只保留 `websocket` 传输，避免多实例下长轮询需要 sticky session；未启用 Socket.IO 内置 connection state recovery（其与 Redis pub/sub adapter 不兼容），改用「服务端任务状态 + HTTP 轮询」实现跨实例、跨断线的可靠恢复。
- **【仍建议后续】** 如需跨进程水平的 SSE 广播或推送补偿，可继续参考 `@nestjs/outbox` 或独立心跳事件；当前 Vite 代理下实测断流可恢复，生产 nginx 仍需 `proxy_buffering off` 与足够的 `proxy_read_timeout`。参考 `docs/github-realtime-notification-research.md`。

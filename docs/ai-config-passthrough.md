# AI 配置从 backend 透传到 origo-travel-agent · 技术实现文档

> 状态：定版，按本文实施。日期：2027-01-01。
> 前置：`docs/system-config-and-email-verification.md`（`system_config` 配置中心，另一会话落地）。
> 范围：`origo-travel-backend`（`libs/middleground`、`apps/app`）、`origo-travel-agent`（`app/services/plan`、`app/models`、`app/api`）。

## 1. 现状诊断：链路没通

| 环节 | 现状 | 结论 |
|---|---|---|
| 配置存储 | `system_config` 正在落地（`email_config` / `email_verification`），尚无 AI 配置项 | 缺 `ai_config` 种子与归一化 |
| 后端读取 | backend 只有 `AGENT_BASE_URL` / `AGENT_API_KEY` / `AGENT_TIMEOUT_MS` 三个环境变量；不读任何 AI 配置 | 缺 |
| 后端 → Agent | `AgentClient.generate` 请求体只有 `{query, startDate, prefs, destination}`，不携带任何模型配置 | 缺 |
| Agent 侧 | `app/config.py` 启动时从 `.env` 读 `AI_PROVIDER/AI_API_KEY/AI_API_BASE/AI_MODEL/AI_TIMEOUT`，`main.py` 启动时 `ProviderFactory.create()` 造一个单例 provider 挂在 `app.state.plan_service` | 配置写死进程环境，改 key 要重启，且多套配置无法共存 |
| 管理端 | system-config 页在另一会话落地中（通用 JSON 编辑） | AI 配置可先用通用表单维护 |

结论：**从「后台配置」到「Agent 实际调用 LLM」的链路目前断在 backend 与 agent 之间**。本文把断点接上。

## 2. 目标与范围（P0）

1. `system_config` 新增配置项 `ai_config`（type=json）。
2. backend 新增 `AiConfigService`：读 `ai_config` → 白名单归一化 → 产出可下发的 `AgentAiConfig`。
3. `AgentClient.generate` 把它放进**签名请求体**的 `aiConfig` 字段透传给 agent；不落日志、不进 URL。
4. agent 收到 `aiConfig` 时按它构造本次调用的 provider（每次请求独立，用完关闭）；未收到时沿用现有 env 行为（兼容旧部署）。
5. 错误语义清晰：provider 配错 / 缺 key 时返回明确错误码，不静默降级成 mock。
6. 配置改完即时生效：下一次生成请求就使用新配置，无需重启 backend / agent。

非目标（P1 另起）：
- 管理端 `ai_config` 结构化表单与「测试连接」按钮（先用通用 JSON 表单）。
- 审核（audit）接入 LLM（当前是规则引擎，不消费 AI 配置）。
- 多模型路由（plan/audit 各自一套配置）。

## 3. 配置模型：`system_config.ai_config`

`key = ai_config`，`type = json`，`status = 1` 才生效。`value` 为 JSON 对象（整段由 `system_config` 的 AES-256-GCM transformer 加密落库）：

```json
{
  "provider": "openai",
  "api_key": "sk-xxxxxxxx",
  "api_base": "https://api.deepseek.com/v1",
  "model": "deepseek-chat",
  "timeout": 60,
  "temperature": 0.4
}
```

| 字段 | 类型 | 必填 | 默认 | 约束 |
|---|---|---|---|---|
| `provider` | string | 是 | `mock` | `openai`（任意 OpenAI 兼容 `/chat/completions`）或 `mock` |
| `api_key` | string | `openai` 时必填 | `""` | 去首尾空白；只存密文；后台列表/详情掩码 |
| `api_base` | string | 否 | `https://api.openai.com/v1` | `http(s)://` 开头；去尾部 `/` |
| `model` | string | 否 | `gpt-4o-mini` | 非空 |
| `timeout` | number | 否 | `60` | 5–600 秒（整数） |
| `temperature` | number | 否 | `0.4` | 0–2 |

归一化规则（`normalizeAiConfig`）：
- 只取白名单字段；缺省/类型非法 → 用默认值；`provider` 不在白名单 → 视为配置无效。
- 配置行不存在、`status !== 1`、或 `provider` 非法 → `AiConfigService.resolveForRequest()` 返回 `null`（走 agent 自身 env 的旧路径）。
- `provider === 'openai'` 且 `api_key` 为空 → 抛 `TRIP_AI_NOT_CONFIGURED`（503），**不**静默退回 mock。

## 4. 链路总览

```
管理端 system-config 页
   └─ PUT /api/v1/system-config/update/:id   (已有，另一会话)
        └─ system_config.value 加密落库（key=ai_config）
                 │  每次生成请求实时读（单行索引查询，无缓存 → 改完即生效）
                 ▼
TripsService.generate → AgentClient.generate
   ├─ AiConfigService.resolveForRequest() → AgentAiConfig | null
   ├─ 请求体 = { query, startDate, prefs, destination, aiConfig? }
   ├─ BackendSigner: HMAC-SHA256(method, path, timestamp, nonce, sha256(body))  ← body 含 aiConfig，被签名覆盖
   └─ POST {AGENT_BASE_URL}/api/v1/plan/generate
                 │
                 ▼
agent PlanService.generate
   ├─ request.aiConfig 有值 → ProviderFactory.create(settings, ai_config)（本次请求独立实例）
   │      provider=openai → OpenAiProvider(api_key, api_base, model, timeout, temperature)
   │      provider=mock   → MockProvider
   └─ request.aiConfig 为空 → 复用启动时的 provider（env 旧行为）
                 │
                 ▼
PlanResult.provider / PlanResult.model → 写入 ai_generation_log（provider/model 已存在）
```

## 5. 后端实现

### 5.1 新增 `libs/middleground/src/ai/`

- `aiConfig.ts`
  - `AI_CONFIG_KEY = 'ai_config'`
  - `AI_CONFIG_DEFAULTS`：上表默认值
  - `AgentAiConfig` 接口（下发线格式，camelCase）：`{ provider, apiKey, apiBase, model, timeout, temperature }`
  - `normalizeAiConfig(raw: unknown): AgentAiConfig | null`：白名单归一化；`provider` 非法返回 `null`
- `aiConfig.service.ts`
  - `@Injectable() class AiConfigService`，`@InjectRepository(SystemConfig)`
  - `resolveForRequest(): Promise<AgentAiConfig | null>`
    - `findOne({ where: { key: 'ai_config', status: SystemConfigStatus.enabled } })`
    - 无行 → `null`；`getValue()` 非对象 → `null`；`normalizeAiConfig` → `null` 时记 warn（不含 value）
    - `provider==='openai' && !apiKey` → `throw new CodedError({ code: ErrorCode.TRIP_AI_NOT_CONFIGURED })`
    - 成功返回完整 `AgentAiConfig`
  - 明文 key **只**出现在返回对象里；任何日志只打 `provider` / `apiBase` / `model`，绝不打 `apiKey`。
- `@travel/middleground` index 导出上述两项。

> 注：`SystemConfig` 实体与 `TypeOrmModule.forFeature([SystemConfig])` 注册由 `system-config` 那笔改动落地；若其未注册到 `apps/app`，本改动同步补上。

### 5.2 `AgentClient`（`libs/middleground/src/agent/agentClient.ts`）

- `AgentGenerateRequest` 增 `aiConfig?: AgentAiConfig`。
- `generate()` 签名体不变（`JSON.stringify(request)` 已含 `aiConfig`，签名覆盖）。
- `unwrap()` 增一条映射：`status === 400 && payload.code === 'PLAN_AI_CONFIG_INVALID'` → `TRIP_AI_NOT_CONFIGURED`。
- 其余错误映射不变。

### 5.3 `TripsService`（`apps/app/src/trips/trips.service.ts`）

- 注入 `AiConfigService`。
- `requestPlan()` 先 `const aiConfig = await this.aiConfig.resolveForRequest()`，再拼进 `agent.generate({ request: { ..., ...(aiConfig ? { aiConfig } : {}) } })`。
- 仅 `generate` 路径消费；audit 不受影响。

### 5.4 错误码（`libs/core/src/errorCodes.ts`）

| Code | HTTP | 场景 |
|---|---|---|
| `TRIP_AI_NOT_CONFIGURED` | 503 | `ai_config.provider=openai` 但缺 `api_key`；或 agent 回报 `PLAN_AI_CONFIG_INVALID` |

### 5.5 种子与示例（`scripts/dbInit.ts`）

- 非 production 幂等 seed `ai_config`：默认 `provider: "mock"`（本地不配真 key 也能跑通全链路）。已存在不覆盖。
- `.env.example` 不加任何真实 key。

## 6. Agent 实现

### 6.1 `app/models/schemas.py`

```python
class AiConfig(CamelModel):
    provider: str = Field(min_length=1, max_length=32)
    api_key: Optional[str] = Field(default=None, max_length=512)
    api_base: Optional[str] = Field(default=None, max_length=512)
    model: Optional[str] = Field(default=None, max_length=128)
    timeout: Optional[float] = Field(default=None, ge=5, le=600)
    temperature: Optional[float] = Field(default=None, ge=0, le=2)

class PlanRequest(CamelModel):
    ...
    ai_config: Optional[AiConfig] = None   # 线上字段 aiConfig
```

### 6.2 `app/config.py` + `app/constants.py`

- `ErrorCode` 增 `PLAN_AI_CONFIG_INVALID = "PLAN_AI_CONFIG_INVALID"`。

### 6.3 `app/services/plan/registry.py`

- `ProviderFactory.create(settings, ai_config: Optional[AiConfig] = None)`：
  - 无 `ai_config` → 旧逻辑（env）。
  - 有 `ai_config`：`effective = settings.model_copy(update={...})`，把非空值覆盖到 `ai_provider / ai_api_key / ai_api_base / ai_model / ai_timeout / ai_temperature`；`provider` 未知 → `AppError(PLAN_AI_CONFIG_INVALID, 400)`；`provider=openai` 且无 key → 同样 `PLAN_AI_CONFIG_INVALID`；`api_base` 非 `http(s)://` → 同样。
  - 然后 `provider_cls.from_settings(settings=effective)`，各 provider 不感知配置来源。
- `settings` 作为默认值来源：缺省字段回落到 agent 自身 env 配置。

### 6.4 `app/services/plan/plan_service.py`

- `PlanService.__init__(provider, parser, validator, factory=provider_factory, settings=settings)`（保留原位置参数，测试不破）。
- `generate()`：
  - `request.ai_config` 有值 → `provider = self.factory.create(settings=self.settings, ai_config=request.ai_config)`，`finally: await provider.close()`；
  - 否则用启动时注入的 `self.provider`。
  - `PlanResult.provider/model` 取本次实际使用的 provider。
- 启动期 provider 保留（env 旧路径与测试兼容），`lifespan` 关闭逻辑不变。

### 6.5 安全

- agent 不打印 `api_key`、不持久化；`complete()` 现有日志只打状态码/异常类型。
- 请求体走 HMAC 签名（`require_backend_signature` 覆盖 body），篡改 `aiConfig` 会 401。

## 7. 协议契约（wire）

`POST /api/v1/plan/generate` 请求体新增可选 `aiConfig`：

```json
{
  "query": "7天马来西亚",
  "startDate": "2027-02-01",
  "prefs": { "group": "couple", "pace": "normal", "level": "mid", "interests": [] },
  "destination": { "code": "malaysia", "name": "马来西亚", "keywords": [], "regionGroups": [], "geoRule": "", "rainyMonths": [] },
  "aiConfig": {
    "provider": "openai",
    "apiKey": "sk-...",
    "apiBase": "https://api.deepseek.com/v1",
    "model": "deepseek-chat",
    "timeout": 60,
    "temperature": 0.4
  }
}
```

已知错误码：

| 场景 | agent HTTP/code | backend 对外 code |
|---|---|---|
| 未知 provider / openai 缺 key / apiBase 非法 | 400 `PLAN_AI_CONFIG_INVALID` | 503 `TRIP_AI_NOT_CONFIGURED` |
| LLM 输出两次都不合格 | 502 `PLAN_LLM_INVALID_OUTPUT` | 502 `TRIP_AGENT_INVALID_RESPONSE`（现状保持） |
| 上游超时 / 非 2xx / 网络错 | 500 `PLAN_GENERATION_FAILED` | 502 `TRIP_AGENT_UNAVAILABLE` |

## 8. 兼容与迁移

- `ai_config` 不存在或禁用 → backend 不传 `aiConfig` → agent 完全按 env 行为（现网零影响）。
- 切到后台配置：在 system-config 页新建/编辑 `ai_config` → 下一次生成即生效；agent / backend 均无需重启。
- 本地默认 seed 为 `mock`，无真实 key 也能验证透传（agent 日志/`PlanResult.provider` 显示 mock）。
- 生产：必须 `provider=openai` + 有效 `api_key`；若填了 openai 没填 key，生成接口明确报 `TRIP_AI_NOT_CONFIGURED`，不伪装成功。

## 9. 验收清单

1. `origo-travel-agent`：`pnpm test`（或 `node scripts/runPy.mjs --env ENVIRONMENT=test -m unittest discover -s tests -t .`）全绿；新增用例：
   - 请求带 `aiConfig{provider:mock}` → 200，`provider=mock`；
   - 请求带 `aiConfig{provider:openai, apiKey, apiBase, model}` → 走 mock transport 的上游且 Authorization/模型名来自请求体而非 env；
   - 请求带 `aiConfig{provider:nope}` → 400 `PLAN_AI_CONFIG_INVALID`；
   - 请求带 `aiConfig{provider:openai}` 无 key → 400 `PLAN_AI_CONFIG_INVALID`；
   - 请求不带 `aiConfig` → 仍走启动 provider（旧行为）。
2. `origo-travel-backend`：`pnpm build:libs && pnpm build`、`pnpm lint`（只跑改动文件相关）通过；新增单测覆盖 `normalizeAiConfig`（默认值、白名单、非法 provider、openai 缺 key 抛码）。
3. 本地起 `backend:app` + `agent:api`：把 `ai_config` 设为 `provider=mock` → 生成行程成功、日志 `provider=mock`；改 `provider=openai` 但留空 key → 503 `TRIP_AI_NOT_CONFIGURED`；恢复 mock 立即又能生成（验证即时生效、无重启）。
4. 若配置了真实 key：日志 `provider=openai model=<配置的模型>`，`ai_generation_log` 记录一致。

## 10. 落地记录（2027-01-01，本地 development 实测）

### 10.1 实际落地与第 5/6 节描述的差异

- **Agent（`origo-travel-agent`）**：`ProviderFactory.create(*, settings, ai_config=None)` 不重建 Settings，而是对现有 settings 做 `model_copy(update=...)` 覆盖 `api_key/api_base/model/timeout/temperature`；`PlanService` 新增可注入的 `factory` 参数供测试替身使用。`aiConfig` 缺省/null → 维持启动 provider；非法结构、未知 provider、openai 缺 key、`apiBase` 非 http(s) → `PlanAiConfigInvalidError` → 400 `PLAN_AI_CONFIG_INVALID`。错误文本不回显 key。
- **Backend**：`AiConfigService.resolveForRequest()` 注入 `SystemConfigService.getConfig({ key: 'ai_config' })`，走 Redis 缓存 `system-config:ai_config`（TTL 300s，console 写入后 `invalidate`，因此改完下一次生成即生效、无需重启）。`ai_config` 不存在 / 值为空 / schema 非法 → 返回 `null`，请求体不带 `aiConfig`（agent 按 env 旧行为）；`provider=openai` 且 `apiKey` 为空 → 抛 `TRIP_AI_NOT_CONFIGURED`(503)，日志只记 `ai_config provider=openai but api_key is empty`；`provider=mock` 时不下发 `apiKey`。`AgentClient` 对 agent 的 `400 + code=PLAN_AI_CONFIG_INVALID` 记 warn 并映射为 `TRIP_AI_NOT_CONFIGURED`；其余 5xx/网络错误维持 `TRIP_AGENT_UNAVAILABLE`(502)。
- **存储与掩码**：`system_config.value` 用字段加密 transformer 入库（AES-256-GCM，信封 `v1:<iv>:<tag>:<ciphertext>`，密钥 `sha256(FIELD_CRYPTO_MASTER_KEY || JWT_SECRET)`）。console 读接口按字段名正则（`pass|secret|token|api_key|access_key`）把 `api_key` 掩码为 `******`；写走 `PUT /api/v1/system-config/update/:id`，body `{ value: "<整段 JSON 字符串>" }`；`reveal-secret/:id` 为独立端点。
- **种子**：`ai_config` 已存在则跳过，不覆盖已有配置；默认值 `{provider:'mock', api_key:'', api_base:'https://api.openai.com/v1', model:'gpt-4o-mini', timeout:60, temperature:0.4}`。

### 10.2 落地过程中修掉的环境问题（重要）

1. **密文信封格式漂移**：system_config 基础设施在并行开发中把信封从 `v1::<iv>:<tag>:<data>`（多一个冒号）收紧为 `v1:<iv>:<tag>:<data>`。旧 dist 种下的 `ai_config` 行仍是旧 5 段格式，新代码读取时抛 `Invalid encrypted field envelope`，表现为 console `system-config/list|details|update` 全部 500。已把本地 `ai_config` 行重加密为新 4 段格式（明文未变）。注意 `db:init` 对已存在的 `ai_config` 直接 skip，**不会**自动修复旧格式行——其他环境如曾有旧格式行，需要删除后重新 seed 或写一次性重加密。建议后续在 `decryptField` 兼容旧信封。
2. **本地 console 管理员口令**：`console_user.admin` 的 `password_hash` 与 `.env.development` 的 `CONSOLE_SEED_ADMIN_PASSWORD` 不一致（seed 因 `admin` 已存在而跳过），已按 env 值重设本地 hash（bcrypt）。
3. **测试期额度**：免费用户每日生成额度（3 次）记在 Redis `tc:quota:gen:<userId>:<YYYY-MM-DD>`，实际上限由 `MembershipPlanService.dailyLimitFor` 读会员套餐配置（DB）优先、env 兜底。联调时清过一次该计数器；曾临时用 `FREE_DAILY_GENERATE_LIMIT=50` 启动 app，后已按原始 `.env.development` 重启恢复。
4. 改动涉及 `libs/middleground/dist` 与 `dist/apps/*` 产物，切换代码版本后必须重启对应 node 进程，否则内存里仍是旧 `fieldCrypto`/旧 `aiConfig`。

### 10.3 验证证据

- 单测：backend jest 2 suites / 19 tests passed（`aiConfig.spec.ts` 12 例 + 既有 agentClient 7 例）；agent `unittest` 88 tests OK（含 `tests/test_ai_config_passthrough.py` 15 例）。
- 构建：`nest build app`、`nest build console` 均成功；`pnpm run db:init` 成功 seed `ai_config (provider=mock)`。
- 端到端（真实链路 `3000 console → PostgreSQL/Redis → 3001 app → 3100 agent`，驱动脚本放在 `/tmp/ai-e2e/e2e.mjs`，不入仓）：

| 步骤 | ai_config | `/api/v1/trips/generate` 结果 | 证据 |
|---|---|---|---|
| 1 基线 | provider=mock | **200**，title「马来西亚 3 天」 | agent 日志 `provider=mock model=mock-malaysia-v1`；`ai_generation_log` 记 mock / success |
| 2 缺 key | provider=openai, api_key="" | **503 TRIP_AI_NOT_CONFIGURED** | backend WARN `ai_config provider=openai but api_key is empty`；agent 未收到请求；log 行 error_code=TRIP_AI_NOT_CONFIGURED |
| 3 假 key + 不可达 base | provider=openai, api_key=sk-e2e-fake-0001, api_base=http://127.0.0.1:9/v1, timeout=8 | **502 TRIP_AGENT_UNAVAILABLE**（耗时 2842ms） | agent 日志 `[OpenAiProvider] upstream status 502`，证明 agent 确实按请求体配置走了 openai 分支而未落回 env/mock；log 行 error_code=TRIP_AGENT_UNAVAILABLE |
| 3' 掩码 | 同上 | console details 返回 `"api_key":"******"` | 明文 key 不出管理端接口 |
| 4 恢复 | provider=mock | **200**（立即生效，无需重启） | agent 日志回到 `provider=mock` |
| 5 落库 | provider=mock | `system_config.ai_config.value` 为 `v1:<iv>:<tag>:<ciphertext>` 密文 | 不含明文 `openai` / `sk-e2e` |

### 10.4 未覆盖 / 后续

- 未用**真实** OpenAI 兼容 key 跑通 200 行程（本地无真实凭据）；协议正确性由 agent 单测的 mock transport（断言 Authorization 头、model、base_url 来自请求体）覆盖。
- 管理端目前是 JSON 文本 + 掩码展示，尚无不含结构化表单与「测试连接」按钮（P1，见第 2 节非目标）。
- 建议 `decryptField` 增加旧 `v1::` 信封兼容，避免多实例滚动发布期间读到旧格式密文直接 500。

# 圈子内容自动审核技术方案

> 参考 `shen-quan-pro` 的 `userProfileAudit`（用户资料审核）三态审核模型，为 OrigoTravel 圈子帖子与评论增加「机审优先、人工兜底」的自动审核能力。
>
> 本文是实施契约：字段、接口、状态机、失败语义以本文为准。

## 1. 背景与目标

圈子目前发帖、评论即写即展示，没有任何内容风控。需要：

1. 用户发布帖子 / 评论时自动判定，**直接通过**的立即展示，**明确违规**的直接拦截并告知原因，**拿不准**的进入待人工审核，不对外展示。
2. 判定引擎放在无状态的 `origo-travel-agent`（不碰数据库），编排与状态落库全部在 `origo-travel-backend`，与 shen-quan「判定与编排分离」保持一致。
3. 判定不可用时**宁可转人工，绝不自动放行**（fail-closed）。
4. 运营后台可在圈子管理里查看待审 / 已拒绝内容，并人工通过或拒绝。
5. 用户端发布页、评论框根据审核结果显示不同提示，而不是一律提示成功。

### 非目标（本期不做）

- 图片 OCR / 图片内容识别（当前只看文本：标题、正文、话题、评论正文）。
- 词表的运营后台 CRUD 与热更新推送（本期词表随 Agent 部署，文件内版本号；预留 `POST /api/v1/audit/reload` 便于运维热加载）。
- 大模型语义审核（判定模式先只实现 `rule`；`mode` 字段预留，传入未知值记日志并按 `rule` 处理）。
- 已发布内容的周期性巡检。

## 2. 参考 shen-quan 的映射

| shen-quan 用户资料审核 | 本次圈子自动审核 |
|---|---|
| `audit_status`: pending / approved / rejected / canceled | 复用业务 `status`：`pending` / `active`（通过）/ `rejected` |
| `review_method`: manual / auto | `reviewMethod`: manual / auto |
| `risk_level` / `risk_type` / `matched_words` / `matched_rules` | 同名落库（`riskLevel` / `riskType` / `matchedWords` / `matchedRules`） |
| `reject_reason` | `auditReason`（机器可读代码，前端翻译） |
| 版本竞态：待审单 + 最新版本校验 | 发帖 / 评论不可编辑，每条内容创建时一次性定态，无版本竞态 |
| 主表 `active/rejected` 同步 | 帖子/评论本身就是主表，直接落最终 `status` |
| 通过 / 拒绝后发通知 | 发表时即时反馈（发帖响应 / 评论响应带 status），人工复审结果由列表可见；通知可后续扩展 |

### 三态语义

- `approve` → 落 `active`，立即对外展示，`reviewMethod = auto`。
- `reject` → 落 `rejected`，不展示，记录 `riskLevel/riskType/matched*` 与 `auditReason`，`reviewMethod = auto`。
- `manual` → 落 `pending`，不展示，记录命中明细供运营参考，`reviewMethod = auto`，等待后台人工 `approve` / `reject`（人工处理后 `reviewMethod = manual`）。

## 3. 判定引擎（origo-travel-agent）

新增 `app/services/audit_service.py`、`app/services/normalizer.py`、`app/data/sensitive_words.json`，以及 `POST /api/v1/audit/text`（后端 HMAC 签名，`require_backend_signature`）。

### 3.1 请求 / 响应

```jsonc
// POST /api/v1/audit/text
{
  "scene": "circle_post",            // circle_post | circle_comment
  "fields": { "title": "…", "content": "…", "tags": "…" },
  "requestId": "post-uuid-or-request-id",
  "mode": "rule"                     // 可选；未知值记告警按 rule
}
```

响应沿用统一信封，`data` 为 camelCase：

```jsonc
{
  "success": true, "statusCode": 200,
  "data": {
    "decision": "approve",           // approve | reject | manual
    "riskLevel": "none",             // none | low | medium | high
    "riskType": null,                // porn | violence | political | abuse | spam | other
    "hits": [{ "field": "content", "word": "…", "riskType": "porn", "level": "high", "rule": null }],
    "matchedWords": [], "matchedRules": [],
    "wordsVersion": "2026-10-08.1",
    "latencyMs": 2, "mode": "rule", "aiUsed": false
  }
}
```

引擎内部异常时返回 HTTP 200 + `success=false` + `code=AUDIT_ENGINE_ERROR`，`data.decision=manual`。编排层必须检查 `success === true` 且 `decision` 合法，否则按 manual 处理。

### 3.2 规则

- 文本归一化（`normalizer.normalize`）：去零宽/不可见字符 → NFKC → 繁简与形近变体映射 → 小写 → 去分隔符 → 短语映射（如 `V信` → `微信`）。词表加载与运行时输入走同一条管线。
- 词表：`app/data/sensitive_words.json`，按 `risk_type` 分组，分类与等级固定：

| risk_type | 默认等级 | 决策 |
|---|---|---|
| porn 色情 | high | reject |
| violence 暴力 | high | reject |
| political 政治 | high | reject |
| abuse 辱骂 | medium | manual |
| spam 垃圾广告 | low | manual |
| other 其他 | medium | manual |

- 结构规则（全部 medium → manual）：
  - `CONTACT_PHONE` 手机号（带数字边界）
  - `CONTACT_QQ` QQ/扣扣 + 5–11 位数字
  - `CONTACT_URL` http(s):// 或 www.
  - `REPEAT_FILL` 同一字符连续 ≥10 次（字段长度 ≥10）
- 决策函数：
  - 零命中 → `approve`
  - 最高风险等级 ∈ `audit_reject_levels`（默认 `high`）→ `reject`
  - 最高风险等级 ∈ `audit_approve_levels`（默认空，**命中即不放行**）→ `approve`
  - 其余 → `manual`
- `fields` 中所有非空字符串字段都参与匹配；非字符串一律按空串处理。
- 配置（`app/config.py`）：`audit_mode=rule`、`audit_words_file=app/data/sensitive_words.json`、`audit_reject_levels=high`、`audit_approve_levels=`、`audit_contact_guard=true`、`audit_repeat_guard=true`、`audit_leet_normalize=false`。
- `POST /api/v1/audit/reload`：热重载词表，返回 `{version, wordsCount}`。
- 词表文件缺失 / 加载失败：`wordsVersion=""`、词表为空，但结构规则仍生效；后端需感知版本为空？——不把空词表当失败，仍按结果执行（与 shen-quan 一致）。

## 4. 后端编排（origo-travel-backend）

### 4.1 数据模型（circle_post / circle_comment 同构）

新增列（`scripts/sql/circle_audit.sql`，同时加进 middleground 实体）：

| 列 | 类型 | 默认 | 说明 |
|---|---|---|---|
| `review_method` | varchar(16) | `auto` | auto / manual |
| `risk_level` | varchar(16) | `none` | none/low/medium/high |
| `risk_type` | varchar(32) null | null | porn/violence/political/abuse/spam/other |
| `matched_words` | jsonb | `[]` | 命中的词 |
| `matched_rules` | jsonb | `[]` | 命中的结构规则代码 |
| `audit_reason` | varchar(64) null | null | 机器可读原因：`riskType`、`manual_rejected`、`audit_unavailable` |
| `audited_at` | timestamptz null | null | 判定时间 |

状态枚举扩展：

- `CirclePostStatus`: `active | pending | rejected | hidden`（`hidden` 仍用于运营下架）
- `CircleCommentStatus`: `active | pending | rejected | hidden`

### 4.2 AgentClient.auditContent

- `POST {AGENT_BASE_URL}/api/v1/audit/text`，HMAC 签名同生成接口，超时用独立 `AGENT_AUDIT_TIMEOUT_MS`（默认 8000ms）。
- 返回严格校验后的 `AgentAuditResult | null`：
  - 网络错误、超时、非 200、信封 `success!==true`、`decision` 不在三态内、`data` 缺失 → 记日志返回 `null`。
  - 编排层收到 `null` → **manual 兜底**：`status=pending`、`reviewMethod=auto`、`riskLevel=none`、`auditReason=audit_unavailable`。

### 4.3 发帖 `POST /circle/posts/create`

1. 原有校验（类型、行程归属、话题等）不变；先组装文本字段：
   `title`、`content`、`tags = dto.tags.join(' ')`（同时扫描标签里的联系方式/敏感词）。
2. 调 `auditContent({ scene: 'circle_post', fields, requestId })`（请求前生成 uuid 作为 requestId 与日志追踪）。
3. 按结论决定 `status`：
   - `approve` → `active`
   - `reject` → `rejected`，`auditReason = riskType ?? 'other'`
   - `manual` / `null` → `pending`，`auditReason = null | 'audit_unavailable'`
4. 落库并 `decorate`，返回帖子对象（含 `status`、`auditReason`、`riskLevel` 等审核字段；`pending/rejected` 仅作者在创建响应 / 详情中可见）。
5. `detail(id, viewerId)`：非 `active` 帖子仅作者可查看（用于后续「我的动态」扩展）；其他人按 `COMMON_NOT_FOUND` 处理。`hidden` 对所有普通用户不可见（作者也不可见？——与现有一致，仅非作者限制；实现为：非 active 时若 viewer 非作者直接 NOT_FOUND，作者可见 pending/rejected；hidden 非作者不可见）。列表、收藏列表只返回 `active`。

### 4.4 评论 `POST /circle/posts/:id/comments/create`

1. 仍先 `assertActivePost`（只能给已展示的帖子评论）。
2. 调判定，`fields={ content }`，`scene='circle_comment'`。
3. 结论落库：
   - `approve` → 事务内插入 `active` 评论、`commentCount + 1`、入队评论通知（现有逻辑）。
   - `reject` / `manual` → 仅插入评论记录（`rejected` / `pending`），**不增加计数、不发通知**。
4. 返回 `{ comment, detail }`；`detail` 只含 `active` 评论。前端按 `comment.status` 提示。
5. 人工通过评论时补 `commentCount + 1` 并补发通知（与自动通过同一套事务逻辑，抽取 `approveCommentEffects`）。

### 4.5 运营人工审核（console 后端 `CircleAdminService`）

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/circle/admin/posts/list?status=&type=` | 已支持按 `status` 过滤，新增返回审核字段 |
| PATCH | `/circle/admin/posts/audit/:id` | body `{ decision: 'approve' \| 'reject', reason?: string }` |
| GET | `/circle/admin/comments/list?postId=&status=` | 支持 `status` 过滤 |
| PATCH | `/circle/admin/comments/audit/:id` | 同上 |

- 只允许对 `pending` 记录审核；非 pending 抛 `COMMON_VALIDATION_FAILED`。
- `approve`：`status=active`、`reviewMethod=manual`、`auditedAt=now`；评论还要补计数与通知。
- `reject`：`status=rejected`、`reviewMethod=manual`、`auditReason=reason || 'manual_rejected'`、`auditedAt=now`。
- 运营原有的 `update-status`（hidden/active 切换）保留；把 hidden→active 视作人工解封也记为 `reviewMethod=manual`。

### 4.6 失败与降级

- Agent 挂掉 / 超时 / 返回畸形：帖子、评论进入 `pending`，绝不自动 `active`。
- 请求校验失败（空内容等）仍按原有 400。
- 人工通过 / 拒绝幂等保护：基于当前状态的条件更新（`WHERE status='pending'`），并发重复审核只有一个生效。

## 5. 管理端（origo-travel-console）

- 圈子管理页状态筛选扩展为：全部 / 展示中 / 待审核 / 已拒绝 / 已隐藏。
- 表格新增「审核」列：展示 `riskType` + `riskLevel`（如 `porn · high`）或 `-`；`auditReason` 摘要。
- 行操作：`pending` 记录出现「通过」「拒绝」按钮，调用新的 audit 接口，成功后刷新列表。
- 评论面板：展示评论状态与命中信息；`pending` 评论同样有通过/拒绝按钮。

## 6. 用户端（origo-travel-app）

- `CirclePostResponseDto` / `CircleCommentResponseDto` 补审核字段（`status` 联合类型扩展、`auditReason`、`riskLevel` 等）。
- 发布页提交成功回调根据 `post.status`：
  - `active` → 现有成功提示并跳转圈子列表。
  - `pending` → toast `circles.auditPending`（「已提交，审核通过后自动展示」）后返回圈子页。
  - `rejected` → toast `circles.auditRejected` + 按 `auditReason` 翻译的原因（如色情/暴力/政治/广告等），留在发布页保留内容方便修改。
- 评论提交根据 `result.comment.status`：
  - `active` → 清空输入并刷新详情。
  - `pending` → toast `circles.commentPending`，清空输入刷新详情。
  - `rejected` → toast 拒绝原因，不清空输入。
- 三语（zh-Hans / zh-Hant / en）同步新增文案键：
  `auditPending`、`auditRejected`、`commentPending`、`commentRejected`、`auditReasonPorn/Violence/Political/Abuse/Spam/Other/Manual/Unavailable`。

## 7. 测试与验收

### 7.1 Agent 单测（pytest）

- 干净文本 → approve / none / 零命中。
- 命中 high 词（色情/暴力/政治）→ reject / high / riskType 正确。
- 命中 medium 词（辱骂）或结构规则（手机号、QQ、URL、重复字符）→ manual。
- 变体绕过（繁简、分隔符、V信等）仍命中。
- 多字段聚合取最高等级；非字符串字段安全忽略。
- 空词表文件仅结构规则生效；非法 mode 回退 rule。
- API：无签名 401、签名后 200 且信封/字段为 camelCase。

### 7.2 后端 / 管理端验收

- `pnpm build:libs && pnpm exec nest build app && pnpm exec nest build console` 通过。
- 真实注册用户调用：
  - 正常内容发帖 → `status=active`，列表可见。
  - 含违禁词 → `status=rejected`，`auditReason=porn` 等，列表不可见，作者详情可见。
  - 含手机号/广告软文 → `status=pending`，列表不可见。
  - 停掉 Agent 发帖 → `status=pending`、`auditReason=audit_unavailable`（兜底人工）。
  - 评论同理；pending/rejected 评论不增加 `commentCount`、不触发通知；人工通过后补计数与通知。
- 后台：pending 列表可按状态筛选；approve → active；reject → rejected 且记录 `manual_rejected`；重复审核被拒绝。
- 控制台 H5 / 管理端页面手工验收。

## 8. 变更文件清单

- `origo-travel-agent`：`app/services/audit_service.py`、`app/services/normalizer.py`、`app/data/sensitive_words.json`、`app/api/audit.py`、`app/models/schemas.py`、`app/config.py`、`app/main.py`、`tests/test_audit.py`
- `origo-travel-backend`：
  - `libs/middleground/src/entities/circlePost.entity.ts`、`circleComment.entity.ts`
  - `libs/middleground/src/agent/agentClient.ts`
  - `apps/app/src/circle/circle.service.ts`、`circle.controller.ts`（如需返回类型）
  - `apps/console/src/circle/circleAdmin.controller.ts`、`circleAdmin.service.ts`、`circleAdmin.response.dto.ts`
  - `scripts/sql/circle_audit.sql`
- `origo-travel-console`：`src/app/(admin)/circles/page.tsx`、`src/api/apiDefinitions.ts`、`src/api/globals.d.ts`（生成类型手补）
- `origo-travel-app`：`src/api/globals.d.ts`、`src/subCircle/publish/index.vue`、`src/subCircle/detail/index.vue`、`src/locales/{zh-Hans,zh-Hant,en}.json`
- 文档：本文件。

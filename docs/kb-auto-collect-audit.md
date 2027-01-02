# 目的地知识库自动抓取开放与统一审核方案（参考 shen-quan 用户资料审核）

> 状态：方案定稿，随本文档执行落地（先写文档，再执行）
> 关联页面：新菜单「知识库审核」`/kb-audits`，并与 `/destinations`（目的地知识库）双向联动。

## 1. 字段命名规则（先明确口径）

本项目不做 shen-quan 那种请求/响应 `transformKeys` 双向转换，三层各自统一：

| 层 | 规则 | 示例 |
|---|---|---|
| PostgreSQL 表名 / 列名 | snake_case 下划线（表名带领域前缀） | `destination_kb_audit`、`audit_status`、`created_at` |
| 实体 TS 属性 / DTO / HTTP JSON 入参出参 | camelCase 驼峰（`@Column({ name: 'snake_case' })` 映射） | `auditStatus`、`rejectReason`、`destinationId` |
| JSONB 内部结构 / 查询参数 | camelCase 驼峰；URL 路径与路由段用 kebab-case | `payload.fieldChanges`；`/api/v1/kb-audits/collect-status` |

对比：shen-quan 实体属性写 `snake_case`、出接口时转 `camelCase`；origo-travel 直接在实体属性上写 `camelCase` 映射下划线列名，`ResultInterceptor` 只包 `{ success, data }` 不改字段名，前后端联调字段名完全一致。

## 2. 参考 shen-quan `app_user_profile_audit` 的核心机制

1. **审核表与正式表分离**：自动抓取结果绝不直接写 `destination_country` / `destination_attraction`，而是写审核快照表 `destination_kb_audit`，正式表保持线上稳定数据。
2. **状态机对齐 shen-quan**：
   - `pending_review`（待审核）
   - `approved`（已通过，快照已落正式库）
   - `review_rejected`（已拒绝，`rejectReason` 必填）
   - `canceled`（已作废：同一目的地被更新版本抓取提交自动取代，或人工清理）
3. **版本号 + 防重复堆积**：每个目的地 `version` 自增（取该目的地历史最大 version + 1）；提交新版本时在**同一事务**内把该目的地旧的 `pending_review` 全部置为 `canceled` 并写明「被新版本 vN 取代」。这样「待审核」队列永远只有每个目的地最新一份，历史审核记录全部保留可查。
4. **悲观锁防并发双审**：审核接口在事务内以 `pessimistic_write` 锁审核行，仅当 `auditStatus === 'pending_review'` 才执行，非待审核抛 `KB_AUDIT_NOT_PENDING`，杜绝两个人同时点「通过」导致重复入库。
5. **快照回写正式表（Approve 才落库）**：
   - 目的地字段：仅白名单 `rainyMonths`（雨季月份）、`tips` 中汇率提示（替换旧汇率项）、`keywords` 英文别名并集、`sourceMeta` 溯源信息；**永不自动触碰 `visa`、正文等人工维护字段**。
   - 景点 POI：支持审核人勾选候选 POI；按 `code` 与 `(destinationCode, name)` 双重去重跳过已存在项；新 POI 写入 `destination_attraction` 并默认启用。
   - 审核后失效 `DestinationCacheService` 缓存，C 端与 Agent 立即读到新数据。
   - 记录 `applyResult`（实际更新字段、新增/跳过景点数）与审核人、审核时间、审核备注。

## 3. 审核表 `destination_kb_audit` 结构

- 基础：`id` (uuid PK)、`created_at`、`updated_at`（继承 `BaseEntity`）
- 关联与状态：`destination_id` (uuid nullable, index，关联 `destination_country.id`)、`destination_code`、`destination_name`、`audit_status` (default `pending_review`, index)、`version` (int)、`trigger_type` (`manual` | `cli`)、`sources` (jsonb string[])
- 快照：`payload` (jsonb，camelCase)：
  - `fieldChanges`: `[{ field, label, currentValue, proposedValue }]` 字段级前后对比
  - `applyWhitelist`: `{ rainyMonths?, fxTip?, keywordsToAppend? }` 可入库白名单值
  - `poiCandidates`: `[{ key, code, name, category, summary, lat, lng, tags, sourceUrl, sourceMeta, alreadyExists }]` 候选景点及是否已存在标记
  - `provenance`: 各数据源 URL / 抓取时间 / 备注
  - `reference`: Wikivoyage 段落、Wikipedia 摘要等只读参考材料（不自动写正文）
  - `errors`: 抓取失败或降级提示（如领事服务网维护）
- 审核记录：`review_selections`（jsonb，审核通过时勾选通过的字段与 POI keys）、`apply_result`（jsonb）、`audit_by_id`、`audit_by_name`、`audit_time`、`reject_reason`、`audit_remark`

## 4. 后端能力：把 CLI 抓取开放成接口

- 将 `scripts/kb/client.ts` 与 `scripts/kb/sources/*` 平移到 `libs/middleground/src/kb/`（保持目录相对结构），抽取公共 `collectKbDraft({ dest, sources })` 纯采集函数，CLI 与 Console 后端共用同一套抓取与组装逻辑。
- CLI `pnpm kb:sync`：**默认改为提交到审核表**（`triggerType='cli'`、`pending_review`），同时仍输出本地草稿 JSON/Markdown；保留 `--apply` 作为运维显式直写白名单字段的兼容逃生门（不走 POI 自动入库）。日常抓取统一走审核表。
- Console 接口（前缀 `/api/v1/kb-audits`，遵循五动作 + 具名动宾规范，Swagger tag `kbAudits`）：
  - `GET /kb-audits/list`：分页 + `status`/`destinationId`/`destinationCode`/`keyword` 筛选
  - `GET /kb-audits/details/:id`：审核详情（含完整 payload 快照）
  - `GET /kb-audits/summary`：各状态数量统计（菜单角标、状态 Tab 计数）
  - `POST /kb-audits/collect`：发起后台异步抓取 `{ destinationCodes?: string[], sources?: string[], includePois?: boolean }`；立即返回 `{ jobId }`，后台逐目的地串行抓取避免打爆 Wikimedia/Overpass 限流，每完成一个即写入审核表
  - `GET /kb-audits/collect-status?jobId=...`：轮询抓取进度、日志、已生成的审核单 ID
  - `PATCH /kb-audits/review/:id`：审核 `{ decision: 'approve' | 'reject', rejectReason?, remark?, selectedFields?, selectedPoiKeys? }`
  - `DELETE /kb-audits/delete/:id`：仅 admin 可删非待审核的历史单（保护待审队列）

## 5. 管理端菜单与 `/destinations` 联动

- 侧边栏「内容与供给」新增菜单：**知识库审核** `/kb-audits`（icon `ClipboardCheck`，复用 `destinations` 权限资源），菜单上显示待审核数量角标。
- `/kb-audits` 页面：
  - 顶部状态 Tab（待审核默认选中，带数量徽标）+ 关键词/目的地筛选 + 「发起抓取」按钮（选择全部启用目的地或指定目的地、勾选数据源、提交后轮询展示实时进度日志）。
  - 列表展示目的地、版本号、触发方式与数据源、变更摘要（字段数 / 新增候选景点数 / 异常提示）、状态、提交时间、审核信息。
  - 点击「审核 / 查看」打开右侧统一 `Drawer`（xl，920px）：
    - 字段前后对比表（每字段可勾选是否采纳）+ 显式提示「签证等人工字段永不自动覆盖」
    - 候选 POI 勾选列表（默认勾选未入库项，已存在项标记并默认不勾）
    - 数据源溯源与参考资料只读预览、异常说明
    - 待审核时底部固定「拒绝（填原因）」「通过并入库（按勾选）」；非待审核只读展示审核结论与落库结果。
- `/destinations` 双向联动：
  - 页头操作区增加「知识库审核（待审 N）」入口按钮直达 `/kb-audits`。
  - 每行操作增加「审核记录/抓取」入口，跳转 `/kb-audits?destinationId=xxx`（或目标编码筛选），自动过滤该目的地的审核单。

## 6. 迁移与验收

- SQL：`origo-travel-backend/scripts/sql/kb-audit-2027.sql`（本地 `travel` 库直接执行，其他环境部署执行一次）。
- 验收：后端接口冒烟（发起抓取 → 轮询完成 → 审核表出现 pending_review → 部分勾选通过 → 正式表更新且景点去重落库、旧待审自动 canceled、重复审核被 409 拦截、拒绝必填原因）+ `npm run check` 三端静态检查 + ego 浏览器实测 `/kb-audits` 与 `/destinations` 页面。

---

## 7. 落地执行与验收记录（2027-01-02）

### 已完成
- **DB 迁移**：`origo-travel-backend/scripts/sql/kb-audit-2027.sql`（已在本地 `travel` 库执行成功；其他环境部署需执行一次）。
- **公共采集层下沉**：`client.ts` 与 9 个数据源 `sources/*.ts` 已迁移至 `libs/middleground/src/kb/`；公共纯采集 `collectKbDraft`（`kbCollect.ts`）与审核单提交 `submitKbAuditDraft`（`kbAuditStore.ts`）由 CLI 与后端共用。新表与字段全部遵循「DB snake_case / TS 属性与 JSON camelCase」。
- **CLI 行为升级**：`pnpm kb:sync` 默认改为提交到 `destination_kb_audit`（`trigger_type='cli'`，`pending_review`），并继续输出 `scripts/kb/out/*.draft.json`、`.pois.json`、`report.md`；保留 `--apply` 作为直写白名单字段的运维逃生门（POI 直写仍需 `--import-pois`）。
- **后端接口**：`apps/console/src/kbAudits/`（`/api/v1/kb-audits/*`）已实现 `list / summary / source-options / details/:id / collect / collect-status / review/:id / delete/:id`；OpenAPI schema 与 alova 类型已重新生成。
- **管理端页面与菜单**：
  - 新增菜单「内容与供给 → 知识库审核」`/kb-audits`（复用 `destinations` 权限资源）。
  - `/kb-audits`：五态状态 Tab 带实时计数（默认选中「待审核」）、关键词搜索、目的地过滤提示条、发起抓取弹窗（范围选择 + 数据源勾选 + 后台异步任务实时进度与日志轮询）。
  - 审核抽屉（复用统一右侧 `Drawer`，xl 920px）：字段前后值对比勾选、POI 候选勾选（默认勾选未入库项，已存在项置灰跳过）、永不覆盖 visa 红线提示、抓取异常面板、溯源与维基参考资料只读折叠预览；待审核支持「拒绝（原因必填）」与「通过并入库（按勾选）」，非待审核只读展示审核结论与入库统计；admin 可删除非待审历史单。
  - `/destinations` 双向联动：页头新增「知识库审核」入口（带待审数量角标），每行操作列新增审核记录图标按钮（有待审显示琥珀圆点），点击直达 `/kb-audits?destinationId=xxx` 自动过滤并支持一键清除筛选。

### 验收结果
- 后端冒烟全通过：抓取生成审核单 → 拒绝无原因返回 400 `KB_AUDIT_REJECT_REASON_REQUIRED` → 带原因拒绝成功 → 连续两次抓取旧 pending 自动 `canceled`（版本 v2→v3）→ 部分勾选 approve 落 `applyResult` → 二次审核返回 409 `KB_AUDIT_NOT_PENDING` → `list` 筛选与 `delete` 正常；CLI 默认提交审核单（`trigger_type='cli'`）实测通过。
- 工作区 `npm run check`（app / console / backend）全绿，console 改动文件 eslint 0 error 0 warning。
- ego 浏览器实测：侧边栏「知识库审核」可见，`/kb-audits` 列表与状态计数正常，审核抽屉宽度 920px 且包含安全红线、POI 列表与审核按钮；`/destinations` 页头入口与行内跳转至过滤后的 `/kb-audits?destinationId=...` 全链路验证通过。
- 备注：验收期间 Open-Meteo Archive 曾短暂返回 HTTP 429（调用频控），系统按设计捕获记入 `payload.errors` 并在审核页顶部提示，不中断其它数据源入库；数据库中已保留一条马来西亚 v4 `pending_review` 记录供直接体验审核。


---

## 增补：抓取新国家建知识库（discover）+ 部分字段勾选审核（2027-01-02）

针对「现在貌似是针对知识库配置好的地点做校对」的补充，知识库抓取现已同时支持两种模式：

1. **已有目的地补全 / 校对**（`KbCollectDto.mode='existing'`）：沿用已有 `destination_country` 目录，按关键词/区域匹配候选 POI 与字段白名单比对入库。
2. **抓取新目的地入库**（`mode='discover'`，支持 `keyword` 国家名或地区词、`limit` 1~10）：
   - 用 Wikidata SPARQL 查询未出现在本地 `destination_country.code` 集合中的主权国家（含 QID、中英文名、首府坐标），可填「泰国 / 老挝 / 欧洲 / 海岛」等关键词检索。
   - 锁定已验证的国家 **QID** 调用 `fetchWikidataCountryByQid`，杜绝按名称模糊搜索命中「总理/总统」等错误实体的风险；中文名取 `zh-cn` 简体标签（避免繁体 `老撾`）。
   - 生成 `target_type = 'new_destination'` 的审核单（`destination_id` 为空，`destination_code` 预生成）。**审核前绝不创建目的地档案**。
   - 审核通过时在事务内创建 `destination_country` 档案：**`enabled = false`（默认停用）**，`visa = []`、`region_groups = []` 留空待运营人工补录；**严格只写入审核人勾选的字段**（`selected_fields` 支持 `'rainy_months'` / `'fx_tip'` / `'keywords'` 任意子集，未勾选一律不写入），并仅导入勾选的未入库 POI。
   - 已存在的国家重跑 discover 自动去重返回 0 候选；审核单仍沿用 `pessimistic_write` 防双审与 409 `KB_AUDIT_NOT_PENDING`。

### 汇率小币种兜底
- 首选 Frankfurter（ECB 参考汇率，仅覆盖约 30 种主要货币）；对老挝基普 `LAK`、柬埔寨瑞尔 `KHR`、缅甸元 `MMK`、越南盾 `VND` 等非 ECB 币种自动降级到 `open.er-api.com`（免费每日汇率，需保留 ExchangeRate-API 归属说明），小币值汇率保留 6 位小数精度（如 `1 LAK ≈ 0.000298 CNY`）。

### 字段命名口径
- 本项目已于同日完成全链路纯 snake_case 统一：DB 表/列、实体属性、DTO、HTTP JSON、JSONB 对外输出（`JsonbSnakeInterceptor` 转换 JSONB 子树）全部 snake_case。审核字段选择器 `selected_fields` 取值 `'rainy_months' | 'fx_tip' | 'keywords'`。

### 实测验收
- 接口冒烟 `/tmp/ot_kb_discover_smoke.py` **11/11 通过**：老挝 discover（Q819 锚定、简体 `老挝`、LAK 汇率兜底 0.000298）→ 空驳回理由 400 → 仅勾选 `fx_tip` 部分通过（`rainy_months` 保持 `[]`、3/5 POI 入库、`enabled=false`）→ 重复审核 409 → 转正后重抓去重 0 候选。测试数据已清理。
- 浏览器实测（ego `origo-travel-snake-verify`）：弹窗切「抓取新目的地入库」输入 `泰国` 提交 → 约 20 秒生成 `泰国` 待审单（v1，3 项字段变更 + 50 个候选 POI），列表与审核抽屉「新建目的地 · 泰国（thailand）」蓝色说明横幅、字段勾选、50 个 POI 勾选全部正常渲染。该 `泰国` 审核单已保留在待审列表供直接试用。

---

## 自动审核（规则引擎 + AI 辅助）落地与验收记录（2027-01-02）

### 1. 双引擎设计
- **默认 `rule_only` 纯规则审核**（`libs/middleground/src/kb/kbAutoAudit.ts`）：零 Token 成本、毫秒级完成，规则包含：
  - 白名单字段范围：`rainy_months` 仅允许 1-12 整数月份；`fx_tip` 解析数值必须在合理区间（0.000001~10000），且相对库内当前汇率偏差 **>30%** 自动判风险不勾选（防数据源单位/币种串号事故）；`keywords` 只做别名并集追加。
  - 异常源隔离：任何外部源报错（如领网页维护、Open-Meteo 429）写入 `risks` 并小幅扣减置信度，对应异常源字段不自动放行。
  - POI 过滤：剔除库内 `alreadyExists`、无坐标、名称过短/纯服务设施（停车场、厕所、ATM 等）、重名 POI；其余默认保留进入推荐 `poi_keys`。
  - 置信度与硬人工门槛：基础 0.95，按错误源数量、拒选字段数、非空 POI 全被剔除等扣减；无可入库字段且无 POI 时判定 `hardManualRequired`（置信度上限 0.3）。
- **`rule_ai` 规则 + AI 辅助**：先跑规则作为硬约束候选池，再调 `common_system_config` 的 `ai_config`（`normalizeAiConfig` 解密读取；复用 `openai` 兼容 `/chat/completions` 接口，单请求超时 ≤90s）对字段与候选 POI 做语义二审与打分。
  - AI 只能从规则通过的集合中收窄（AI 说保留但规则拒绝的字段不会被强塞进 `recommendedFields`），保证确定性红线不被 LLM 幻觉突破。
  - **未配置 AI / provider=mock / 超时 / 非 JSON 返回 / 报错时**：自动降级回纯规则结果，`decision = 'suggested'`（绝不自动入库），写 `ai_error` 清晰说明原因（含当前 `provider`），置信度上限压到 0.6。AI 只给建议和勾选，不直接绕过审核状态机写库。

### 2. 状态机与安全边界
- 结果两态：`auto_approved`（满足阈值与开关，立即调用统一 `review` 事务入库，写 `auto_audit` + `review_selections`）或 `suggested`（预审建议，状态保持 `pending_review`，把推荐的 `fields`/`poi_keys` 写入 `review_selections` 供前端打开抽屉时自动预勾选）。
- 阈值门槛：`confidence >= auto_approve_threshold`（默认 0.85，范围 0.5~1）且目标类型开关允许（`autoApproveExisting` / `autoApproveNewDestination`）且 `!aiError` 才允许 `auto_approved`。
- 手动在抽屉点击「规则预审 / AI 辅助预审」时 `allowAutoApply=false`：只写预审报告与预勾选，不自动入库（按钮语义符合预期，人工点「通过」才落库）。
- 抓取后自动触发（`autoAfterCollect=true`）：新建/补全抓取任务在提交审核单后立即异步触发一次当前 `mode` 的自动审核；`mode='off'` 或 `autoAfterCollect=false` 时只进待审队列。
- **并发防双审**：自动审核写 `review_selections` 使用带 `WHERE audit_status='pending_review'` 条件的原子 UPDATE；若人工抢先审核（行数影响 0），自动放弃自动通过；真正入库仍走 `pessimistic_write` 行锁的 `review()`，重复审/已审再跑返回 **409 `KB_AUDIT_NOT_PENDING`**。
- **签证/新建红线**：永不触碰 `visa`、`geoRule`、`hotels` 等人工字段；新建国家审核单即使自动通过建档，也强制 `enabled=false`（下架待补资料）且 `visa=[]`。

### 3. 新增接口与存储
- 存储：`common_system_config` key = `kb_auto_audit_config`（JSON 配置热生效，含 Redis 缓存失效）；`destination_kb_audit.auto_audit`（jsonb 报告，HTTP 出口 snake_case）与 `review_selections`（jsonb 当前推荐/已审勾选）。
- 接口（均挂 `kb-audits`，`admin` + `operator`）：
  - `GET /kb-audits/auto-audit/config` / `PUT /kb-audits/auto-audit/config`
  - `POST /kb-audits/auto-audit/run/:id`（body `{ mode?: 'rule_only'|'rule_ai' }`，返回最新审核单详情）
  - `POST /kb-audits/auto-audit/batch`（body `{ mode?, limit? }` → `{ job_id }`）
  - `GET /kb-audits/auto-audit/batch-status?job_id=...`

### 4. 前端交互（`/kb-audits`）
- 页头「自动审核设置」右侧抽屉：三模式卡片（纯规则 / 规则+AI / 关闭）、四个自动化边界开关、最低置信度滑块/数值、AI 模型配置状态提示；保存即热生效。
- 页头「批量自动审」：对当前待审队列按配置执行批量自动审核，弹窗实时轮询进度（总数/完成/自动通过/转人工确认/失败）。
- 列表新增「自动审核」徽标列，并支持单行「自动审」快捷操作。
- 审核抽屉顶部「规则预审 / AI 辅助预审」与底部吸底同功能按钮；展示预审报告（模式、置信度、AI 模型与耗时、风险点、字段逐项采纳理由、POI 保留/剔除理由），有建议时按钮提示「按建议勾选」一键应用。

### 5. 验收记录
- 后端冒烟 15/15 通过（`/tmp/ot_kb_auto_audit_smoke.py`）：覆盖配置读写、纯规则自动通过真实写 `tips` 与 POI 入库、`visa` 不动、重复审/已审再自动审 409、`rule_ai` 在 `provider=mock` 下安全降级 `suggested` 且写预勾选、1:99.99 异常汇率偏差拦截、批量任务统计计数。测试夹具数据已清理并还原 `malaysia` tips。
- Console `pnpm exec tsc --noEmit` 与本次改动文件 eslint 0 报错。
- ego 浏览器实测：设置抽屉各开关/阈值/AI 提示正常；审核抽屉展示「规则自动审核报告」（置信度 65%、风险点「汇率波动超 30%：1.5949 → 99.99」、`fx_tip` 自动不勾选、POI 按规则预勾选），字段对比与勾选状态同步。
- 当前本地默认配置：`mode=rule_only`、`autoAfterCollect=true`、`autoApproveExisting=true`、`autoApproveNewDestination=false`（新建国家建档默认仍需人工确认）、`threshold=0.85`。本地 `ai_config.provider` 当前为 `mock`（已存有 api_key），在「系统配置 → AI 模型」切为 `openai` 即可启用真正的 AI 语义审核。

# system_config 与邮箱验证码体系 · 技术实现文档

> 参照 `/Applications/MyWork/shen-quan` 已跑通的「系统配置 + 邮件服务 + 邮箱验证码 + 账号绑定/找回」全链路，落到 `origo-travel` 四端。
> 文档状态：定版，作为实现与验收依据。日期：2027-01-01。

## 1. 目标与范围

1. 新增 `system_config` 系统配置中心，集中管理可变运行配置，首期承载邮件服务配置与邮箱验证开关，后续可扩展任意 key。
2. 新增邮箱验证码能力，覆盖：C 端注册验证、C 端忘记密码、C 端换绑邮箱、后台管理员绑定邮箱、后台忘记密码。
3. 后台管理账号（`console_user`）支持绑定邮箱：管理员创建/编辑可直接填写邮箱；管理员本人可通过验证码自助绑定；后台登录支持「用户名或邮箱」；绑定邮箱后可走邮箱验证码找回密码。
4. 遵循工作区硬约束：业务数据只经 `origo-travel-backend`；接口符合 `origo-travel-api-naming` 五动作规范；前后端类型由 `alova gen` 从 Swagger 生成，生成物不手改；三语文案同步。

## 2. 参照实现与差异决策

| 维度 | shen-quan 参照 | origo-travel 落地决策 |
|---|---|---|
| 配置表 | `common_system_config`，`value` 经 `createFieldCryptoTransformer()` AES-256-GCM | `system_config`，沿用 BaseEntity(uuid/created_at/updated_at)，`value` 同款 AES-256-GCM，统一 `v1:` 前缀 |
| 配置读取 | `getConfig` Redis `system-config:${key}` 300s + `__MISSING__` 负缓存 | 一致；`CacheService` 只支持精确 `del`，保存/删除时按 key 列表逐键失效 |
| 密钥查看 | `revealSecret({uuid,path})` 支持 `v1:`/`v2:`，但 transformer 的 `from()` 只认 `v1:`（不一致） | 只保留 `v1:` 单一格式，加密与解密共用同一函数，消除口径分裂 |
| SMTP 生效 | `PublicModule` 启动时 `forRootAsync` 只读一次 `email_config`，改配置需重启 | **改进**：`SystemConfigService.getConfig` 每次发信实时读取（Redis 缓存 300s，保存即失效），后台改完即时生效 |
| 验证码生成 | `Math.random()` 6 位 | **改进**：`crypto.randomInt(0, 1_000_000).toString().padStart(6, '0')` |
| 验证码消费 | `findOne` 后 `update({...is_used:false},{is_used:true})` | 一致，且 `expiresAt` 与 `expiresTimestamp` 双字段（timestamptz + bigint ms）便于索引与精确比较 |
| 本地开发 | `NODE_ENV=development` 或 `provider=local` 时只打日志不发信 | 一致；本地日志明文打印验证码便于端到端验收，生产禁止 `local` provider |
| 后台邮箱 | `ConsoleUser.email` 可空唯一，管理员表单直接写，无自助验证 | 增加 `emailVerifiedAt`；管理员建号可直接绑定，管理员自助绑定需验证码；登录支持邮箱 |
| 密码重置会话 | `revokeAllForPrincipal` 吊销全部会话 | `AppUser` / `ConsoleUser` 增 `tokenVersion` int default 0，JWT 带 `tv`，Guard 校验；重置密码原子 +1 使旧 token 全失效 |

## 3. 数据库设计

### 3.1 `system_config`

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` | uuid PK | BaseEntity |
| `key` | varchar(100) unique | 唯一配置键，如 `email_config`、`email_verification`、`feature_flags` |
| `name` | varchar(100) nullable | 中文显示名 |
| `description` | text nullable | 配置项说明 |
| `type` | varchar(20) default `json` | `string` / `number` / `boolean` / `json` |
| `value` | text | 密文存储 `v1:<iv>:<tag>:<cipher>`（AES-256-GCM） |
| `status` | smallint default 1 | 1 启用 / 0 禁用 |
| `extra` | jsonb nullable | 表单元数据/选项描述 |
| `created_at` / `updated_at` | timestamptz | BaseEntity |

密钥来源：`FIELD_CRYPTO_MASTER_KEY`（回退 `JWT_SECRET`，经 SHA-256 派生 32 字节）。**严禁**把密钥写入仓库；`.env.example` 只留占位。

### 3.2 `email_captcha`

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` | uuid PK | BaseEntity |
| `email` | varchar(255) index | 规范化小写 |
| `code` | varchar(6) | 6 位数字 |
| `type` | varchar(32) index | `register` / `reset_password` / `bind_email` / `login`(预留) |
| `is_used` | boolean default false | 单次消费 |
| `expires_at` | timestamptz | 过期时间（5 分钟） |
| `expires_timestamp` | bigint | 毫秒时间戳，用于高效比较 |
| `created_at` / `updated_at` | timestamptz | BaseEntity |

### 3.3 账号表增量

- `app_user` 增 `token_version` int default 0；`email` 已存在且唯一。
- `console_user` 增 `email` varchar(255) nullable unique、`email_verified_at` timestamptz nullable、`token_version` int default 0。

`db:init`（仅非 production）幂等 seed：`email_config`（`provider=local`，字段 `smtp_host`/`smtp_port`/`smtp_secure`/`smtp_user`/`smtp_pass`/`from_name`）、`email_verification`（`register` 由 `EMAIL_VERIFICATION_REGISTER=true` 开启，默认关；`reset_password`/`bind_email` 默认开，`login` 默认关；数值参数 `codeLength=6`、`codeTtlSeconds=300`、`sendIntervalSeconds=60`、`maxSendsPerHour=10`、`maxVerifyAttempts=5`）、可选 `CONSOLE_SEED_ADMIN_EMAIL` 给初始 admin 绑定邮箱；已存在配置不覆盖。生产环境通过文档 SQL（`scripts/sql/system-config.sql`）并以后台界面维护配置值。

## 4. 后端架构

新增共享模块（`@travel/middleground` 导出，两个应用各自注入）：

```
libs/middleground/src/systemConfig/
  fieldCrypto.ts          # AES-256-GCM v1 加解密 + TypeORM ValueTransformer
  emailConfig.ts          # 邮件配置白名单归一化 / local 模式判定 / 默认模板
  systemConfig.dto.ts     # SaveSystemConfigDto / RevealSecretDto
  systemConfig.service.ts # getConfig / getConfigs / list / details / save / delete / revealSecret / refreshCache
libs/middleground/src/email/
  emailTemplate.ts        # 按验证码类型生成 HTML/纯文本模板
  email.service.ts        # sendCode / verifyCode / 本地日志 / nodemailer SMTP
```

### 4.1 SystemConfigService 契约

- `getConfig({ key, defaultValue? })`：查 Redis `system-config:${key}`（300s，负缓存 `__MISSING__`）→ DB → 按 `type` 反序列化 → 返回；Redis 异常降级 DB/默认值。
- `getConfigs({ keys })` 批量读（直连 DB，不走缓存）；`refreshCache({ key })` 主动清缓存。
- `list({ query })` / `details({ key | id })`：管理端读取时 `value` **掩码返回**（`maskedValue`），JSON 对象中的敏感字段逐项打码 `******`，避免后台列表直接泄露 SMTP 密码。
- `save({ dto })`：按 key 存在即更新、不存在即创建；PG `23505` 转 `SYSTEM_CONFIG_KEY_EXISTS`；事务提交后清对应 Redis 键。
- `revealSecret({ id, path })`：仅解密指定叶子节点（如 `smtp_pass`），按 `.` 分层；`RevealSecretDto` 前端只传 `{ path }`，`id` 走 URL；不缓存、不打日志；`path` 缺省或非法 400。
- `delete({ id })`：删除并清缓存。

### 4.2 `email_config` 结构（system_config.value）

```json
{
  "provider": "local",
  "smtp_host": "",
  "smtp_port": 465,
  "smtp_secure": true,
  "smtp_user": "",
  "smtp_pass": "",
  "from_name": "沅弈游 OrigoTravel"
}
```

`buildEmailConfigFromDb({ stored, nodeEnv })` 只取白名单字段并逐项 `typeof` 校验；非法 `provider` 回落 `local`；`smtp_pass` 仅 `revealSecret` 可见。`isLocalMode = nodeEnv === 'development' || provider === 'local'`。生产环境 `provider=local` 拒绝发送（返回 `EMAIL_NOT_CONFIGURED`）。

`email_verification` 结构：

```json
{ "register": true, "reset_password": true, "bind_email": true, "login": false,
  "codeLength": 6, "codeTtlSeconds": 300, "sendIntervalSeconds": 60,
  "maxSendsPerHour": 10, "maxVerifyAttempts": 5 }
```

`EmailService.settings()` 每次发码/验码实时读取上述参数并做区间钳制：`codeLength` 6（4–8）、`codeTtlSeconds` 300（30–3600）、`sendIntervalSeconds` 60（10–3600）、`maxSendsPerHour` 10（1–100）、`maxVerifyAttempts` 5（1–50）。`isVerificationEnabled` 缺省时 `login` 为 false，其余三场景为 true，避免未配置项误开启验证。

### 4.3 EmailService 契约

- `sendCode({ email, type })`：
  1. `email = trim().toLowerCase()`；
  2. 查 60 秒内同 `{email, type}` 记录，存在则 `EMAIL_CODE_SEND_TOO_FREQUENT`(429)；
  3. `crypto.randomInt` 生成 6 位码，过期 5 分钟，先落 `email_captcha`；
  4. `local` 模式：`logger.warn('[email:local] type=... email=... code=...')`；`smtp` 模式：创建 nodemailer transporter 发送，失败 `EMAIL_CODE_SEND_FAILED`(502)；生产非 local 且 SMTP 未配齐→`EMAIL_NOT_CONFIGURED`(503)；
  5. 返回 `{ sent: true, expiresIn: 300, localMode }`（非生产额外返回 `devCode` 便于端到端测试，生产恒无）。
- `verifyCode({ email, code, type })`：查最新未使用未过期记录，`update({ id, isUsed: false }, { isUsed: true })` 按 `affected === 1` 原子消费，失败 `EMAIL_CODE_INVALID_OR_EXPIRED`(400)。

### 4.4 错误码增量（`libs/core/src/errorCodes.ts`）

| Code | HTTP | 场景 |
|---|---|---|
| `SYSTEM_CONFIG_NOT_FOUND` | 404 | 配置不存在 |
| `SYSTEM_CONFIG_KEY_EXISTS` | 409 | 配置 key 重复 |
| `EMAIL_CODE_SEND_TOO_FREQUENT` | 429 | 60s 内重复发送 |
| `EMAIL_CODE_INVALID_OR_EXPIRED` | 400 | 验证码错误/过期/已用 |
| `EMAIL_CODE_SEND_FAILED` | 502 | SMTP 发送失败 |
| `EMAIL_NOT_CONFIGURED` | 503 | 生产未配置 SMTP |
| `CONSOLE_EMAIL_EXISTS` | 409 | 后台邮箱已被绑定 |

## 5. 接口契约（统一 `/api/v1`，遵循五动作规范）

### 5.1 配置 · console（`/system-config`，`@Roles(admin)`）

| 方法 | 路径 | operationId | 说明 |
|---|---|---|---|
| GET | `/system-config/list` | `list` | 分页列表，value 掩码 |
| GET | `/system-config/details/:id` | `details` | 详情，value 掩码 |
| POST | `/system-config/create` | `create` | 新增配置 |
| PUT | `/system-config/update/:id` | `update` | 修改配置（value 明文写入，加密存储） |
| DELETE | `/system-config/delete/:id` | `delete` | 删除配置 |
| POST | `/system-config/reveal-secret/:id` | `revealSecret` | body `{ path }`，查看指定叶子密钥，仅 admin |

### 5.2 配置 · app（公开只读白名单）

| 方法 | 路径 | operationId | 说明 |
|---|---|---|---|
| GET | `/system-config/details/:key` | `getPublicConfig` | `@Public()`，仅允许白名单 key（`email_verification`），不返回任何密钥字段 |

另外提供 `GET /email/status`（operationId `getEmailStatus`，`@Public()`），返回 `{ register, reset_password, bind_email, login, localMode }`，供 C 端登录/个人中心决定是否展示验证码输入；`BaseJwtGuard` 对 `@Public()` 路由做 best-effort 令牌解析，使 `bind_email` 发码可识别已登录用户而不拒绝匿名调用。

`ActiveAdminGuard` / `ActiveUserGuard` 在 `canActivate` 里显式读取 `IS_PUBLIC_KEY`：公开路由只做 best-effort 解析、跳过 `status` 与 `tokenVersion` 校验。这样浏览器残留的旧 `tc_console_token` / `tc_token`（签名有效但 `tv` 已落后于数据库 `token_version`）不会把 `POST /auth/login`、`/auth/forgot-password`、`/email/send-code` 等公开入口锁死成 401；登录成功后新 cookie 会覆盖旧值，受保护接口仍严格按 `token_version` 拒绝旧 token。

### 5.3 邮件 · 两应用同构（`/email`）

| 方法 | 路径 | operationId | 鉴权 | 说明 |
|---|---|---|---|---|
| POST | `/email/send-code` | `sendCode` | `@Public()` | `{ email, type }`；公开仅允许 `register` / `reset_password`；`bind_email` 需登录；`AttemptLimiter` 每邮箱 IP 10/900s |
| POST | `/email/verify-code` | `verifyCode` | 登录 | `{ email, code, type }` 校验并消费；`code` 长度 4–8 随 `codeLength` 配置 |

`send-code` 在关闭 `email_verification[type]` 时直接返回 `{ sent: false, expiresIn: 0, localMode: false }`；`reset_password` 先查账号归属，不存在也返回成功防枚举（不产生验证码）；`bind_email` 已占用抛 `CONSOLE_EMAIL_EXISTS`/`AUTH_EMAIL_EXISTS`。

### 5.4 C 端 auth 增量（`/auth`）

| 方法 | 路径 | operationId | 变更 |
|---|---|---|---|
| POST | `/auth/register` | `register` | `RegisterDto` 增 `code`；校验 `register` 验证码后再建号；受 `email_verification.register` 控制 |
| POST | `/auth/forgot-password` | `forgotPassword` | `@Public()` `{ email, code, newPassword }`；校验 `reset_password`，改密 + `token_version + 1` |
| PUT | `/auth/email` | `updateEmail` | `UpdateEmailDto` 增 `code`（换绑新邮箱 `bind_email` 验证码），原密码仍必填 |

### 5.5 后台 auth / 管理员增量

| 方法 | 路径 | operationId | 鉴权 | 说明 |
|---|---|---|---|---|
| POST | `/auth/login` | `login` | `@Public()` | `username` 支持用户名或绑定邮箱 |
| GET | `/auth/me` | `me` | 登录 | 返回 `email`、`emailBound`、`emailVerifiedAt` |
| POST | `/auth/forgot-password` | `forgotPassword` | `@Public()` | `{ email, code, newPassword }`；按绑定邮箱找回，改密 + `token_version + 1` |
| POST | `/auth/email/bind` | `bindEmail` | 登录 | `{ email, code }`；`bind_email` 验证后写 `console_user.email` 与 `email_verified_at` |
| GET/POST/PUT/DELETE | `/system-users/*` | 原五动作 | admin | DTO 增 `email?`（nullable）；唯一性校验与 view 返回 `email` |

`send-code` 的 `reset_password` 类型在两应用都会先确认邮箱归属（app_user 或 console_user），但对外统一返回成功，避免账号枚举。

## 6. 前端改造

### 6.1 `origo-travel-console`
- `src/app/(admin)/system-config/page.tsx`：新增系统配置页，`email_config` 使用结构化表单（provider 切换 local/smtp、主机/端口/加密/账号/发件人、密码掩码 + 「查看密钥」调 `revealSecret`）；`email_verification` 三项开关；支持通用 key/type/value 新增与编辑；状态启停。
- `src/config/nav.ts` + `src/i18n/zhCN.ts`：系统管理组新增「系统配置」与对应文案。
- `src/app/(admin)/system-users/page.tsx`：创建/编辑表单增邮箱字段与列表列；顶部增加「绑定我的邮箱」入口（验证码绑定到当前登录管理员）。
- `src/components/layout/authGuard.tsx` + `sidebar.tsx`：新增 `AuthActionsContext.useProfileActions()`，侧栏底部展示当前管理员邮箱/「未绑定」并提供「绑定邮箱」验证码弹窗（绑定成功后即时刷新侧栏状态），窄屏以 Mail 图标入口呈现。
- `src/app/login/page.tsx`：登录标签支持邮箱；新增「忘记密码」弹窗（邮箱 → 验证码 → 新密码）；`src/api/types/console.ts` 增 `email`。
- 生成物 `src/api/apiDefinitions.ts` / `createApis.ts` / `globals.d.ts` 通过 `pnpm gen:api` 重生成，不手改。

### 6.2 `origo-travel-app`
- `src/subUser/login/index.vue`：注册表单增验证码输入 + 「获取验证码」60s 倒计时；登录页增「忘记密码」入口与重置弹窗；注册/重置走 `Apis.auth.register`、`Apis.auth.sendCode`、`Apis.auth.forgotPassword`。
- `src/subUser/profile/index.vue`：换绑邮箱增验证码输入与发送按钮。
- 两端都调用 `GET /email/status` 动态决定是否展示验证码输入；`localMode` 下非生产响应返回 `devCode` 用于本地端到端验收。
- `src/locales/{zh-Hans,zh-Hant,en}.json` 三语包同步新增键；错误码 `errors.EMAIL_*` / `errors.SYSTEM_CONFIG_*` 三语同步；文案统一走 `i18nText()`。
- `pnpm gen:api` 重生成 API 定义。

## 7. 安全与运维要点

- 凭据只存 `system_config.value` 密文与本地 `.env`，仓库只留 `.env.example`，不打印 SMTP 密码与验证码内容到持久日志（仅 local 模式打印验证码）。
- 验证码 5 分钟有效、60s 同邮箱同类型限频、单次消费；公开发送接口叠加 IP/邮箱限流。
- 密码重置后 `token_version` 自增，使该账号所有历史 JWT 立即失效。
- `revealSecret` 仅限 admin 且只返回单个叶子值；列表/详情永远返回掩码值。
- 生产部署必须配置 `FIELD_CRYPTO_MASTER_KEY`、`JWT_SECRET`、`CONSOLE_JWT_SECRET`，并在后台将 `email_config.provider` 切到 `smtp`；`NODE_ENV=production` 下 `local` 不发信。

## 8. 验收清单

1. `pnpm build:libs && pnpm build`、两端 `pnpm gen:api`、`pnpm lint` / type-check 通过。
2. `db:init` 后 `system_config` 有 `email_config` 与 `email_verification`；后台配置页可增删改查、掩码显示、revealSecret 正确返回 SMTP 密码，改 provider/port 后发信即时生效。
3. 本地模式：注册发码 → 日志取码 → 注册成功；重复发码 60s 内 429；错误/过期/复用验证码 400。
4. 忘记密码：发码 → 重置成功 → 旧 token 401；改密后可正常登录。
5. 后台：admin 填邮箱或自助验证码绑定成功；用邮箱登录成功；后台忘记密码成功；普通操作员不可访问 `system-config` 与 `revealSecret`。
6. 三端页面交互与三语文案核对，无生成物手改。

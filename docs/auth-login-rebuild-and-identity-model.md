# 用户端登录注册重构与账号身份模型设计

> 范围：`origo-travel-backend`（用户端 API）+ `origo-travel-app`（C 端 uni-app）。
> 参考：`/Applications/MyWork/origo-trek`（沅弈行）客户端登录/账号安全交互逻辑。

## 1. 问题定位：为什么「点击登录接口报错」

实测线上开发服务（`3001`）与代码核查，当前存在四类明确问题：

1. **账号格式被写死为邮箱，报笼统错误**
   - `LoginDto.email` 使用 `@IsEmail()`。用户输入昵称/用户名（如 `Daniel`）时，后端直接返回 `400 COMMON_VALIDATION_FAILED`（`field: email, rule: isEmail`），前端只弹「提交的内容有误，请检查后重试」，用户感知为「登录接口报错」。
   - 登录页未传 `silent` / `noAuthRedirect`，非预期状态码下的提示不可控。
2. **验证码登录链路未打通**
   - `AppEmailController.sendCode` 白名单只放行 `register` 与 `reset_password`，传 `type=login` 直接 `403 COMMON_FORBIDDEN`。
   - 后端没有「邮箱 + 验证码」登录接口；`EmailService.isVerificationEnabled(login)` 在配置缺省写死关闭。
3. **登录页缺少协议勾选与找回/第三方入口**
   - 当前登录页只有 登录 / 注册 / 忘记密码 三态与邮箱密码框，无《用户协议》《隐私政策》勾选确认、无微信快捷登录、无微信找回密码。
   - 个人中心「微信绑定/解绑」**不要求验证当前密码**，存在账号安全风险；微信 openid 直接混存于 `app_user` 主表列。
4. **昵称、手机号唯一性约束不完整**
   - `app_user.email`（unique）、`app_user.phone`（nullable unique）已有唯一索引；
   - `app_user.nickname` **没有唯一索引**（default `''`），可重复注册同名昵称；`updateNickname` 也不查重。

## 2. 数据库模型：主表 + 关联表思路评估与定稿

### 2.1 对用户思路的结论

用户提出：「用户表是主表，微信绑定为关联表，后期接入手机号相当于主表增加另一种登录方式；昵称、邮箱、手机号要唯一，不能重复注册」。

**思路正确，采用。** 具体边界这样划分最干净、后期扩展最稳：

- **`app_user`（主表，账号主体与自有凭证）**
  - 存用户档案与主账号自有登录凭证：`password_hash`、`email`（唯一，小写归一）、`nickname`（非空时唯一，不区分大小写）、`phone`（可空，非空唯一，预留给手机号短信登录）。
  - **手机号登录 = 主表新增第二种登录键**，与邮箱并列：`phone + 验证码` 登录时直接按 `app_user.phone` 定位主表账号，再验密码或短信验证码即可，不需要进关联表。
  - `token_version` 继续用于改密/重置密码后吊销旧 JWT。
- **`app_user_identity`（关联表，外部第三方身份绑定）**
  - 专门存「不属于主表自有字段的外部平台身份」，如微信 `openid`（未来也可放 Apple / Google `sub`）。
  - 字段：
    - `id` uuid PK，`created_at` / `updated_at`
    - `user_id` uuid NOT NULL → 关联 `app_user.id`（建索引）
    - `provider` varchar(32) NOT NULL，默认 `'wechat'`
    - `identifier` varchar(128) NOT NULL（微信存 `openid`；未来其他渠道存渠道 user id）
    - `union_id` varchar(64) NULL（微信 unionid 可空）
    - `nickname` varchar(64) NULL（渠道昵称快照，可空）
    - `bound_at` timestamptz NOT NULL
  - 约束：
    - `(provider, identifier)` 全局唯一（一个微信号只能绑一个账号）
    - `(user_id, provider)` 唯一（一个账号同一渠道最多绑一个身份）
- **为什么不让手机号也进关联表？**
  - 手机号有「短信登录」需求，需要高频按号查人，且业务上常把 `user.phone` 当档案字段展示（个人中心已有 `phone` / `phoneBound` 字段）。放主表 `phone` 列 + 唯一约束最直观、查询最少一跳；关联表专管第三方平台身份，职责单一不重叠。
- **兼容策略（零回归）**
  - `app_user.wechat_open_id / wechat_union_id / wechat_bound_at` 列暂时保留并与关联表**双写同步**（绑定写两份、解绑两份一起清空），通知模块（`notification.service.ts` 取 `wechatOpenId` 发模板消息）无需改动。
  - 微信登录/绑定校验以 `app_user_identity` 为准，并对存量仅主表有 `wechat_open_id` 的行做兜底读取 + 迁移脚本回填关联表。

### 2.2 唯一性落地细节

- `email`：写入统一 `trim().toLowerCase()`，沿用现有 unique 约束。
- `nickname`：使用 **PostgreSQL 部分唯一索引**：
  ```sql
  CREATE UNIQUE INDEX IF NOT EXISTS "UQ_app_user_nickname_ci"
    ON app_user (LOWER(nickname))
    WHERE nickname IS NOT NULL AND nickname <> '';
  ```
  - 不用列级 `unique: true` 的原因：历史行存在空串 `''` 时，普通唯一索引会让第二个 `''` 冲突；部分唯一索引只约束非空昵称，且 `LOWER()` 防 `Daniel` / `daniel` 重复。
  - Service 层写入前显式查重抛业务错误码（不依赖数据库异常文案），并兜底捕获 `23505`（按约束名区分 nickname / email / identity 冲突）。
  - 注册未填昵称时：默认取邮箱前缀（去特殊字符、截断 24 位），若已被占用自动追加 4 位随机后缀，保证开箱不撞车。
- `phone`：沿用可空唯一约束（PG 唯一索引允许多个 `NULL`）；后续写手机号统一 `trim()`，空串归一为 `NULL`。
- 存量数据：已核查当前库 9 个正式账号昵称无重复，`phone`、`wechat_open_id` 全空，迁移安全。

## 3. 接口契约（用户端 `/api/v1/auth`、`/api/v1/email`）

| 方法 | 路径 | 鉴权 | 入参 | 说明 |
|---|---|---|---|---|
| POST | `/auth/login` | 公开 | `identifier?` 或 `email?`（支持邮箱或昵称）, `password`, `guestToken?` | 密码登录；兼容原 `email` 字段；错误统一 `AUTH_INVALID_CREDENTIALS`（401），停用 `AUTH_USER_DISABLED`（403） |
| POST | `/auth/email-login` | 公开 | `email`, `code`, `guestToken?` | 邮箱验证码登录（新增）。要求 `email_verification.login` 开关开启，否则 `EMAIL_VERIFICATION_DISABLED`（403）；成功合并访客数据 |
| POST | `/auth/register` | 公开 | `email`, `password`, `nickname?`, `code?`, `privacyAccepted`, `guestToken?` | 注册；强制 `privacyAccepted === true`（否则 `AUTH_PRIVACY_REQUIRED` 400）；`email_verification.register` 开时验 `code`；昵称查重 `AUTH_NICKNAME_EXISTS`（409） |
| POST | `/auth/forgot-password` | 公开 | `email`, `code`, `newPassword` | 邮箱验证码重置密码，`tokenVersion+1`（已有） |
| POST | `/auth/wechat/login` | 公开 | `code`, `guestToken?` | 微信快捷登录（新增）。`jscode2session` 换 openid，只查已绑定用户，**绝不自动建号**；未绑定 `AUTH_WECHAT_NOT_BOUND`（409）；未配置小程序密钥 `AUTH_WECHAT_NOT_CONFIGURED`（503） |
| POST | `/auth/wechat/reset-password` | 公开 | `code`, `newPassword` | 微信验证找回密码（新增，照 trek）：仅限已绑定微信的账号；通过后重置密码并直接返回新 `AuthSession`（自动登录） |
| POST | `/auth/wechat/bind` | 登录 | `code`, `password` | 绑定微信（新增 `password` 必填，验当前密码，错误 `AUTH_CURRENT_PASSWORD_INVALID` 401）。写关联表 + 同步主表列 |
| POST | `/auth/wechat/unbind` | 登录 | `password` | 解绑微信（改为 POST + body 传密码，避免 DELETE body 兼容问题）。验密码后删关联行并清空主表微信列 |
| PATCH | `/auth/profile` | 登录 | `nickname` | 改昵称：查重（排除自身），冲突 `AUTH_NICKNAME_EXISTS`（409） |
| PUT | `/auth/password` | 登录 | `currentPassword`, `newPassword` | 改密码：`tokenVersion+1` 并返回新 `token`（`PasswordChangedResponseDto` 增可选 `token`），前端刷新当前会话避免掉线 |
| POST | `/email/send-code` | 公开/登录 | `email`, `type` | 放开 `type=login`；`login` 开关未开启返回 `{sent:false}`；`login`/`reset_password` 对未注册邮箱返回伪成功防账号枚举；非生产/本地模式返回 `devCode` |
| GET | `/email/status` | 公开 | — | 返回 `{register, reset_password, bind_email, login, localMode}`（已有） |

**错误码新增**（`libs/core/src/errorCodes.ts`）：
- `AUTH_NICKNAME_EXISTS` → 409「该昵称已被使用，请换一个试试」
- `AUTH_WECHAT_NOT_BOUND` → 409「当前微信尚未绑定沅弈游账号，请先登录后绑定」
- `AUTH_PRIVACY_REQUIRED` → 400「请先阅读并勾选同意用户协议和隐私政策」
- `EMAIL_VERIFICATION_DISABLED` → 403「当前场景的邮箱验证码暂未开放，请使用其他方式登录」

所有公开认证接口前端统一传 `meta: { public: true, silent: true, noAuthRedirect: true }`，由页面捕获 `ApiError.code` 经 `errorText()` 精准 toast（避免默认 handler 和页面双弹、避免 401 误清会话/跳登录）。

## 4. 前端交互（照抄 origo-trek 表单逻辑，保留 origo-travel 封面视觉壳）

### 4.1 登录/注册/找回页 `src/subUser/login/index.vue`

- **三视图单卡片状态机**：`view: 'login' | 'register' | 'reset'`，登录态内子模式 `loginMode: 'password' | 'code'`。不做双 Tab 外壳，与 trek 最近一次「去掉双 Tab 改单视图切换」一致。
- **登录视图（login）**
  - `emailStatus.login === true` 时顶部显示「密码登录 / 验证码登录」切换（密码模式字段：`邮箱或昵称` + `密码`；验证码模式：`邮箱` + `验证码` 及右侧发送按钮/倒计时）。
  - `agreed` 协议勾选（`wd-checkbox type="square"`）：《用户协议》《隐私政策》链接 `.stop` 阻止冒泡跳转协议页；未勾选点登录/注册/微信登录直接提示「请先阅读并同意…」。
  - 主按钮「登录」；下方「忘记密码？」（`reset_password` 开关开则进 `reset` 视图，关则展开找回说明折叠区）与「微信找回」（展开说明/直接唤起微信重置）。
  - 底部视图切换文案：「还没有账号？创建账号」/「已有账号？直接登录」。
  - 「其他方式」分隔线 + 圆形微信按钮：调 `getWechatCode()`（非 `MP-WEIXIN` 端 toast 提示请在微信小程序操作，不报错崩溃），成功后登录并回跳。下方注释「仅限已绑定微信的账号登录，不会自动创建新账号」。
- **注册视图（register）**
  - `emailStatus.register` 开：邮箱 + 验证码 + 密码 + 确认密码 + 昵称（选填）。
  - `emailStatus.register` 关：邮箱 + 密码 + 确认密码 + 昵称（选填），不显示验证码行。
  - 校验：邮箱格式、密码 8–72 位、两次密码一致、昵称 ≤32 字、`agreed === true`。
  - 提交带 `guestToken`、`privacyAccepted: true`。
- **找回密码视图（reset）**
  - 邮箱验证码重置：`emailStatus.reset_password` 开时显示 `邮箱 + 验证码 + 新密码 + 确认密码`；提交成功 toast「密码已重置，请重新登录」并切回 `login`。
  - 开关关时显示找回帮助文案 + 「使用微信验证重置」按钮（输入新密码后唤起微信 `code` 调 `/auth/wechat/reset-password`，成功直接 `setSession` 登录）。
  - 「返回登录」链接。
- **协议页**：新增 `src/subUser/agreement/index.vue`（`name: 'agreement'`，query `type=userAgreement|privacyPolicy`），三语文案键同步；微信小程序端《隐私政策》优先提供 `wx.openPrivacyContract` 入口。
- **三语**：`zh-Hans.json` / `zh-Hant.json` / `en.json` 同步补齐 `auth.*` 新键与 `errors.*` 新错误码。

### 4.2 个人中心 `src/subUser/profile/index.vue`

- 昵称编辑：保留弹层，冲突时展示后端返回的 `AUTH_NICKNAME_EXISTS`（请求 `meta: { silent: true, noAuthRedirect: true }` + 页面 `formError` + toast，避免静默失败）。
- 微信绑定/解绑：改为弹层输入**当前登录密码**后再执行（绑定先 `uni.login` 取 `code` + 密码提交 `/auth/wechat/bind`；解绑输密码提交 `/auth/wechat/unbind`）。
- 修改密码：后端返回新 `token` 后同步 `user.token`，提示「密码已更新」且不被踢下线。

## 5. 迁移与执行步骤

1. 写本设计文档（已完成）。
2. 后端：错误码 → `AppUserIdentity` 实体与注册 → DTO / Service / Controller / `send-code` → `EmailService` 开关默认值 → `app.module.ts` 注入 → `pnpm build:libs`。
3. 迁移脚本 `scripts/migrateAuthIdentity.ts`：幂等建 `app_user_identity`、唯一索引、回填存量微信绑定、建 `nickname` 不区分大小写部分唯一索引（含重名兜底处理）。执行并跑 `pnpm db:init` 确认幂等。
4. 后端重启确认（`nest start app --watch` 自动编译），跑 `curl` 全链路验证登录（邮箱/昵称）、重名拒绝、邮箱验证码登录、重置密码、微信未配置/未绑定错误码、改昵称查重。
5. 前端：`pnpm gen:api` 重生成 `src/api`（核对 `types.ts` 派生类型）→ 编写登录页、协议页、个人中心改动、三语 JSON → `pnpm type-check` + `pnpm lint`。
6. 启动检查 `npm run stop:dry`，用浏览器在 H5（`http://localhost:5174`）实测登录/注册/忘记密码/协议弹窗/昵称冲突提示。

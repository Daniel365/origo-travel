# 沅弈游（OrigoTravel） · 个人资料与旅行偏好（实现基线）

> 状态：已确认方案，可直接实现  
> 范围：`travel-companion-backend`、`travel-companion-app`  
> 设计基线：Nocturne（墨白 + 真实摄影 + 单一 Warn `#A5412B`）  
> 相关：[会员与可定制权益](./membership-benefits.md) · [Nocturne UI 改动说明](./nocturne-ui-implementation.md)

## 1. 目标与边界

1. 新增独立的「个人资料」编辑页：修改昵称、邮箱、密码；绑定 / 解绑微信；预留手机号绑定入口（暂不可用，仅展示「即将开放」）。
2. 旅行偏好（出行人群 / 出行节奏 / 预算档位）从「我的」页移除，改在个人资料页编辑并持久化到账号；首页生成时优先带入已保存偏好。
3. 「我的」页移除「出行清单」卡片与「旅行偏好」卡片；顶部编辑按钮与个人资料入口进入新页面；新增「会员中心」入口（会员中心本身见会员文档）。
4. 不做假设验证的假功能：邮箱修改不假装已发送验证码（当前无邮件服务），采用「当前密码 + 唯一性校验」；手机号绑定只留禁用入口；微信绑定走真实 `jscode2session` 换取 openid，若环境未配置微信密钥，后端返回明确错误、前端给可读提示，不伪造绑定成功。

## 2. 现状

- `app_user` 实体只有 `email`、`passwordHash`、`nickname`、`plan`、`status`。
- App 只有 `POST /auth/register`、`POST /auth/login`、`GET /auth/me`；`UserProfile` 为 `{ id, email, nickname, plan, dailyGenerateLimit, generatedToday }`。
- `src/store/userStore.ts` 持有 `token` / `profile`；`refresh()` 调 `/auth/me`。
- `src/pages/mine/index.vue` 目前包含：个人卡、旅行中卡片、两张 bento tiles（出行清单 / 旅行偏好）、guide 卡、plan / usage / language 菜单、会员权益说明卡、设置 Sheet（语言 / 退出）。
- `src/pages/index/index.vue` 偏好 Sheet 使用本地 `prefs`，默认 `{ group: 'couple', pace: 'normal', level: 'mid' }`。

## 3. 数据模型（后端）

在 `AppUser` 增加（全部 nullable，兼容既有数据；TypeORM `synchronize` 新增列可直接生效）：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `pref_group` | varchar(16) nullable | `solo` / `couple` / `family` |
| `pref_pace` | varchar(16) nullable | `slow` / `normal` / `dense` |
| `pref_level` | varchar(16) nullable | `low` / `mid` / `high` |
| `wechat_open_id` | varchar(64) nullable unique | 绑定的微信小程序 openid，不通过任何接口回传原值 |
| `wechat_union_id` | varchar(64) nullable | 预留 unionid |
| `wechat_bound_at` | timestamptz nullable | 绑定时间 |
| `phone` | varchar(32) nullable unique | 为后续手机号绑定预留，本期不写入 |

`UserProfile` 返回值扩展（App 类型同步）：

```ts
export interface UserProfile {
  id: string
  email: string
  nickname: string
  plan: 'free' | 'member'
  dailyGenerateLimit: number
  generatedToday: number
  prefs: Prefs | null
  wechatBound: boolean
  wechatNickname: string | null   // 目前固定 null，不伪造资料
  phoneBound: boolean             // 本期恒为 false
  memberUntil?: string | null     // 会员功能接入后返回（ISO 字符串）
}
```

> 会员字段 `memberUntil` 与 `plan` 的最终口径见 [会员文档](./membership-benefits.md)；个人资料侧只把 `/auth/me` 的扩展字段完整透传，避免两处定义漂移。

## 4. 后端 API 契约（前缀 `/api/v1`，统一响应信封不变）

### 4.1 `GET /auth/me`
返回扩展后的 `UserProfile`。

### 4.2 `PATCH /auth/profile`
- Body：`{ nickname: string }`
- 校验：trim 后 1–32 字符；空或超长 → `COMMON_VALIDATION_FAILED`。
- 行为：更新 `nickname`，返回更新后的 `UserProfile`。限流 `profile:nickname:${userId}`（20 次 / 15 分钟）。

### 4.3 `PUT /auth/email`
- Body：`{ email: string, currentPassword: string }`
- 校验：email 合法（`@IsEmail`，trim + 小写后不超过 255）；当前密码错误 → 新错误码 `AUTH_CURRENT_PASSWORD_INVALID`（401 或 400，建议 401）。
- 行为：验证 `PasswordService.verify`；若邮箱被其他用户占用（含并发唯一键冲突 23505）→ `AUTH_EMAIL_EXISTS`（409）；成功更新并返回更新后的 `UserProfile`（不更换 token）。
- 限流 `profile:email:${userId}`（5 次 / 15 分钟）。

### 4.4 `PUT /auth/password`
- Body：`{ currentPassword: string, newPassword: string }`
- 校验：当前密码错误 → `AUTH_CURRENT_PASSWORD_INVALID`；新密码 8–72 字符；新密码与旧密码相同可接受但不推荐（不强制）。
- 行为：验证后哈希写入，返回 `{ changed: true }`。限流 `profile:password:${userId}`（5 次 / 15 分钟）。
- 注意：token 为无状态 JWT，本期不撤销既有 token（文档写明，不额外实现黑名单）。

### 4.5 `PUT /auth/preferences`
- Body：`{ group: 'solo'|'couple'|'family', pace: 'slow'|'normal'|'dense', level: 'low'|'mid'|'high' }`
- 校验：直接用枚举校验 DTO；成功写入三列并返回扩展后的 `UserProfile`。

### 4.6 `POST /auth/wechat/bind`
- Body：`{ code: string }`（微信 `uni.login` 返回的临时 code，1–128 字符）。
- 环境变量：`WECHAT_APP_ID`、`WECHAT_APP_SECRET`（写入 `.env.example`，留空；真实值不入库）。
- 未配置 env → `AUTH_WECHAT_NOT_CONFIGURED`（HTTP 503）。
- 配置后服务端 GET `https://api.weixin.qq.com/sns/jscode2session?appid=...&secret=...&js_code=...&grant_type=authorization_code`（`AbortSignal.timeout(8000)`），检查 `errcode`/`openid`；失败 → `AUTH_WECHAT_BIND_FAILED`（HTTP 502）。
- 若 openid 已被其他用户绑定 → `AUTH_WECHAT_ALREADY_BOUND`（409）；当前用户已绑定同一 openid → 幂等返回 `UserProfile`；当前用户已绑定其他 openid → 同上冲突错误或先解绑（推荐：返回 `AUTH_WECHAT_ALREADY_BOUND`，提示先解绑）。
- 成功写入 openid / unionid / `wechat_bound_at`，返回更新后的 `UserProfile`。

### 4.7 `DELETE /auth/wechat/bind`
- 幂等清空当前用户 openid / unionid / `wechat_bound_at`，返回更新后的 `UserProfile`。

### 4.8 新增错误码（`libs/core/src/errorCodes.ts` 同步 `ErrorCode` / `ErrorHttpStatus`，App 三语言包 `errors.*` 同步）
- `AUTH_CURRENT_PASSWORD_INVALID`（401）
- `AUTH_WECHAT_NOT_CONFIGURED`（503）
- `AUTH_WECHAT_BIND_FAILED`（502）
- `AUTH_WECHAT_ALREADY_BOUND`（409）

### 4.9 安全与一致性
- 任何接口不得返回 `passwordHash`、`wechatOpenId`、`wechatUnionId`。
- 所有敏感操作限流复用 `AttemptLimiter.hit`，失败的错误码由全局异常过滤器输出。
- DTO 使用 `class-validator`，控制器用 `@CurrentUser()` 取 `principal.id`，不接收客户端传入 userId。

## 5. App 实现要求

### 5.1 API / Store（`src/api/types.ts`、`src/api/index.ts`、`src/store/userStore.ts`）
- 扩展 `UserProfile` 字段与 `authApi`：
  - `updateProfile({ nickname })` → `PATCH /auth/profile`
  - `updateEmail({ email, currentPassword })` → `PUT /auth/email`
  - `updatePassword({ currentPassword, newPassword })` → `PUT /auth/password`
  - `updatePreferences(prefs)` → `PUT /auth/preferences`
  - `bindWechat(code)` → `POST /auth/wechat/bind`
  - `unbindWechat()` → `DELETE /auth/wechat/bind`
- `userStore` 增加 `setProfile(profile)`（或在 refresh 后赋值）供更新接口回写；保留现有 token/profile 持久化逻辑。

### 5.2 新页面 `src/subUser/profile/index.vue`
- `definePage({ name: 'profile' })`；加入 `router/index.ts` 的 `PROTECTED`（`profile`）。
- 视觉：Nocturne 风格；`NcHero size="page" back :title="i18nText('profile.heroTitle')" :subtitle="i18nText('profile.heroSubtitle')" ghost="Profile" media="/static/nocturne/street.jpg"`；主体 `.nc-wrap` 上移盖住 Hero。
- 未登录兜底：`NcEmpty` + 去登录（正常由路由守卫拦截）。
- 页面结构：
  1. **身份卡**：大写首字母头像 + 昵称 + 邮箱 + 会员标识（如已有 plan）。
  2. **账户资料卡（`.nc-card`）**，每行 ≥ 48px，右侧箭头/状态：
     - 昵称：打开 `NcSheet`，原生 input（maxlength 32），保存调 `updateProfile`。
     - 邮箱：打开 `NcSheet`，新邮箱 input + 当前密码 input，说明「修改后下次登录请使用新邮箱」，保存调 `updateEmail`。
     - 密码：打开 `NcSheet`，当前密码 + 新密码（≥8）+ 确认新密码；校验一致性后调 `updatePassword`；成功后清空表单并 toast。
     - 微信：未绑定显示 `auth.wechatBind`；绑定按钮在 `#ifdef MP-WEIXIN` 里调用 `uni.login({ provider: 'weixin' })` 获取 code 后调 `bindWechat`；非小程序端提示 `auth.wechatOnlyMiniProgram`（不显示假二维码/假绑定）。已绑定显示 `auth.wechatBound`，点击解绑先 `dialog.confirm` 再调 `unbindWechat`。
     - 手机号：禁用态行，显示「即将开放」，无接口调用。
  3. **旅行偏好卡（`.nc-card`）**：三组 chip 单选：出行人群（`group.*`）、出行节奏（`pace.*`）、预算档位（`level.*`），默认取 `user.profile?.prefs ?? { couple, normal, mid }`；保存按钮（每屏此页可只用这一个主按钮）调 `updatePreferences`，成功后 `userStore` 更新并 toast；未修改可禁用。风格沿用首页偏好 Sheet 的胶囊选中态（墨底白字 / 白底细边）。
  4. 页面底部：退出登录按钮（danger / text），复用 `dialog.confirm` + `user.logout()` 后 `uni.switchTab('/pages/mine/index')`。
- 加载 / 保存中禁用并显示 loading；接口失败显示 `toast.error`（`errors.CODE` 优先）且保留输入可重试。

### 5.3 `src/pages/mine/index.vue` 调整
- **删除**：出行清单 tile、旅行偏好 tile，以及只为它们服务的 `checklist` / `pendingCount` / `prefKeys` / `currentDetail` / `loadDetail` 逻辑（不再调用 `tripApi.detail`）；旧硬编码会员权益说明卡（`mine__benefit`）移除或改为简洁会员中心入口，权益内容统一由会员页动态展示。
- **统计区**：保留「趟行程」「天在路上」，第三项改为「待出发」数量（`trips.filter(t => daysFromToday(t.startDate) >= 0).length`，文案键 `mine.statUpcoming`），不再展示待办数。
- **个人卡**：`profileSubtitle` 不再依赖 currentDetail；优先用 `user.profile?.prefs?.group` 翻译，否则 `group.couple` + 当前行程标题（没有行程时用 `mine.subtitleFallback`）。
- **入口**：Hero 右上编辑图标与资料卡点击 → `router.push({ name: 'profile' })`；菜单新增「个人资料」「会员中心」两行（会员中心跳 `membership`），保留「今日生成次数」「语言」；语言 Sheet 与退出保留（或移到资料页后简化，但不要破坏语言切换）。
- 保持现有 current trip card、guide 卡、空/失败/加载状态与下拉/离开后的刷新逻辑。

### 5.4 首页偏好衔接（`src/pages/index/index.vue`）
- 初始化 / `onShow` 时若 `user.profile?.prefs` 存在，把本地 `prefs` 同步为已保存值；未登录或未保存则保持默认 `DEFAULT_PREFS`。
- 偏好 Sheet 打开时基于本地 `prefs` 展示；`useDefaults` 仍用默认值（或已保存值，推荐已保存值存在时用已保存值），`confirm` 生成逻辑不变；生成请求继续携带 `prefs`。
- 不改首页布局（间距微调由主 agent 负责）。

### 5.5 文案（三语言包同步：`zh-Hans` / `zh-Hant` / `en`）
新增命名空间 `profile`、`auth` 扩展键（绑定相关）、`mine.statUpcoming`，以及 `errors.AUTH_*` 新码。建议键：
`profile.heroTitle / heroSubtitle / identity / account / nickname / email / password / wechat / phone / phoneSoon / preferences / preferencesDesc / savePrefs / saved / logout / sheet...`；具体文案自然、符合 Nocturne 编辑式语气，不写假承诺。

## 6. 验收
- `pnpm type-check`、`pnpm lint`（0 error）、`pnpm build:h5`、`pnpm build:mp-weixin` 通过；后端 `pnpm build` 通过、`pnpm lint` 无新增 error；数据库新增列已通过 `db:init` 同步（仅开发库）。
- 接口手测（或 curl）：改昵称 / 改邮箱（错误密码被拒、重复邮箱被拒）/ 改密码后旧密码登录失败新密码成功 / 保存偏好后 `/auth/me` 返回 / 未配置微信时 bind 返回 `AUTH_WECHAT_NOT_CONFIGURED`。
- App：我的页不再出现出行清单与旅行偏好卡片；编辑按钮可进入资料页；资料页保存昵称、邮箱、密码、偏好；返回首页后偏好沿用；语言三包无缺键；浏览器（390 视口）截图目检无溢出、无旧蓝/紫色。

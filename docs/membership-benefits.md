# 沅弈游（OrigoTravel） · 会员与可定制权益（实现基线）

> 状态：已确认方案，可直接实现  
> 范围：`travel-companion-backend`、`travel-companion-app`、`travel-companion-console`  
> 相关：[个人资料与旅行偏好](./profile-center-and-preferences.md) · [Nocturne UI 改动说明](./nocturne-ui-implementation.md)

## 1. 目标与产品口径

1. **会员体系**：保留现有 `free` / `member` 两种账号方案，把会员方案从「写死 env 的额度 + 硬编码权益文案」升级为数据库里的**可配置方案**（名称、简介、展示价、周期、每日生成额度、启用状态）。
2. **可定制权益**：运营在管理台维护权益目录（新增 / 编辑 / 启停 / 排序 / 删除）；可标记某些权益为「可定制」，会员在 App 会员中心从这些可定制权益中选择最多 **4 项** 作为自己的专属权益组合并保存。非可定制权益是全体会员的固定权益。
3. **真实计费边界**：本期**不接支付/订单/自动续费**。当前没有支付通道与商户配置，不伪造「支付成功」。开通/续期继续由运营在管理台 `PATCH /users/:id/plan` 发放；App 内免费用户 CTA 为「联系运营开通」。权益/方案配置立即生效，额度计费读取最新配置。
4. **会员有效期**：支持 `memberUntil`（nullable）。`plan === 'member'` 且 `memberUntil` 为空 = 长期有效（兼容现有手工发放）；`memberUntil` 过期后有效方案回落为 `free`。管理台给用户设为 `member` 时默认按会员方案 `periodDays` 计算到期时间（`periodDays <= 0` 则长期有效）；设为 `free` 时清空 `memberUntil`。
5. 不新增假功能：权益目录的 item 仅用于展示与会员个性化选择；真正影响业务额度的配置目前是 `dailyGenerateLimit`（AI 行程生成每日次数）。导出/优化等现有能力文案必须与现状相符，不承诺未实现的优先客服等。

## 2. 数据模型（后端，TypeORM 实体放入 `libs/middleground/src/entities/` 并注册进 `ENTITIES`）

### 2.1 `membership_plan`（`MembershipPlan`）
以 `code` 为主键（varchar(16)，仅 `free` / `member`）。

| 字段 | 类型 | 默认 | 说明 |
| --- | --- | --- | --- |
| `code` | varchar(16) PK | — | `free` / `member` |
| `name` | varchar(64) | — | 展示名，如 免费版 / 会员 |
| `tagline` | varchar(160) | `''` | 一句话卖点 |
| `description` | varchar(500) | `''` | 说明 |
| `price_cny` | int | 0 | 展示价（分或元？统一用**元整数**，0 表示免费） |
| `period_days` | int | 30（free 为 0） | 周期天数；会员发放默认有效期，0 = 长期 |
| `daily_generate_limit` | int | free 3 / member 50 | 每日生成额度 |
| `enabled` | bool | true | 是否启用；会员方案停用时额度回退 env 默认 |
| `created_at` / `updated_at` | timestamptz | — | 时间戳（可手动列，不继承 BaseEntity，避免多余 uuid 主键） |

### 2.2 `membership_benefit`（`MembershipBenefit`，继承 `BaseEntity`）
| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `code` | varchar(32) unique | 稳定 slug，创建后不可改（`^[a-z0-9_]{2,32}$`） |
| `title` | varchar(80) | 标题 |
| `description` | varchar(300) | 说明 |
| `icon` | varchar(32) default `'star'` | Wot 图标名（如 star / thunderbolt / calendar-line / location / file / camera / compass / heart / lock） |
| `customizable` | bool default false | 是否可由会员自选 |
| `enabled` | bool default true | 下架后不展示、不可选；已有选择记录保留但接口过滤 |
| `sort_order` | int default 0 | 升序 |

### 2.3 `user_benefit_selection`（`UserBenefitSelection`，继承 `BaseEntity`）
`user_id` uuid、`benefit_id` uuid，唯一约束 `(user_id, benefit_id)`；不返回客户端。替换保存时事务内先删后插。

### 2.4 `app_user` 追加
- `member_until timestamptz nullable`（`memberUntil`）。

### 2.5 有效方案与额度
- 新增纯 helper（如 `resolveEffectivePlan(user)`）：`plan === 'member' && (!memberUntil || memberUntil > now)` → `member`，否则 `free`。
- `AuthService.toProfile` 用有效方案，`UserProfile.plan` 返回有效方案、`memberUntil` 返回 ISO 或 null；`dailyGenerateLimit` 读取最新会员方案配置（否则 env 默认）。
- `QuotaService.limitFor({ plan })` 改为读取 `MembershipPlan` 中启用方案（`daily_generate_limit > 0`）优先，fallback `MEMBER_DAILY_GENERATE_LIMIT || 50`、`FREE_DAILY_GENERATE_LIMIT || 3`；`consume` / profile 对 member 使用有效方案。`TripsService.generate` 里的 `user.plan` 需同步改为有效方案，避免过期会员继续用会员额度。
- `db:init` / 开发库同步：`scripts/dbInit.ts` 仍使用 `synchronize: true`，并新增幂等 seed：
  - plans：free（免费版，0 元，周期 0，额度 env `FREE_DAILY_GENERATE_LIMIT || 3`）；member（会员，价格 99，周期 30，额度 env `MEMBER_DAILY_GENERATE_LIMIT || 50`，tagline「把每一次出发，排得更从容。」）；已存在则**不覆盖**运营修改过的值（按 code 判断）。
  - benefits：按下面默认目录插入（按 code 判断存在则跳过；可被运营后续修改/删除）。
- `.env.example` 新增 `WECHAT_APP_ID=`、`WECHAT_APP_SECRET=`（如尚未添加）。

## 3. 默认权益目录（seed 示例）

| code | title | description | icon | customizable |
| --- | --- | --- | --- | --- |
| `generate_more` | 更充裕的行程生成 | 每天更多次 AI 行程生成额度，让灵感随时落地 | thunderbolt | false |
| `smart_optimize` | 智能行程优化 | 一键调整节奏、预算与舒适度，让成形的计划继续贴合你 | compass | false |
| `export_pack` | 完整旅行资料导出 | 签证、待办、行李与酒店信息一次整理导出 | file | false |
| `photo_notes` | 摄影机位提示 | 为重要场景补充光线与机位建议 | camera | true |
| `slow_day` | 慢节奏备选日 | 为高强度行程预留一段松弛的备选安排 | compass | true |
| `local_flavor` | 本地风味笔记 | 把值得停留的本地餐桌写进旅行记忆 | heart | true |
| `quiet_hours` | 静音时段规划 | 为休息与独处保留不被打扰的时间 | lock | true |

`customizableLimit` 固定 4（后续如需可配置可迁移到 plan 字段，但本期不改接口结构）。

## 4. 后端 API 契约（`/api/v1`）

### 4.1 App 端
- `GET /membership` `@Public`：返回
  ```ts
  {
    plans: MembershipPlanView[];   // enabled=true，按 free 在前 / member 在后
    benefits: MembershipBenefitView[]; // enabled=true，按 sortOrder asc, createdAt asc
  }
  ```
- `GET /membership/me`（需登录）：返回 `MembershipOverview`
  ```ts
  interface MembershipBenefitView {
    id: string; code: string; title: string; description: string;
    icon: string; customizable: boolean; sortOrder: number;
  }
  interface MembershipBenefitPersonalView extends MembershipBenefitView {
    selected: boolean;
  }
  interface MembershipOverview {
    plan: 'free' | 'member';          // 有效方案
    planName: string;
    memberUntil: string | null;        // ISO；长期有效为 null
    dailyGenerateLimit: number;
    generatedToday: number;
    customizableLimit: number;         // 4
    selectedCodes: string[];           // 当前用户已选且仍启用的可定制 code
    benefits: MembershipBenefitPersonalView[]; // 所有启用权益，含 selected
  }
  ```
  免费用户也可读取概览（benefits 全为 selected=false，便于展示与锁定态）。
- `PUT /membership/me/benefits`（需登录）：Body `{ codes: string[] }`
  - 非有效会员 → `MEMBERSHIP_REQUIRED`（403）。
  - 去重后最多 4 个，超出 → `MEMBERSHIP_BENEFIT_LIMIT`（400）。
  - 每个 code 必须存在、enabled 且 customizable，否则 `MEMBERSHIP_BENEFIT_INVALID`（400）。
  - 事务替换当前用户的选择；返回最新 `MembershipOverview`。

### 4.2 管理台（`travel-companion-console` 后端）
- `GET /membership/plans`：全部方案（含停用），返回 `MembershipPlanView[]`。
- `PUT /membership/plans/:code`：Body
  `{ name, tagline?, description?, priceCny, periodDays, dailyGenerateLimit, enabled }`
  - `code` 仅允许 `free` / `member`；方案不存在时按 code 创建（upsert）；校验 `name` 1–64，`priceCny` 0–1,000,000 整数，`periodDays` 0–3650 整数，`dailyGenerateLimit` 1–10000 整数；返回更新后的方案。
- `GET /membership/benefits`：全部权益（含停用），按 `sortOrder asc, createdAt asc`。
- `POST /membership/benefits`：Body `{ code, title, description?, icon?, customizable?, enabled?, sortOrder? }`；code 重复（PG 23505）→ `MEMBERSHIP_BENEFIT_CODE_EXISTS`（409）；返回新建项。
- `PATCH /membership/benefits/:id`（ParseUUIDPipe）：Body 同创建但**不含 code**（全部可选字段），校验长度/范围，返回更新项；不存在 → `COMMON_NOT_FOUND`。
- `DELETE /membership/benefits/:id`：事务删除 selection 再删 benefit，返回 `{ id }`；不存在 → `COMMON_NOT_FOUND`。
- `PATCH /users/:id/plan` 扩展 Body：`{ plan: 'free'|'member', memberUntil?: string | null }`（`@IsOptional() @IsISO8601()`）。
  - `plan=member`：若显式传 `memberUntil`，则采用（传 `null` 表示长期）；未传时若用户当前有效会员保留现有 `memberUntil`，否则按当前 member 方案 `periodDays` 计算（`<=0` 则 null）。
  - `plan=free`：清空 `memberUntil`。
  - `ConsoleUserView` 增加 `memberUntil: string | null`、`effectivePlan: 'free' | 'member'`，列表与 change 返回同步。
- 新增错误码（`ErrorCode` + `ErrorHttpStatus`，App 三包 `errors.*` 同步）：
  - `MEMBERSHIP_REQUIRED` 403
  - `MEMBERSHIP_BENEFIT_LIMIT` 400
  - `MEMBERSHIP_BENEFIT_INVALID` 400
  - `MEMBERSHIP_BENEFIT_CODE_EXISTS` 409
- 控制器放在 `apps/app/src/membership/`（App 端 `/membership`）和 `apps/console/src/membership/`（管理端 `/membership`）；DTO 用 class-validator。注意 `@Public()` 仅标记 App 的 `GET /membership`；管理端全局守卫为 admin，无需也不能标 public。

## 5. App 端要求（`travel-companion-app`）

### 5.1 API / 类型
`src/api/types.ts` 增加 `MembershipBenefitView`、`MembershipBenefitPersonalView`、`MembershipPlanView`、`MembershipOverview`（字段同上）；`src/api/index.ts` 增加：
```ts
export const membershipApi = {
  catalog: () => alovaInstance.Get<{ plans: MembershipPlanView[], benefits: MembershipBenefitView[] }>('/membership', { meta: { silent: true } }),
  me: () => alovaInstance.Get<MembershipOverview>('/membership/me'),
  saveBenefits: (codes: string[]) => alovaInstance.Put<MembershipOverview>('/membership/me/benefits', { codes }),
}
```

### 5.2 新页面 `src/subUser/membership/index.vue`
- `definePage({ name: 'membership' })`；`router/index.ts` 的 `PROTECTED` 加入 `membership`（以及 profile，见另一文档）。
- 视觉：Nocturne；`NcHero size="page" back` 标题用 `membership.heroTitle`（如「每一程，都被照顾。」），副标题 `membership.heroSubtitle`，ghost `Member`，media `/static/nocturne/gurney.jpg`；主体 `.nc-wrap` 上移。
- 数据：`onShow` 调 `membershipApi.me()`（登录后）；loading / 失败（NcEmpty + retry）/ 成功三态；onPullDownRefresh 可选，保持简单。
- 结构：
  1. **当前方案卡**（深墨渐变或白瓷主卡，沿用 Nocturne）：方案名 `overview.planName`；会员状态标签（`membership.memberActive` / `membership.freePlan`）；有效期（`memberUntil` 格式化日期，长期 `membership.longTerm`）；今日生成额度进度 `generatedToday / dailyGenerateLimit` 与细进度条（中性墨条，非彩色）。
  2. **方案说明区**：从 `membershipApi.catalog()` 或 `me` 无法拿到 plans？`me` 没有 plans；页面可用 `catalog()` 获取 enabled plans 展示会员方案卖点与展示价（`membership.priceLine`：如 `¥{price} / {days} 天`，price 0 则 free），当前方案高亮。简化：只显示 member plan 的 tagline/description/price（免费/会员均可看到）。
  3. **权益列表**：`overview.benefits` 每项卡片行：Wot icon（`item.icon`）+ title + description；右侧状态：
     - 非可定制：已包含（会员显示 `membership.included` / 免费显示锁或 `membership.memberOnly`）。
     - 可定制：复选框/圆角开关；会员可点击切换（本地暂存 ≤4，超出给 toast `membership.limitReached`，再次点击取消）；非会员点击给 toast `membership.memberOnly` 或禁用锁定态。
  4. **保存定制**：仅会员且存在可定制权益时显示保存按钮（主按钮）；无改动禁用；调 `saveBenefits(selectedCodes)`，成功更新 `overview` 并 toast，失败回滚或保留本地选择 + toast。保存后 `userStore.refresh()` 可刷新额度（可选）。
  5. **非会员 CTA**：卡片说明「联系运营开通会员」+ 按钮/文本 `membership.contactCta`（点击复制说明或 toast `membership.contactHint`，不打开外部链接/不伪造支付）；会员无需 CTA。文案必须与「运营发放」现实一致。
- 可选的免费方案预览：非会员看到会员权益列表为预览锁定态即可，不做支付按钮。
- 文案三包同步：`membership.*`、`errors.MEMBERSHIP_*`。键建议：`heroTitle / heroSubtitle / currentPlan / memberActive / freePlan / longTerm / expiresOn / todayUsage / benefitsTitle / benefitsDesc / customizableTitle / customizableDesc / customizeLimit / included / memberOnly / limited / save / saved / contactCta / contactHint / loadFailed / retry` 等。

### 5.3 「我的」页入口
- 「我的」页菜单增加「会员中心」行（tap → `router.push({ name: 'membership' })`），右侧显示 `mine.member` / `mine.free` + 箭头；原硬编码权益块移除（见 profile 文档）。
- 保持当前方案/额度数据来自 `user.profile`；会员页返回后 `onShow` 已有 `user.refresh()` 更新。

## 6. Console 前端要求（`travel-companion-console`）

- `src/api/apiDefinitions.ts`（由 `alova gen` 生成）增加：
  - `membership.plans` GET `/membership/plans`
  - `membership.savePlan` PUT `/membership/plans/:code`（调用时 id 传 code）
  - `membership.benefits` GET `/membership/benefits`
  - `membership.createBenefit` POST `/membership/benefits`
  - `membership.updateBenefit` PATCH `/membership/benefits/:id`
  - `membership.removeBenefit` DELETE `/membership/benefits/:id`
- `src/api/index.ts` 增加 `MembershipApi`（上述方法）并挂到 `api.membership`；`src/types/console.ts` 增加 `MembershipPlan`、`MembershipBenefit`、`MembershipBenefitInput`，`ConsoleUser` 加 `memberUntil: string | null`、`effectivePlan: UserPlan`。
- 新页面 `src/app/(admin)/membership/page.tsx`：管理台自有风格（Tailwind + 现有 shadcn/ui 组件，不套 App 的 Nocturne 移动风格）。页面两段：
  1. **方案配置**：free / member 两张卡片表单，可编辑 name、tagline、description、priceCny、periodDays、dailyGenerateLimit、enabled；保存调 `api.membership.savePlan({ id: code, body })`；成功 toast 并刷新；加载/错误/保存中状态。
  2. **权益目录**：卡片/表格列出所有权益（含停用），展示 icon、title、description、customizable、enabled、sortOrder；支持新增、编辑（dialog/modal 表单）、启停开关、删除确认（`confirmProvider` 或现有 confirm 模式）；校验必填 code/title，错误 toast；空列表有引导。
- `src/config/nav.ts` 增加 `{ href: "/membership", labelKey: "nav.membership", icon: <lucide e.g. Gem/Crown>, exact: false }`；`src/i18n/zhCN.ts` 增加 `nav.membership` 与页面所需文案（沿用单文件字典）。
- 用户页可保持现有 plan 设置（后端自动计算有效期）；如展示 `memberUntil` 列则格式化日期，未知显示「长期 / —」。确保 `tsc`/Next build 通过。
- 不做支付/订单界面。

## 7. 验收
- 后端：`pnpm build`、`pnpm lint` 通过；`db:init` 在开发库同步新表/列并幂等 seed；curl 验证 `GET /membership`、`GET /membership/me`（free/member）、`PUT /membership/me/benefits`（非会员 403、超 4 个 400、非法 code 400、会员成功并回读）、管理端方案 PUT、权益 CRUD、`PATCH /users/:id/plan` 到期时间规则、引用 4.1 错误码。
- App：`pnpm type-check`、`pnpm lint`、`pnpm build:h5`、`pnpm build:mp-weixin` 通过；会员页浏览器实测（登录态）三种方案状态、保存定制权益、错误/加载态、无旧蓝色；中文三包无缺键。
- Console：`pnpm build` / `pnpm lint` 通过；会员配置页能读取、保存方案、增改删/启停权益；刷新后持久化；无 UI 溢出。
- 验收通过后把接口示例写入本文件末尾或实现说明，便于后续维护。

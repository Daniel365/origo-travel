# 会员规格与角色关系、访客防薅羊毛与目的地知识库增量源技术方案

> 日期：2027-01-01
> 状态：已评审定稿（随文档同步执行）
> 前置文档：`docs/guest-roles-and-db-naming.md`、`docs/destination-kb-data-sources.md`

本文回答三个问题并给出落地契约：
1. 会员规格（`membership_plan`）要不要和角色（`app_role`）关联？设两个角色是否合适？访客能否充当「免费板块」的角色？
2. 如何防「反复开访客 / 反复注册小号」薅免费生成额度？
3. 目的地知识库除飞猪/携程/去哪儿抓取外，还有什么更靠谱的数据源建议？哪些直接落地？

---

## 1. 会员规格与角色：三层解耦 + 可选「附赠角色」弱关联

### 1.1 先把三个被混用的概念拆开

| 概念 | 载体 | 回答的问题 | 变化时机 | 不该做什么 |
|---|---|---|---|---|
| **主体身份** | JWT `pt`（`guest` / `user`）+ `app_guest` / `app_user` 表 | 你是谁？是不是正式账号？ | 注册/登录/访客合并 | 不存进角色表 |
| **角色（RBAC）** | `app_role` + `app_user.role_ids` + `permissions` | 你能**做什么操作**（发帖、评论、生成、运营权限） | 管理员手动分配、注册默认授予、套餐附赠 | 不承载价格、周期、到期时间 |
| **会员规格（套餐）** | `membership_plan`（`code` 主键：`free`、`member`、未来 `pro`…）+ `app_user.plan/plan_code/member_until` | 你**享有什么商业权益与配额**（每天几次、PDF 导出、专属模板） | 购买、续费、升降级、`member_until` 到期 | 不通过「增删角色」表达过期 |

**为什么规格不要和基础角色强绑定（1:1 同步）？**
- 会员有续费、退款、升降级、`member_until` 到期，且代码里已有唯一事实源 `resolveEffectivePlan({ plan, memberUntil })` 实时计算生效套餐。如果再用角色同步一遍，就会出现「会员已过期但角色忘了删」或「角色删了但 `plan` 还是 `member`」的双写不一致。
- 现在 `membership_plan` 是可多规格扩展的（`code` 主键，参考 shen-quan 卡/规格模式）。如果每个规格都造一个角色，规格从 2 个扩到 10 个（月卡/季卡/年卡/家庭卡/学生卡）时，角色表会被计费规格污染。

### 1.2 「设立两个角色」+「访客充当免费板块角色」的结论

**设立两个内置角色：`GUEST` 和 `USER`。** 但不把 `GUEST` 等同于「免费注册用户角色」，而是让 `GUEST` **充当「免费体验板块（未注册试用）」的角色**。

| 内置角色 | code | type | 定位 | 默认权限码 `permissions` |
|---|---|---|---|---|
| **访客（免费体验）** | `GUEST` | `guest` | **免费体验板块角色**：未登录用户可浏览公开内容、体验一次生成、查看自己生成的行程 | `content:read`、`trip:generate`、`trip:read-own` |
| **注册用户** | `USER` | `normal` | **正式用户基础角色**：所有注册用户默认持有（含免费版与付费会员），免费/付费差异交给套餐配额 | 上述 3 个 + `trip:manage`（清单/优化/删除等管理）+ `circle:write`（发帖）+ `circle:comment`（评论）+ `circle:interact`（点赞/收藏）+ `circle:upload`（发帖传图）+ `member:purchase`（购买会员） |

**为什么访客不直接挂「免费注册用户（FREE）」角色？**
- 如果两个角色是 `FREE` 和 `VIP`，且访客也用 `FREE`：一旦运营给「免费用户」放开评论或传图权限，**未登录访客自动跟着获得发帖/评论权限**（权限泄漏）。
- 如果把访客单独放 `GUEST`、免费用户放 `FREE`、付费放 `VIP`，那用户一付费就得换角色、一过期又得切回 `FREE`，回到强绑定老问题；而且免费用户和付费用户的权限差异（能不能多生成 50 次）本质是**配额差异**，不是**功能权限差异**。
- 所以最优解就是 **两个内置角色 `GUEST`（体验板块）+ `USER`（正式用户）**：权限按业务能力定义（`trip:generate` 访客和注册用户都有，但访客背后走 `consumeTrial` 终身 1 次配额，注册用户走套餐每日配额——**权限管入口，配额管数量**）。

**权限落地后运营能直接得到什么能力？**
- 在「用户角色」页把 `GUEST` 角色的 `trip:generate` 权限取消勾选 → 全站访客立即不能免费生成（无需改环境变量重启），访客仍可浏览内容。
- 权限校验走统一的 `@RequirePermission('...')` + 全局 `AppPermissionGuard`（在 `ActiveUserGuard` 之后执行），权限缓存 30s（改角色后最多 30s 生效，本机内存 Map 缓存 + TTL）。

### 1.3 会员规格与角色的「可选弱关联」：附赠角色 `grant_role_code`

- 两个默认规格 `free` / `member` 的 `grant_role_code` 均为 `NULL`（不靠角色表达免费或会员身份）。
- 新增字段 `membership_plan.grant_role_code varchar(64) NULL`（存 `app_role.code`，关联启用中的普通角色）。
- 生效规则：`resolveEffectivePlan(user)` 为 `member` 且当前套餐规格（`planCode` 优先，否则 `member` 默认行）配置了 `grant_role_code` 时，该角色对应的 `permissions` **并入用户有效权限集（只增不减）**。用户 `memberUntil` 到期后，有效套餐回到 `free`，附赠权限自动失效——**零定时任务、零角色回收脏数据**。
- 典型用途：运营新增一个「创作者联名卡」规格（`code='creator_card'`），在会员配置里选择「附赠角色 = `CREATOR`」，用户买卡即获得创作者专属功能权限，到期自动失去。

### 1.4 角色模型配套改动
- `app_user` 新注册用户自动写入 `USER` 角色的 `roleIds`（注册时在 `users.create` 里带上 `roleIds: [userRole.id]`）。
- `AppRolesService.update` 修正：内置角色（`GUEST`/`USER`）允许编辑 `permissions` 和 `name`/`description`，仍禁止改编码、禁止禁用、禁止删除；非内置角色正常编辑。
- 新增接口 `GET /app-roles/permission-options`（返回权限目录 `[{ code, label, group }]`），供后台角色编辑勾选权限点。
- 配额查询兼容：`QuotaService` 的 `limitFor` 仍按套餐规格读 `daily_generate_limit`（角色不承载次数）。

---

## 2. 访客防薅羊毛安全机制（纵深四层）

现状审计出的三个真实漏洞（代码实测确认）：
1. `guest/create` 的 `deviceId` 完全由客户端传入（任意 16–128 位字符串），脚本随机生成 `deviceId` 即可绕过 `device_id_hash` 去重；当前仅限制单 IP 每小时建 20 个访客（`GUEST_CREATE_IP_LIMIT=20`），批量建号门槛极低。
2. 访客试用虽然有单 IP 每日 5 次消耗上限（`GUEST_IP_DAILY_TRIAL_LIMIT=5`），但换代理 IP 池即可翻倍放大；且同一 IP 下的不同访客没有指纹/设备维度交叉校验。
3. **更大的成本洞**：注册用户免费版每天 3 次（`membership_plan.free.daily_generate_limit=3`）只按 `userId` 记 Redis 计数，攻击者无限注册新邮箱账号就能无限刷每天 3 次 AI 生成（AI 推理是真金白银的成本）。`app_user` 目前也没有记录注册 IP 与设备哈希。

### 2.1 第一层：可信设备指纹与访客复用（防换 `deviceId` 重开）
- 客户端新增稳定设备指纹 `deviceFingerprint`：
  - H5：由 `navigator.userAgent` + `screen.width×height×colorDepth` + `Intl.DateTimeFormat().resolvedOptions().timeZone` + `navigator.hardwareConcurrency` + 持久化安装随机 ID 组合后经 SHA-256 哈希（不上传屏幕原始指纹以外的敏感信息，服务端再做一次带服务端盐 `DEVICE_HASH_SALT` 的 SHA-256 存储，双哈希不可逆还原）。
  - App/小程序：沿用持久化 `deviceId` + 设备平台信息生成指纹。
- `app_guest` 新增列：`fingerprint_hash varchar(64) NULL`（普通索引）+ `device_id_hashes jsonb NOT NULL DEFAULT '[]'`（记录该访客历史上绑过的设备哈希，最多留最近 5 个）。
- `createOrReuse` 查找顺序改为：
  1. 按 `deviceIdHash` 找 active、未过期、未转正访客 → 命中直接复用（续期 `expiresAt`）；
  2. 未命中则按 `fingerprintHash` 找最近 30 天内创建、active、未过期、未转正访客 → **复用该访客（额度不重置）**，把新 `deviceIdHash` 追加进 `device_id_hashes`（超过 3 个不同设备哈希视为异常轮换，记录风险但仍限在原额度内）；
  3. 两者都未命中才创建新访客（同时限制同指纹 1 小时内最多创建 2 个不同访客主体，Redis `rl:guest-fp-new:{fpHash}`）。

### 2.2 第二层：IP/网段/指纹多维限流 + 防伪造 `X-Forwarded-For`
- 限流参数默认值收紧（均可用 env 覆盖）：
  - 单 IP 建访客：`GUEST_CREATE_IP_LIMIT`（每小时）由 **20 降为 5**；
  - 单 IP 每天新访客数：新增 `GUEST_CREATE_IP_DAILY_LIMIT` 默认 **10**（按自然日计数）；
  - 单 IP 每日访客试用消耗：`GUEST_IP_DAILY_TRIAL_LIMIT` 默认 **5**（保留）；
  - 单 `/24` 网段每日新访客数：新增 `GUEST_CREATE_SUBNET_DAILY_LIMIT` 默认 **30**（防内网/代理池连续 IP 轮换）；
  - 单指纹每天累计访客试用消耗：新增 `GUEST_FP_DAILY_TRIAL_LIMIT` 默认 **3**（在 `consumeTrial` 里和 `guest`/`ip` 一起做原子预扣，失败成对回滚）。
- 可信代理 IP：检查 `apps/app/src/main.ts` 的 Fastify `trustProxy` 配置——只有显式设置 `TRUST_PROXY=true`（生产在 Nginx 后）才信任 `X-Forwarded-For`，默认不信任外部伪造头部（防止改个 header 就绕开全部 IP 限流）。

### 2.3 第三层：注册防刷 + 免费套餐「设备/IP 共享配额桶」（堵小号刷 3 次/天）
- `app_user` 新增列：
  - `register_ip varchar(64) NULL`（注册来源 IP）
  - `register_device_hash varchar(64) NULL`（注册时设备/指纹哈希）
  - `risk_flag varchar(16) NOT NULL DEFAULT 'normal'`（`normal` | `restricted`）
- `auth/register` 风控：
  - 单 IP 每小时注册上限 env `REGISTER_IP_HOURLY_LIMIT` 默认 **6**（原为硬编码 20）；
  - 单设备哈希每天注册上限 env `REGISTER_DEVICE_DAILY_LIMIT` 默认 **3**（Redis `rl:reg-device:{deviceHash}:{date}`）；
  - 把 `registerIp` 和 `registerDeviceHash` 落库到 `app_user`；若携带 `guestToken` 合并访客行程，同时继承访客指纹关联。
- 免费套餐共享配额桶（扩展 `QuotaService`）：
  - 付费生效用户（`effectivePlan === member`）：仍只按用户自身计 `dailyGenerateLimit`（不因为和同事共用一个办公 IP 而被误伤，也不受设备共享桶影响）。
  - 免费用户（`free`）：除了现有 `quota:gen:{userId}:{date}`（按套餐 3 次/天）外，额外同时预扣两个桶，任一超限整体回滚并抛 `TRIP_GENERATE_LIMIT_REACHED`（前端已有对应会员引导弹窗，无需改交互文案体系）：
    - 设备桶 `quota:gen-device:{deviceHash}:{date}`，上限 `FREE_DEVICE_DAILY_LIMIT` 默认 **6** 次/天（有 `deviceHash` 时生效）；
    - IP 桶 `quota:gen-ip:{ip}:{date}`，上限 `FREE_IP_DAILY_LIMIT` 默认 **20** 次/天（`0` 表示关闭）。
- 风险标记 `risk_flag = restricted`：在 `TripsService.generate` 前置检查，直接拒绝生成并抛 `TRIP_GENERATE_LIMIT_REACHED`（或 `COMMON_FORBIDDEN`，取 `TRIP_GENERATE_LIMIT_REACHED` 让前端走既有提示）。

### 2.4 第四层：可插拔人机验证（Turnstile）+ 后台风控可视化
- 人机验证做成**可选钩子**，不破坏本地与内网开发：
  - `CaptchaService.verify({ token, ip })`：仅当 env `CAPTCHA_SECRET_KEY` 非空时启用，向 Cloudflare Turnstile `siteverify` 校验（超时 5s）；未配置 secret 直接放行。`guest/create` 与 `auth/register` 的 DTO 增加可选 `captchaToken?: string` 字段，后台一旦配置密钥即强制生效。
- 后台风控可见、可处置：
  - 访客管理（`/guests`）：列表新增 `fingerprintHash`（前 8 位）与 `sameFingerprintCount`（同指纹未删除访客总数，>1 时前端标黄提示「同指纹多访客」）、`firstIp`/`lastIp` 展示。
  - 用户管理（`/users`）：列表与详情返回 `registerIp`、`riskFlag`；新增接口 `PATCH /users/update-risk/:id`（仅 `ConsoleRole.admin`，参数 `{ riskFlag: 'normal' | 'restricted' }`），用户页增加「限制生成 / 解除限制」按钮（带确认提示）。

---

## 3. 目的地知识库：更多数据源建议与本次直接落地的增量

### 3.1 数据源全景建议（按「合规 × 成本 × 对行程生成价值」排序）

| 优先级 | 数据源 | 覆盖内容 | 费用/门槛 | 合规与注意点 | 本次是否落地 |
|---|---|---|---|---|---|
| **P0** | **Open-Meteo Forecast API** | 未来 16 天温度/降水概率/天气码预报（与已有 5 年历史雨季互补：雨季管长期规划，预报管近期出发） | **免费、免 key** | CC BY 4.0（`sourceMeta` 署名即可） | ✅ 直接接入 |
| **P0** | **Wikipedia REST API（中文优先、英文兜底）** | 国家/城市百科导语、官方主题页链接（补知识库导览与人工维护背景材料） | **免费、免 key**（需自定义 UA） | 文本 CC BY-SA，必须存原文链接并写署名来源；不自动覆盖人工 visa | ✅ 直接接入（写 `tips` 速览 + `sourceMeta`） |
| **P0** | **OpenStreetMap Overpass API** | 景点/体验 POI（名称、坐标、类别、开放时间），解决「目的地有国家没景点 / 景点缺坐标」 | **免费、免 key** | ODbL 1.0，署名 + 注明数据来源；建议人工确认后入库 | ✅ 直接接入（默认产候选清单不污染景点表，`--import-pois` 显式确认才写入） |
| **P1** | **各国/城市旅游局官方开放数据**（如新加坡 STB、香港旅发局 open data、日本 JNTO、英国 VisitBritain 开放资源） | 官方景点介绍、节庆活动日历、城市分区玩法 | 多数**免费**，需登记或标注来源 | 政府开放许可（Open Government Licence 等）比商业 OTA 宽松得多，内容权威且无刷评 | 文档建议，按目标市场逐个适配器接入 |
| **P1** | **高德开放平台 / 腾讯位置服务 POI Web API** | 国内/出境中文 POI 名称、坐标、地址、分类、周边 | 开发者认证有**每日免费配额**（万次量级），需 key | ⚠️ **有持久化缓存与展示协议限制**：适合实时检索、坐标纠偏、联想补全；长期落库做自有库需商业授权 | 文档建议（不默认存全文） |
| **P1** | **OTA 官方联盟/CPS API**（Trip.com/携程联盟开放平台、飞猪开放平台、同程联盟） | 酒店/门票商品实时报价、可订状态、深链跳转 | 企业资质申请，CPS 返佣（平台还能赚钱） | **这才是接 OTA 数据的正道**：官方接口+协议授权+跳转成交，不爬页面、不盗正文；价格只缓存短 TTL 并标「起价」 | 文档建议（运营申请到 `affiliateId` 后接薄适配器） |
| **P2** | **OpenTripMap / Geoapify Places** | 全球景点聚合（融合 OSM+Wikipedia）与评分 | 免费 tier（约 3000–5000 次/天）需 key | 按各自 key 条款署名 | 预留 env `OPENTRIPMAP_API_KEY` 可选适配（无 key 跳过） |
| **P2** | **内部数据飞轮（自己的圈子与行程）** | 用户真实高频组合路线、景点停留时长偏好、收藏率 | 零外部成本、自有数据 | 无版权与合规风险，最贴合本产品用户口味 | 文档建议（二期做聚合任务回填推荐权重） |
| ❌ 不推荐 | 硬爬携程/去哪儿/飞猪攻略正文与价格页 | 攻略长文、UGC 点评 | 滑块/设备指纹/封 IP 成本高 | 违反用户协议 + 著作权风险 + 反不正当竞争风险；维护脆 | 不做 |

### 3.2 本次 kbSync 落地扩展
`scripts/kbSync.ts` 扩展 `--sources` 支持：`wikidata,wikivoyage,consular,climate,fx,wikipedia,forecast,osm`（默认开启全部免 key 源，`--only=MY` 指定国家）。

- **新源 1 `wikipedia`**：用 Wikidata 返回的 `wikipediaTitle`（或搜索 `w/api.php?action=query&list=search`）调 Wikipedia REST `api/rest_v1/page/summary/{title}`，抓中文站点失败再试英文；产出 `tips` 项 `{ label: '百科速览', value: 摘要前 220 字 }` 与 `sourceMeta.wikipedia`（含 `source: 'Wikipedia (CC BY-SA)'`、`sourceUrl`、原文链接）。
- **新源 2 `forecast`**：Open-Meteo `/v1/forecast?daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=7`，产出 `tips` 项 `{ label: '近期天气参考', value: '未来7天 24~31°C，降雨概率均值 45%…' }`（标注「参考预报，出行前复核」）与 `sourceMeta.weatherForecast`。
- **新源 3 `osm`**：Overpass 查询目的地代表坐标附近 `tourism~"attraction|museum|viewpoint"` 节点，按 Wikidata 链接/名称过滤取 Top 20；写入草稿 `raw.osmPois` 并在 `sourceMeta.osm` 记计数。**默认不写 `attraction` 表**；加 `--import-pois` 时按 `destination_code` 匹配 `code` 前缀 + `name` 去重写入 `attraction`（带 `lat`/`lng`/`openingHours`/`sourceUrl` 及 `sourceMeta.osm` 的 ODbL 署名）。
- 白名单合并策略：`tips` 中只按「固定 label 前缀（百科速览 / 近期天气参考）」替换对应条目，**保留人工维护和其他来源的 tips 不丢**（`fxTip` 同理复用固定 label 替换逻辑），`visa` 永不自动覆盖。

---

## 4. 数据库迁移与回滚

新增迁移脚本：`origo-travel-backend/scripts/sql/role-plan-guest-security-2027.sql`（幂等、可重复执行）：
- `app_guest`：`ADD COLUMN IF NOT EXISTS fingerprint_hash varchar(64)`、`ADD COLUMN IF NOT EXISTS device_id_hashes jsonb NOT NULL DEFAULT '[]'::jsonb`，建 `fingerprint_hash` 索引，回填 `device_id_hashes = jsonb_build_array(device_id_hash)` 给空数组的历史行；
- `app_user`：`ADD COLUMN IF NOT EXISTS register_ip varchar(64)`、`register_device_hash varchar(64)`、`risk_flag varchar(16) NOT NULL DEFAULT 'normal'`；
- `membership_plan`：`ADD COLUMN IF NOT EXISTS grant_role_code varchar(64)`；
- `app_role`：幂等 upsert 内置 `USER` 角色（`code='USER'`, `type='normal'`, `built_in=true`），并给 `GUEST` 与 `USER` 补默认 `permissions`（若仍为空数组）；给存量 `app_user` 中 `role_ids` 为空或未含 `USER` 的行回填 `USER` 角色 id（用 `jsonb_build_array` 合并去重或简单 `CASE WHEN role_ids = '[]' THEN ...`）。

回滚：代码回滚后字段保留不报错（均为新增可空/带默认值列）；如确需回滚表结构，脚本内注释附 `DROP COLUMN` 语句（生产不建议执行，避免丢风控记录）。

## 5. 契约变更清单（前后端对齐）

| 端 | 方法/路径 | 变更 |
|---|---|---|
| app | `POST /guest/create` | 请求体加可选 `deviceFingerprint`；响应不变（仍复用/返回 guest session） |
| app | `POST /auth/register` | 请求体加可选 `captchaToken`、`deviceFingerprint`；内部限流收紧并默认赋 `USER` 角色 |
| app | `POST /trips/generate` & `generate/stream` | 加 `@RequirePermission('trip:generate')`（GUEST 与 USER 默认均含），并接入免费设备/IP 共享桶 |
| app | `circle` 发帖/评论/点赞收藏/上传 | 加对应 `@RequirePermission('circle:write'/'circle:comment'/'circle:interact'/'circle:upload')` |
| console | `GET /app-roles/permission-options` | 新增：返回权限目录 |
| console | `PUT /app-roles/update/:id` | 内置角色现在允许修改 `permissions` |
| console | `PATCH /users/update-risk/:id` | 新增：`{ riskFlag: 'normal'\|'restricted' }`，仅 admin |
| console | `GET /users/list` 与 `details` | 返回项新增 `registerIp`、`riskFlag` |
| console | `GET /guests/list` | 返回项新增 `fingerprintHash`、`sameFingerprintCount`、`firstIp`、`lastIp` |
| console | `membership` plans create/update/save | 新增可选 `grantRoleCode: string \| null` |

- 权限错误分两层精确返回：
  - 访客主体访问未加 `@AllowGuest()` 的登录专属接口（如圈子发帖/评论）：由 `JwtAuthGuard` / `ActiveUserGuard` 返回 **HTTP 401 + `AUTH_GUEST_NOT_ALLOWED`**（前端 `handlers.ts` 识别为访客 401，只清访客凭证不跳登录页，弹「访客暂不支持该操作，登录后即可使用」三语文案）。
  - 正式用户（或已登录主体）缺少 `@RequirePermission(...)` 所需权限点：由 `AppPermissionGuard` 返回 **HTTP 403 + `APP_PERMISSION_DENIED`**（弹「当前角色暂无此功能权限」）。
  - 访客 token 过期/访客已转正合并：返回 HTTP 401 + `AUTH_GUEST_INVALID`，前端自动清理旧访客 token 并在下次操作时重新建访客。

---

## 附：本轮执行与验收记录（2027-01-01）

### 交付清单
- **DB 迁移** `origo-travel-backend/scripts/sql/role-plan-guest-security-2027.sql`（本地 `travel` 库已执行，幂等）：
  - `app_role` 新增内置角色 `USER`（注册用户，`normal`），内置角色共 `GUEST` + `USER` 两个；`app_user.role_ids` 自动补挂缺失的 `USER` 角色 ID。
  - `membership_plan` 新增 `grant_role_code varchar(64)`。
  - `app_user` 新增 `register_ip`、`register_device_hash`、`risk_flag`（默认 `normal`）。
  - `app_guest` 新增 `fingerprint_hash`、`device_id_hashes`（jsonb），并为 `fingerprint_hash` 建索引。
- **权限模型与关联**（`libs/middleground/src/auth/`）：
  - 统一 9 个权限点目录 `APP_PERMISSION_OPTIONS`；`GET /app-roles/permission-options` 提供给角色抽屉勾选。
  - `AppAccessService` 计算用户有效权限 = 持有 `roleIds` 对应启用角色权限并集 + 当前生效会员套餐 `grantRoleCode` 指向角色的权限并集（套餐到期自动失效，无需回收角色）；缓存 TTL 2 秒，保证管理端修改权限后 App 端快速生效。
  - `@RequirePermission(...)` + `AppPermissionGuard` 覆盖行程生成（`trip:generate`）与圈子发帖/评论/点赞收藏/上传；权限不足返回 403 `APP_PERMISSION_DENIED`；权限不够或访客访问非访客接口由 `ActiveUserGuard` 拦截。
  - 内置 `GUEST`（`content:read`、`trip:generate`、`trip:read-own`，无圈子写权限）与 `USER`（基础全量权限含 `circle:write`、`member:purchase` 等）保护：`code`/`type`/`status` 锁定，不可删除、不可停用（内置角色仍允许改名称/说明/权限点，`status` 校验已修正为对比 `role.type` 而非硬编码 `guest`）。新注册用户自动写入 `USER` 角色到 `role_ids`。
  - 会员套餐 CRUD 支持 `grantRoleCode`（修复了 `POST /membership/plans/create` 的 `createPlan` 遗漏持久化 `grantRoleCode` 的问题；`savePlan` 已同步支持）。
- **防薅羊毛安全机制**：
  - 访客创建支持服务端接收 `X-Device-Fingerprint`（App `deviceFingerprint.ts` 生成跨平台非侵入式特征哈希，通过请求层与 SSE `fetch` 请求头全局携带）与 `X-Device-Id`；IP 小时建访客限流（`GUEST_CREATE_IP_LIMIT`）、同指纹新建主体频率限制、单访客最多关联 3 个 `deviceId` 哈希，同指纹新建 `deviceId` 优先找回已有未过期未转正访客。
  - **额度继承防重开**：同一指纹或同一 `deviceId` 的既往访客只要已消耗过试用次数，之后同指纹/同设备新建的访客直接继承已消耗状态（`trialUsedCount = trialLimit`），即便旧访客已转正合并注销也拿不到第二次免费生成。
  - 访客试用原子扣减 + IP 日试用上限 `GUEST_IP_DAILY_TRIAL_LIMIT`（默认 5）。
  - 注册防批量：密码/隐私协议校验、邮箱或微信身份唯一、IP 小时注册上限 `REGISTER_IP_HOURLY_LIMIT`（默认 6）、设备日注册上限 `REGISTER_DEVICE_DAILY_LIMIT`（默认 3，Redis `limit:` 前缀计数）；支持可选 Turnstile/人机校验配置（`CaptchaService` 按 env 开关）。
  - **免费用户共享配额桶**：免费套餐生成除用户个人日上限 `membership_plan.daily_generate_limit`（默认 3）外，叠加设备级日桶 `FREE_DEVICE_DAILY_LIMIT`（默认 3）和 IP 级日桶 `FREE_IP_DAILY_LIMIT`（默认 20），多小号同设备/同 IP 共享额度；任一环节超限回滚已扣减的所有计数器。
  - 风控处置：用户 `risk_flag = restricted` 时直接禁止生成；管理端 `PATCH /users/update-risk/:id`（admin/operator 按后端权限守卫）手动限制/解除。
- **管理端 UI**：`/app-roles` 权限点分组勾选抽屉 + 内置角色锁定提示；`/membership` 套餐表单「附赠角色（可选）」下拉（非 guest 且启用的角色，可清空）；`/users` 新增注册 IP、`生成风控` 列与「限制生成/解除限制」确认操作；`/guests` 新增指纹哈希列、同指纹 `×N 疑似换设备号重开` 预警 Badge 与首次 IP 列。
- **顺手修复的 App 存量缺陷**：`profile/index.vue` 微信绑定/解绑此前未传后端必填的 `password`（运行必 400），已改为弹窗输入当前密码后提交 `password` 参数。

### 验收结果
- `npm run check`（工作区只读）：`app` / `console` / `backend` 全部通过（0 error）。
- 后端接口自动化冒烟 **25/25 PASS**（脚本覆盖：内置 GUEST/USER 权限集、权限目录接口、内置角色禁停用/禁删除/内置 USER type=normal 正常编辑、访客无发帖权限拦截、移除 USER `circle:write` 后普通用户 403 `APP_PERMISSION_DENIED`、套餐 `grantRoleCode` 新建持久化及生效后恢复发帖权限并还原基线、访客免费 1 次生成成功与同指纹换 deviceId 额度不重置、转正后同指纹重建访客继承 0 试用额度、同设备 2 个免费账号共享设备日配额桶第 4 次被拦、风控 `riskFlag` 限制与解除、用户列表新字段返回）。
- ego-browser 实机验证：四个页面（角色/会员/用户/访客）正常渲染，内置角色权限分组抽屉（560px 贴右、分组计数、内置提示）正常打开；`附赠角色` 下拉、`生成风控` 与 `注册 IP` 列、`指纹哈希` 列与 `×2 疑似换设备号重开` Badge 均在真实 DOM 中确认。

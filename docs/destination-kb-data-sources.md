# 目的地知识库外部数据源评估与技术方案（需求 5）

> 状态：方案定稿且代码已落地验收（2027-01-01 实跑验证通过）。
> 目标：评估「飞猪、携程、去哪儿等 OTA 抓取 vs 第三方 API」用于目的地知识库（`destination_country`、`destination_attraction`）的可行性，给出合规、稳定、可落地的数据通道与代码实现。

---

## 1. 结论先行

1. **飞猪 / 携程 / 去哪儿不能直接当知识库爬虫数据源**：
   - 三家都**没有面向公众开放的知识库内容/POI 详情 API**；官方开放平台（携程/去哪儿 `openapi.ctrip.com`、飞猪淘宝开放平台 `open.fliggy.com` / `open.taobao.com`）全部围绕**交易分销**（机/酒/门票预订下单、佣金结算），需企业资质、保证金/预存、分销备案，飞猪商品/库存/价格接口还要求申请白名单。
   - 商品化公开 API（聚合数据、APISpace、极速数据等国内平台）只有身份证/天气/快递/黄历等通用接口，**没有携程/飞猪/去哪儿 POI 数据库**；第三方非官方封装如 Apify 携程酒店 Actor、RapidAPI 非官方携程接口，本质是别人代跑的爬虫：按结果计费（约 $1–3 / 1k results，另有平台订阅起步价）、随时失效、产出字段结构不稳定。
   - 法务风险明确：中国《反不正当竞争法》**2025-10-15 施行修订版新增第十三条第三款**（专门规制「数据搬家/不正当获取使用其他经营者合法持有的数据」），叠加 OTA 用户协议与 robots 协议、平台对爬虫持续投入的风控封禁（滑块/极验/设备指纹/IP 池封禁）。即便技术上抓到门票标题，**详情正文、点评、图片版权**也都归平台/作者，直接灌入我们自己的知识库做展示风险最高。
2. **OTA 数据真正值钱的部分是「交易与动态商业信息」**（实时门票价、可订状态、库存、退改规则、评分人数、榜单），而这类数据 **① 抓过来会过期 ② 知识库表根本不需要存**。正确姿势是把 OTA 放到「**实时交易跳转（CPS 外链）**」位置：知识库管「这是什么、适不适合去、签证/安全/雨季/文化礼仪」，OTA 链接管「实时票价和预订」。
3. **知识库静态/半静态字段应换用 P0 权威开放源 + 官方 API**（免费、有明确 License、字段结构稳定）：
   - **Wikidata**（CC0）：多语言名称/别名/本地名称/坐标/时区/货币代码/ISO 国家码 → 补 `name`/`enName`/`code`/`keywords` 与坐标基准；
   - **Wikivoyage MediaWiki API**（CC BY-SA 4.0，允许 API 批量获取正文）：`zh.wikivoyage.org`（中文不足回退 `en.wikivoyage.org`）的「了解/抵达/交通/安全/文化/购物/气候」章节 → 提炼/参考生成 `visa`（入境政策仍以官方使领馆为准）、`safety`、`tips`（当地礼仪、小费、插座、货币、防坑）；
   - **中国领事服务网安全提醒**（`https://cs.mfa.gov.cn/zggmcg/aqtx/`，公开 HTML 列表页）：`safety` 官方最新提醒标题、日期与原文链接（极高权威、无反爬、HTML 静态可解析）；
   - **Open-Meteo Archive API**（免费非商用/署名、免 Key，可商业需遵守其条款或用于内部计算）：按目的地坐标计算近 5 年历史月均降水量与降水日数 → 自动计算 `rainyMonths`（替代人工拍脑袋填月份）；
   - **Frankfurter / ECB 参考汇率 API**（免费免 Key）：更新 `tips` 中人民币兑换参考汇率；
   - **维基百科 REST / MediaWiki API**（CC BY-SA）：景点一句话简介补充。
4. **可选商业官方 API（后期预算允许再接入，本次预留适配器接口）**：
   - **Google Places API (New)**：SKU 分级计费——Pro（地点详情：评分、营业时间、照片）约 $17 / 1k 请求（有月度免费额度，Essentials 约 $5 / 1k），企业级最稳，字段全（经纬度、营业时间 `regularOpeningHours`、评分、priceLevel）；注意 Google 条款限制缓存时间与导出再展示规则。
   - **Mapbox Geocoding / POI**：地理编码 $5 / 1k（免费 10 万次/月），POI 搜索分级收费；仅适合补坐标与地址，不适合搬评论。
   - **OpenStreetMap Overpass API**：ODbL 免费开源，全球 POI 坐标、开放时间 `opening_hours`、门票 `fee`、官网 `website`；国内 POI 密度弱于高德，但东南亚/日韩/欧美很好用，适合景点坐标/地址/营业时间冷启动（须遵守 ODbL 署名与衍生数据库规则）。
   - **高德地图 Web 服务 API / 腾讯位置服务**：国内 POI 最全、有开放平台免费配额（需企业开发者认证 Key），仅用于国内城市坐标与地址补全；条款禁止未经许可存储/转售其 POI 数据到自建库，因此只用作坐标校验/辅助参考，不作为批量落库来源。
   - **Apify 携程非官方 Actor（仅内部选品侦察，可选开关）**：仅提取门票 `id`、名称、起价、热度排序做运营选品参考，输出草稿到本地文件，**绝不自动写入正式 `destination_attraction` 表**；默认关闭，需显式传 `APIFY_TOKEN` 才执行。

---

## 2. 字段 × 数据源映射表

| 现有字段 | 推荐主数据源 | 辅助源 | 更新频率 | 是否直接入库 |
|---|---|---|---|---|
| `name` / `enName` / `code` / `aliases`(keywords) | Wikidata（CC0）+ 人工核对 | Wikipedia 标题映射 | 一次性 + 低频 | 白名单 `--apply` |
| `visa`（签证政策） | 中国领事服务网 / 外交部 / 目的地移民局官网人工核验（不抓 OTA，不轻信 AI 生成） | Wikivoyage「签证/入境」作线索 | 每季度人工复核 | **不自动覆盖**，只出草稿提示人工填 |
| `safety`（安全提示） | 中国领事服务网安全提醒（标题+日期+链接）+ Wikivoyage Safety 段落参考 | — | 每月/事件驱动 | 安全提醒链接摘要白名单合并 |
| `rainyMonths`（雨季月份） | **Open-Meteo 历史气象 5 年 10–4 月（按实际月均降水量阈值算）自动计算** | — | 每年一次 | `--apply` 白名单 |
| `landing`（入境与落地信息） | Wikivoyage「抵达/机场交通」+ 人工修订 | — | 半年 | 草稿供人工采纳，不盲目覆盖 |
| `tips`（货币/小费/插座/礼仪/汇率） | Wikidata 货币代码 + Frankfurter 汇率 + Wikivoyage 文化与购物段落参考 | — | 季度 | 汇率参考自动更新，其余草稿 |
| 景点 `name` / `city` / `countryCode` / 等级标签 | 现有库 + OSM Overpass（坐标、官网、开放时间线索） | 维基百科简介 | 按需 | 坐标/官网白名单 |
| 景点 `ticket`（参考票价） | 不自动抓 OTA 实时票价；`tips`/描述写「参考价，以 OTA 实时为准」 | — | 人工 | — |
| **实时票价/可订/点评（新增外链能力）** | **携程 / Trip.com / 去哪儿 官方页面或 CPS 联盟跳转链接** | — | 实时由用户点击时查询 | 拼 URL，不抓页面 |

---

## 3. 本次落地的代码改造（执行项）

1. **实体扩展（`destination_country` 与 `destination_attraction`）**：
   - `destination_country` 新增 `source_meta`（`jsonb`，默认 `{}`）：结构 `Record<string, { source: string; sourceUrl?: string; fetchedAt: string; note?: string }>`，按字段名（`safety` / `rainyMonths` / `tips` 等）记录来源、原文链接、采集时间，解决「数据从哪来、多久没核」的黑盒问题。
   - `destination_attraction` 新增可空列：`lat`（float）、`lng`（float）、`opening_hours`（varchar 255）、`source_url`（varchar 512）与 `source_meta`（jsonb），为 OSM/官方源坐标与溯源提供落点。
   - 管理端 Console `Destination` 类型与知识库表单同步展示/编辑 `sourceMeta`（以只读来源标签列表 + 自动填充/手动编辑 URL 备注方式轻量接入）。
2. **独立采集 CLI（不侵入运行时 API 热路径，放在 `origo-travel-backend/scripts/kb/`）**：
   - 入口：`pnpm exec tsx scripts/kbSync.ts`（支持参数 `--only=MY,JP --sources=wikidata,wikivoyage,consular,climate,fx --apply --write`）。
   - 默认**只生成草稿 JSON + Markdown 变更预览**到 `scripts/kb/out/<CODE>.draft.json` 与 `report.md`，不写数据库；
   - 加 `--apply` 时才按白名单字段更新 `destination_country`（绝不自动覆盖 `visa` 正文），自动写 `sourceMeta` 溯源信息；`--only=MY` 可只跑指定 `code`。
   - 数据源客户端（全部走原生 `fetch` + `User-Agent: OrigoTravelKbBot/1.0 (contact: admin@origo.travel)` + 请求间隔限速 ≥1.2s 遵守 Wikimedia User-Agent Policy）：
     - `sources/wikidata.ts`：`wbsearchentities` + `wbgetentities` 提取货币 P38、坐标 P625、时区 P421、别名；
     - `sources/wikivoyage.ts`：MediaWiki `action=query&prop=extracts&explaintext=1`（zh 站失败/过短回退 en 站）拉正文并按 `== 标题 ==` 切分「抵达 / 安全 / 文化 / 购物 / 气候」段落（`getSections` 精确按 section index 拉取，避免整页几万字撑爆）；截断摘要写入草稿；
     - `sources/consular.ts`：拉取 `cs.mfa.gov.cn` 安全提醒公开 HTML 列表页，正则抽取 `<a href>` 标题与日期，按国家中文名匹配最新提醒；
     - `sources/climate.ts`：Open-Meteo Archive（近 5 年 `precipitation_sum`）按首都/主要城市坐标（优先 Wikidata 首都坐标，否则内置常见国首都坐标表兜底）计算月均降水量，月均 >100mm 判为雨季月份，写 `rainyMonths`（1–12 月数字数组）；
     - `sources/fx.ts`：Frankfurter 最新汇率（基准 CNY 或 EUR 换算出 1 单位当地货币 ≈ X CNY）写入 `tips` 汇率草稿行。
3. **OTA CPS / 官方跳转外链（替代爬取实时票价）**：
   - 后端工具 `buildAttractionOtaLinks({ name, city, countryCode })` 生成：
     - 携程：`https://you.ctrip.com/searchsite/?query=<encodeURIComponent(city + ' ' + name)>`（若配置 `CTRIP_ALLIANCE_ID` 则附加 `AllianceID`/`SID` 参数用于 CPS 分佣归因）；
     - Trip.com：`https://www.trip.com/travel-guide/search?keyword=<...>`；
   - 在 `Attractions` 详情/列表响应中返回计算字段 `otaLinks: { ctrip: string; trip: string }`（getter 或 service map，不落库）。
4. **验收**：知识库同步 CLI 至少对 1–2 个真实国家（如 `MY` 马来西亚、`JP` 日本）实跑出草稿 JSON（Wikidata/Wikivoyage/气候/汇率/领事提醒五路真实请求全部拿到结果），`--apply` 演练/执行后 DB 对应行 `source_meta` 正确落库，后端 `tsc`/`build` 与前端 `type-check` 通过。

---

## 4. 合规与安全底线

- 所有自动采集只碰**官方公开 API 与开放授权内容（CC0 / CC BY-SA / 政府公开安全公告）**，客户端带明确 User-Agent 与限速，不伪造浏览器指纹、不绕滑块/验证码、不打 OTA 私有 App 接口。
- Wikivoyage CC BY-SA 内容若直接展示原文摘要，草稿中必须保留 `sourceUrl` 与「来源：维基导游（CC BY-SA 4.0）」标识；用于 AI 提示词上下文时同时注入来源链接。
- 涉及「签证」这种高时效、高误导成本字段：**代码永不自动覆盖人工已审核值**，只输出参考草稿与官方核验链接提醒运营确认。


---

## 5. 落地执行记录（2027-01-01 验收）

1. **已交付代码**：
   - `origo-travel-backend/scripts/kbSync.ts` + `scripts/kb/client.ts`（限速 + 明确 `User-Agent: OrigoTravelKbBot/1.0` + 超时 + 错误容错收集）+ `scripts/kb/sources/{wikidata,wikivoyage,consular,climate,fx}.ts`。
   - npm 命令：`cd origo-travel-backend && pnpm kb:sync -- --only=MY --sources=wikidata,wikivoyage,consular,climate,fx`（默认 dry-run，输出 `scripts/kb/out/<CODE>.draft.json` 与 `report.md`）；追加 `--apply` 仅对白名单字段（`rainyMonths`、汇率参考 `tips` 条目、`keywords` 英文别名、`sourceMeta` 溯源）写入已存在行。支持 `--only=MY` 自动映射 `malaysia` 编码。
   - `Wikivoyage` 改为 `action=parse&prop=sections` + 按 section index 拉取 `prop=text`（中文站有效段落 <3 自动回退英文站），解决 `extracts` 纯文本不含 `==` 标题导致段落切分为空的问题。
   - OTA 外链：新增 `buildAttractionOtaLinks()`（`@travel/core`），app 端 `content/attractions/list` 与 console 端 `attractions/list` 返回 `otaLinks: { ctrip, trip }`（支持 `CTRIP_ALLIANCE_ID` 环境变量分佣归因）；Console 景点页右侧抽屉表单新增 `openingHours`、`sourceUrl`、`lat`、`lng`（`nullableNumber` 空值写 `null`）字段，表格新增「OTA 票价/预订」携程 / Trip.com 跳转列。
   - Console 目的地编辑页（`/destinations/[id]`）新增「数据来源与核验溯源（sourceMeta）」卡片，逐字段展示来源、采集时间、原文链接与备注。
2. **马来西亚实跑结果（真实请求）**：
   - Wikidata：命中 `Q833 Malaysia`，货币 `MYR`、英文别名与首都坐标 `3.1478, 101.6953`（`Q9148` Kuala Lumpur）。
   - Wikivoyage 中文站：精确拉取到 `climate, visa, transport, safety` 四段参考草稿（写入 draft JSON 与 `sourceMeta.travelGuideDraft`，不自动覆盖正文）。
   - Open-Meteo Archive 近 5 年降水：月均 `[228.6, 182.4, 189.4, 303.5, 253.5, 207.2, 146.4, 256, 240.5, 280, 374.2, 410.5]mm`，计算雨季月份为 `[4, 10, 11, 12]`（阈值 100mm 且高于全年月均），已入库。
   - Frankfurter（ECB）汇率：`1 MYR ≈ 1.5949 CNY`，已合并写入 `tips`（标签「货币与汇率参考」），人工原有 tips 保留。
   - `sourceMeta` 落库键：`tips` / `keywords` / `rainyMonths` / `travelGuideDraft`，`visa` 正文条数（5 条）保持不变，未误改。
3. **实跑发现的站点现状（如实记录）**：
   - `https://cs.mfa.gov.cn/zggmcg/aqtx/` 在 2027-01-01 实测返回 `<title>系统维护_中华人民共和国外交部</title>` 维护页。客户端已做维护页识别并抛出明确原因记入草稿 `errors` 与 `report.md`（不伪造安全提醒数据），待站点恢复后可重跑；支持通过 `CONSULAR_NOTICE_URL` 环境变量切换官方安全提醒地址。
4. **合规确认**：全程未请求飞猪/携程/去哪儿任何私有接口或详情页；OTA 仅生成用户点击时的官方搜索跳转 URL（CPS 归因可配）。
- 管理端展示补充：`景点与体验` 列表新增 OTA 票价/预订跳转列（携程/Trip.com 官方搜索链接，参数化景点名）并在新增/编辑抽屉中开放 `openingHours`/`sourceUrl`/`lat`/`lng` 字段；`目的地知识库` 详情页新增「数据来源与核验溯源（sourceMeta）」卡片，展示各来源时间、原文链接与计算口径说明。已在 ego-browser 实测确认。

---

## 附：第二轮数据源扩展与实跑（2027-01-01）

### 新增并实跑的来源（脚本 `scripts/kb/sources/`）
默认数据源扩展为：`wikidata,wikivoyage,consular,climate,fx,wikipedia,forecast,poi`（`osm` 作为可选 `--sources=osm` 按需开启，避免公共 Overpass 繁忙时拖慢默认同步）。

1. **Wikipedia 摘要（`wikipedia.ts`）**：zh 站优先、en 站回退，`explaintext` 纯文本摘要 + 主图链接；实跑马来西亚抓到 zh《马来西亚》1203 字写入 `draft.json` 与 `sourceMeta`（仅草稿参考，不直接覆盖人工文案）。
2. **Open-Meteo 14 日天气预报（`forecast.ts`）**：日均最高/最低温、降水概率、UV 指数；实跑抓到 14 天趋势（首日均温 24.6~32°C），记入 `sourceMeta.weatherForecast` 并在 `draft.json` 存完整 14 天序列，避免把短时预报写进常驻地气候字段。
3. **Wikidata SPARQL 著名景点/博物馆候选（`poi`，`wikidata` 源内扩展）**：围绕目的地锚点坐标拉取有中文/英文标签及坐标的博物馆、美术馆、纪念馆等实体。实跑马来西亚采到 **45 个候选 POI**，加 `--import-pois --apply` 导入 `destination_attraction` 共 **43 个新增**（自动跳过同名/同 code，表总量从 66 → **109**，`sourceMeta` 带 Wikidata QID 与原文链接；2 次幂等重跑验证「新增 0 个」）。导入分类做了简繁与常见类目归一（如 `博物館` → `博物馆`）。
4. **OpenStreetMap Overpass POI（`osm.ts`，可选）**：补齐多镜像（kumi / overpass-api.de / private.coffee）+ curl 子进程请求 + `runSafe` 失败降级；测试时公共实例返回「server is probably too busy」或网络超时，已做到失败不中断其它来源且不产生脏数据，因此放入非默认 `--sources=osm` 按需项，或后续配自建/付费 Overpass 实例。
5. **Wikidata 始终作为坐标/英文锚点**：即便 `--sources=osm` 或单独指定非 wikidata 来源，脚本也拉取 Wikidata 基础坐标供气候/预报/POI 定位使用（不写关键词白名单）。

### 其他未直接自动化但强烈建议的来源策略（供运营选型）
- **OTA/票务实时价**：携程开放平台 `open.ctrip.com`、Trip.com Affiliate、飞猪开放平台（均需企业/开发者资质审核）接官方 API，票价与库存实时查询，不入静态库；无资质前维持管理端与行程页官方搜索直达链接。
- **入境与签证核验**：中国领事服务网（当前「系统维护」页持续记录，不硬抓）、各国移民局/使馆官方页面设书签定时人工核查或合规的 RSS/变更提醒工具（如 urlwatch 自托管）。
- **汇率口径**：ECB/Frankfurter 每日参考汇率仅作预算估算提示，明确标注非实时牌价。

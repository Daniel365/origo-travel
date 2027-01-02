# 目的地字典映射与全球城市编码体系技术方案

> 版本：v1.0（方案设计稿）
> 范围：`origo-travel-backend`（`apps/console` + `libs/middleground`）、`origo-travel-console`、`origo-travel-app`、`origo-travel-agent`（仅接口契约，不直连库）
> 参考项目：`/Applications/MyWork/origo-trek`（字典体系）、`/Applications/MyWork/shen-quan/shen-quan-pro-backend`（地址体系）

---

## 1. 结论先行（三个问题逐一拍板）

1. **字典映射：做，按 `origo-trek` 的「字典分类 + 字典项 + 别名表」骨架落地，额外保留它的「标签 + 标签别名」归一机制。**
   - 库里只存稳定 `code`（如 `landmark`、`west`、`MY`），中文名/英文名由字典表提供 label；不再把「地标 / 博物馆 / landmark」混写进 `category` 列。
   - 外部源、运营手填、历史遗留的各种写法（`Malaysia` / `MY` / `马来西亚` / `吉隆坡` / `Kuala Lumpur`）全部经**别名表 + 映射解析器（Resolver）**收敛到唯一 `code`。解析不到或一对多时，返回 `unresolved` 并记入待确认队列，**不硬猜、不拿空串兜底**（沿用 `origo-trek` 的 `activity-mapper.ts` 原则）。

2. **`malaysia` 一眼看不懂、难搜、难统计：根因不是 code 是英文，而是五件事叠加。** 解决方案是「编码与名称分离 + 标准国家码补位 + 管理端联显与下拉 + 服务端筛选分页」，**不改存量 `destination.code` 主值**（避免一次性炸掉 6+ 张表和 JSONB 快照）：
   - 补标准国家编码：`destination_country` 新增 `iso2`（ISO 3166-1 alpha-2，如 `MY`，全库唯一）、`iso3`、`continent_code`、`name_en`，国家统计统一以 `iso2` 为口径。
   - `code`（如 `malaysia`）**改为不可变（immutable）**：目前 `DestinationsService.updateDestination` 允许直接改 `code` 且不级联更新引用表，这是最大的隐性炸弹，必须禁止。改名只改 `name`，旧名进别名表。
   - 管理端表格不再裸显 `malaysia` / `west` / `landmark`，统一渲染为 **「马来西亚（MY）」「西马（west）」「地标（landmark）」**（Tag / 副标题小字显示 code）；编辑表单里的 `type: "text"` 手填编码改为**下拉选择 + 国家/片区联动**。
   - 列表查询从「前端拉全量 + `JSON.stringify(row).includes(kw)`」改为**后端 `keyword`（同时搜中文名、英文名、code、别名）+ 维度筛选 + 分页**。

3. **城市编码：要引入，借鉴 `shen-quan` 的机制，但不照搬它的四张表和 6 位数字规则；扩展到全球用「一棵自关联地域树 + GeoNames 锚点」。**
   - 借鉴 `shen-quan`：**按编码关联、名称冗余展示、按码反查完整链（`getAddressChainByCode`）、查不到逐级回退上级码（`getParentAddressCode`）**、地址多态挂靠（`target_type + target_id`）。
   - **不照搬** `shen-quan` 的 `AddressProvince/City/District/Street` 固定四级分表（全球行政层级 1～5 级不等：新加坡是国家即城市，美国州下有 county，马来西亚是州→市→区），也**不照搬**靠 `00` / `0000` 尾数判断层级的 6 位数字规则（那是中国 GB/T 2260 专用规则，海外没有通用 adcode）。
   - 用**一张 `common_geo_region` 树表**（`parent_code` 自关联 + `level` 显式列）承载国家 → 一级行政区（州/省）→ 城市 → 区县。
   - **区分「行政城市」与「运营片区」**（当前模型最关键的混淆点）：
     - 行政城市 `city_code`：来自 `common_geo_region` 城市节点，是**搜索、统计、表格分析的口径**。
     - 运营片区 `region_code`：来自新建的 `destination_region` 表（替代 `region_groups` JSONB），承载 `west`（西马）/ `east`（东马）这类**行程与运营分组**，关联若干行政城市 `city_codes`，不作为统计主口径。

### 1.1 编码规则一览（全链路统一 `snake_case`）

| 层级 / 类型 | 存储位置 | 编码示例 | 编码规则 | 说明 |
|---|---|---|---|---|
| 国家内部业务码 | `destination_country.code` | `malaysia` | 存量 slug 保留，**禁止修改** | 存量外键与 URL 不动；新国家建档时优先用 `iso2` 小写（如 `my`），冲突才追加 slug |
| 国家标准码（统计主口径） | `destination_country.iso2` | `MY` | ISO 3166-1 alpha-2 大写 | 顶层地域节点 `common_geo_region.code` 直接用 `MY` |
| 大洲 | `destination_country.continent_code` | `AS` | 字典 `continent` 的 code（`AS/EU/NA/SA/OC/AF`） | 不再像 `origo-trek` 那样硬编码在 TS 常量表里 |
| 一级行政区（州/省/直辖区） | `common_geo_region.code`（`level=2`） | `MY-14` | ISO 3166-2 subdivision code | 无 ISO 3166-2 的极个别地区兜底 `MY-GN<geoname_id>` |
| 行政城市（统计口径） | `common_geo_region.code`（`level=3`） | `MY.1735161` | `<ISO2>.<geoname_id>` | `1735161` 为 GeoNames 吉隆坡 ID；另存 `geoname_id` 列和 `adcode` 可空列（国内腾讯 6 位码如 `440300`，仅作映射不作主键） |
| 运营片区 | `destination_region.code` | `west` | 国家内唯一，联合唯一 `(destination_code, code)` | `west` / `east` 只在马来西亚内有意义，不再被误当成行政编码 |

> **为什么不直接用 IATA 三字码（如 `KUL`）当城市编码？** 小城市没有机场码，多机场城市/都会圈一码多城（`TYO`、`NYC`），机场码指向机场而非行政市。IATA 码放进 `common_geo_region_alias` 作为**搜索别名**很合适（搜 `KUL` 能命中吉隆坡），但不能当主键。
>
> **为什么用 `<ISO2>.<geoname_id>` 而不是纯 GeoNames ID 或国内 adcode 扩展？**
> 1. `MY.1735161` 自带国别前缀，运营一眼能看出属于哪个国家；
> 2. GeoNames 数据（`cities500.zip` / `cities1000.zip` / `alternateNamesV2.zip`）免费全量可下载、带多语言别名和经纬度，`geoname_id` 终身稳定不随改名变化；
> 3. 带 `.` 前缀的字符串永远不会和国内 6 位 `adcode` 混淆，且层级关系看 `level` 列 + `parent_code` 指针，不解析字符串尾数。

---

## 2. 现状取证与问题清单

以下问题均已核对当前仓库源码：

| 位置 | 现状 | 后果 |
|---|---|---|
| `libs/middleground/src/entities/destination.entity.ts` | `code`（如 `malaysia`）唯一；无 `iso2` / `continent_code` / `name_en`；`region_groups` 为 JSONB `{ code, cities: string[] }` | 搜索只能按 `name`/`code` 搜；片区与城市名藏在 JSONB 里，无法建外键、无法直接 SQL group by 城市统计 |
| `scripts/seed/malaysia.json` | `regionGroups`: `west → [吉隆坡, 槟城, 兰卡威, 马六甲]`，`east → [沙巴, 仙本那, 亚庇, 古晋]` | `cities` 粒度混杂：沙巴是**州**、兰卡威是**岛/县**、仙本那是**镇**、亚庇是**市**，统计口径无法统一 |
| `apps/console/src/destinations/destinations.service.ts` | `updateDestination` 可改 `code`（只查重），不级联更新引用表 | 运营改一次 code，`attraction` / `route` / `trip` / `circle_post` 全部变孤儿数据 |
| `libs/middleground/src/entities/attraction.entity.ts` | `destination_code` 普通 varchar（无 FK）；`region_code` varchar 默认 `''`；`category` 自由文本 varchar(64)；无 `city_code` 列 | 审核/导入后 `region_code` 大量为空（`kbAudits.service.ts:438` 硬编码 `region_code: ''`）；`category` 出现「地标 / Landmark / 景点」多种写法 |
| `libs/middleground/src/entities/recommendedRoute.entity.ts` | `destination_code` 无 FK；`theme` 自由文本；`cities` JSONB 中文字符串数组 | 路线主题无法按字典筛选统计，城市维度只能模糊匹配中文 |
| `libs/middleground/src/entities/promptTemplate.entity.ts` | `destination_code` / `route_code` 可空无 FK | 手填错一个字母就静默失效 |
| `libs/middleground/src/entities/trip.entity.ts`、`circlePost.entity.ts` | `trip_itinerary.destination_code`、`circle_post.destination_code` 及 `plan_snapshot.destinationCode` JSONB | 多源冗余字符串，靠应用层保证一致 |
| `libs/middleground/src/entities/aiGenerationLog.entity.ts` | 无 `destination_code` 列 | 无法直接统计「哪个国家/城市 AI 行程生成需求最高」 |
| `scripts/kbSync.ts:67` | 硬编码 `const aliasCode = { MY: 'malaysia' }` | 每新增一个国家就要改代码，映射关系散落在脚本常量里 |
| `libs/middleground/src/kb/kbDiscover.ts`、`kbAudits.service.ts` | 新国家 `code = slugify(nameEn)`（如 `malaysia`、`south-korea`，撞名 `-2`）；建档时 `region_groups: []`、`enabled: false` | 业务 slug 与 ISO2 脱节，只靠手工别名映射兜底 |
| `origo-travel-console/src/components/contentManager.tsx` + `app/(admin)/attractions/page.tsx`、`routes/page.tsx`、`prompts/page.tsx` | `type` 联合类型只有 `text/textarea/number/boolean/list/nullableText/...`，`destinationCode`/`regionCode`/`category` 全是 `type: "text"`；表格列直接渲染原值；搜索在前端全量内存过滤 | 手填靠记忆、无校验；列表裸显 `malaysia`；数据量大后卡慢且搜不到中文名对应的国家 |

---

## 3. 参考体系拆解：照搬什么、不照搬什么

### 3.1 `origo-trek` 字典体系

源码位置：`apps/api/src/database/entities/dict/dict.entity.ts`、`modules/dict/dict.service.ts`、`modules/.../activity-mapper.ts`。

| 机制 | 取舍 | 理由 / 落地方式 |
|---|---|---|
| `dict_category`（字典分类）+ `dict_item`（字典项，`type_code` 归属分类）+ `dict_alias`（别名唯一） | **照搬** | 分类与项解耦，新增一类字典（如 `route_theme`）零建表成本，只需插一行 category + 若干 item |
| `dict_tag` + `dict_tag_alias`（标签别名归一） | **合并进统一模型** | 标签本质是「允许运营在后台扩项的字典类型」，用 `dict_category.allow_custom = true` 标记（如 `tag`），不再单建一套结构相同的表 |
| 管理端批量保存**只 upsert 不物理删除，前端只提供启停 Switch** | **照搬** | 避免字典项被删后 `attraction.category` 出现悬空值；保留 `is_enabled` + `sort_order` |
| `dict.service.ts` 写操作记 `AdminAuditService` before/after 审计 | **照搬机制** | 用项目内日志/审计表记录谁在什么时候把 `MY-14` 改了名或加了别名 |
| `resolveCityCode` 剥/补「省/市/自治区/地区/州/盟」后缀匹配，0 个或多个结果返回 `null` + `warnings` | **照搬并强化** | 扩展多语言后缀清洗（`State of`、`Federal Territory`、`City of` 等）并查别名表；多结果写待确认队列 |
| `dict_city.code` 用 `overseas_<ISO2>` 把国家塞进城市表、大洲靠 `CONTINENT_BY_COUNTRY` 硬编码 | **不照搬** | 国家与城市混在同一粒度，后期按国家筛选会混入假城市；大洲必须存 `destination_country.continent_code` 数据列，加新国家不改代码发版 |

### 3.2 `shen-quan` 地址体系

源码位置：`libs/middleground/src/entities/common/areaConfig/areaConfig.entity.ts`、`common/address/address.entity.ts`、`module/common/address/address.query.ts`、`libs/core/src/utils/businessMethod/address.ts`、`module/common/address/address.service.ts`。

| 机制 | 取舍 | 理由 / 落地方式 |
|---|---|---|
| 业务表同时存「编码 + 名称快照」（`city_code` + `city_name`） | **照搬（展示快照策略）** | 列表/详情直接显示名称快照免 join；统计 `GROUP BY` 只按 code，重命名后批量刷快照或读取时 join |
| `getAddressChainByCode(code)`：任意层级码查完整链，查不到时逐级回退父码 `getParentAddressCode` | **照搬思想，改用 `parent_code` 递归实现** | 全球树用 `parent_code` 找上级，无需解析 `0000` 尾数；统计或范围匹配查不到下级时向上回退（如县级找不到 → 回退到市级 `city_code`） |
| `Address` 按 `target_uuid + location_type` 多态挂靠经纬度与详细地址 | **P2 阶段照搬** | 解决酒店、路线起点终点、自定义地点的全球经纬度与行政区划归属，P0/P1 先聚焦字典与城市编码 |
| 固定 `province/city/district/street` 四张表 | **不照搬，合并为一张自关联树表** | 全球层级深度不一致，树表 `level` + `kind` 可表达 country/state/district/city 任意组合 |
| `code` 6 位数字，`00`/`0000` 尾数推层级，名称 LIKE 链式 LEFT JOIN | **不照搬** | 纯中国规则且慢；海外改由 `code` 精确匹配 + 别名表精确匹配 + `level` 判断层级 |
| `LocationService.getAdminInfoByLocation` 只靠腾讯地图单 provider | **改造为多 provider 接口** | 国内走腾讯 adcode → 映射 `common_geo_region.adcode`；海外优先用采集源结构化字段（country/state/city），有经纬度时走 GeoNames 本地 R-Tree/矩形网格或 OSM Nominatim / Google Geocoding（可配置） |

---

## 4. 数据模型设计（TypeORM + PostgreSQL）

### 4.1 目录与命名约定

- 实体目录：`origo-travel-backend/libs/middleground/src/entities/`，全部继承 `BaseEntity`（自带 `id` uuid、`created_at`、`updated_at`），字段名全部 **`snake_case`**。
- 表名常量：在 `libs/middleground/src/entities/dbName.ts` 的 `DbNameEnum` 中补充：
  - `dictCategory = 'common_dict_category'`
  - `dictItem = 'common_dict_item'`
  - `dictAlias = 'common_dict_alias'`
  - `geoRegion = 'common_geo_region'`
  - `geoRegionAlias = 'common_geo_region_alias'`
  - `destinationRegion = 'destination_region'`
  - `dictUnresolved = 'common_dict_unresolved'`（未解析值待确认队列）
- 所有业务关联**引用 `code` 字符串**而非 uuid，保证数据导出、SQL 手工查询、跨环境同步时直接可读（与现有 `destination_code` 保持一致）。

### 4.2 通用字典三表（学 `origo-trek`）

```ts
// libs/middleground/src/entities/dict.entity.ts
import { Column, Entity, Index, Unique } from 'typeorm';
import { BaseEntity } from './baseEntity';
import { DbNameEnum } from './dbName';

@Entity({ name: DbNameEnum.dictCategory })
export class DictCategory extends BaseEntity {
  @Column({ type: 'varchar', length: 48, unique: true })
  code: string; // attraction_category | route_theme | tag | continent | hotel_star ...

  @Column({ type: 'varchar', length: 64 })
  name: string; // 景点类别 / 路线主题 / 标签 ...

  @Column({ type: 'boolean', default: false })
  allow_custom: boolean; // tag 允许导入时自动扩项，attraction_category 不允许

  @Column({ type: 'int', default: 0 })
  sort_order: number;

  @Column({ type: 'boolean', default: true })
  is_enabled: boolean;
}

@Entity({ name: DbNameEnum.dictItem })
@Unique('uq_dict_item_type_code', ['type_code', 'code'])
export class DictItem extends BaseEntity {
  @Index()
  @Column({ type: 'varchar', length: 48 })
  type_code: string; // 逻辑外键 → dict_category.code（不建强 FK，防字典批量导入顺序问题）

  @Column({ type: 'varchar', length: 64 })
  code: string; // landmark | museum | beach | family | island ...

  @Column({ type: 'varchar', length: 128 })
  name: string; // 中文展示名：地标 / 博物馆

  @Column({ type: 'varchar', length: 128, default: '' })
  name_en: string;

  @Column({ type: 'varchar', length: 512, default: '' })
  description: string;

  @Column({ type: 'int', default: 0 })
  sort_order: number;

  @Column({ type: 'boolean', default: true })
  is_enabled: boolean;

  @Column({ type: 'jsonb', default: () => "'{}'" })
  meta: Record<string, unknown>; // 扩展：图标 icon、主题色 color、默认停留分钟等
}

@Entity({ name: DbNameEnum.dictAlias })
@Unique('uq_dict_alias_type_alias', ['type_code', 'alias'])
export class DictAlias extends BaseEntity {
  @Index()
  @Column({ type: 'varchar', length: 48 })
  type_code: string;

  @Column({ type: 'varchar', length: 160 })
  alias: string; // 归一化后的别名（统一小写、去首尾空格）如 "地标"、"Landmark"、"landmarks"

  @Column({ type: 'varchar', length: 160 })
  alias_raw: string; // 原始录入值，便于回溯

  @Column({ type: 'varchar', length: 64 })
  target_code: string; // 指向 dict_item.code
}
```

**首批内置字典分类（seed 数据）**：

| `type_code` | 说明 | 初始项示例（`code` → `name`） | 初始别名示例（`alias` → `target_code`） |
|---|---|---|---|
| `attraction_category` | 景点类别 | `landmark` 地标、`museum` 博物馆、`nature` 自然风光、`beach` 海岛海滩、`culture` 人文历史、`food` 美食餐饮、`shopping` 购物、`family` 亲子乐园、`experience` 体验活动、 `religion` 宗教建筑 | `地标`/`Landmark` → `landmark`；`博物馆`/`Museum` → `museum`；`海岛`/`海滩`/`Beach`/`Island` → `beach` |
| `route_theme` | 路线主题 | `classic` 经典必游、`island` 海岛度假、`family` 亲子、 `food` 美食、 `hiking` 户外徒步、 `culture` 人文、 `citywalk` 城市漫步 | `经典`/`经典路线` → `classic`；`亲子游`/`亲子` → `family` |
| `tag` | 通用标签（`allow_custom=true`） | 由现有 POI / 圈子标签聚合生成，规范 `code` 用小写英文 slug 或中文标准词（**推荐 `tag` 的 code 直接用中文标准词或拼音 slug 需统一：这里明确 `code` 用英文/拼音 slug 如 `night_view`，`name` 存「夜景」**） | `夜景`/`Night View`/`night-view` → `night_view` |
| `continent` | 大洲 | `AS` 亚洲、`EU` 欧洲、`NA` 北美洲、`SA` 南美洲、`OC` 大洋洲、`AF` 非洲 | `亚洲`/`Asia` → `AS` |

> 统一约定：`dict_item.code` 一律**小写英文 snake_case**（`continent` 除外，沿用两位大写字母码 `AS`），`name` 存中文。这样数据库里 `GROUP BY category` 出来的是干净的 `landmark`，前端 label 函数或 join 出「地标」，导入中英文源数据都映射到同一 code。

### 4.3 全球地域树与别名表

```ts
// libs/middleground/src/entities/geoRegion.entity.ts
import { Column, Entity, Index, Unique } from 'typeorm';
import { BaseEntity } from './baseEntity';
import { DbNameEnum } from './dbName';

export type GeoLevel = 1 | 2 | 3 | 4; // 1 国家 / 2 一级行政区 / 3 城市 / 4 区县
export type GeoKind = 'country' | 'state' | 'province' | 'prefecture' | 'city' | 'district' | 'county';

@Entity({ name: DbNameEnum.geoRegion })
@Unique('uq_geo_region_code', ['code'])
export class GeoRegion extends BaseEntity {
  @Index()
  @Column({ type: 'varchar', length: 40 })
  code: string; // MY | MY-14 | MY.1735161 | CN-44 | CN.1816670

  @Column({ type: 'varchar', length: 40, nullable: true })
  @Index()
  parent_code: string | null; // 父节点 code；国家层为 null

  @Column({ type: 'int' })
  level: GeoLevel;

  @Column({ type: 'varchar', length: 20 })
  kind: GeoKind;

  @Column({ type: 'varchar', length: 2 })
  @Index()
  country_iso2: string; // 冗余所属国家 ISO2，所有节点都填，查询/统计无需递归也能过滤国家

  @Column({ type: 'varchar', length: 120 })
  name: string; // 中文名：马来西亚 / 吉隆坡 / 沙巴

  @Column({ type: 'varchar', length: 120, default: '' })
  name_en: string;

  @Column({ type: 'int', nullable: true, unique: true })
  geoname_id: number | null; // GeoNames ID，全球锚点

  @Column({ type: 'varchar', length: 16, nullable: true, unique: true })
  adcode: string | null; // 仅中国大陆 6 位腾讯/GB 码（如 440300），海外为 null，绝不强造

  @Column({ type: 'varchar', length: 16, default: '' })
  iso2: string; // 仅 level=1 国家层填，如 'MY'

  @Column({ type: 'float', nullable: true })
  lat: number | null;

  @Column({ type: 'float', nullable: true })
  lng: number | null;

  @Column({ type: 'boolean', default: true })
  is_enabled: boolean;
}

@Entity({ name: DbNameEnum.geoRegionAlias })
@Unique('uq_geo_alias_country_norm', ['country_iso2', 'alias_norm'])
export class GeoRegionAlias extends BaseEntity {
  @Index()
  @Column({ type: 'varchar', length: 40 })
  region_code: string; // → common_geo_region.code

  @Column({ type: 'varchar', length: 2, default: '' })
  country_iso2: string; // 冗余国家码做作用域隔离，防止不同国家同名城市（如 Newport）互相抢

  @Column({ type: 'varchar', length: 200 })
  alias_norm: string; // 规范化后小写别名：kuala lumpur / kl / 吉隆坡

  @Column({ type: 'varchar', length: 200 })
  alias_raw: string;
}
```

**关于 `common_geo_region_alias` 唯一索引的一个重要细节**：跨国同名城市靠 `country_iso2` 隔离，但**同国内也可能有同名城市**（如马来西亚有多个叫「登嘉楼/某镇」的相似地名，美国 Springfield 有几十个）。如果 `(country_iso2, alias_norm)` 加唯一约束，会把多个不同 `region_code` 的同名城市挡在门外。
**正确做法**：`common_geo_region_alias` **不设 `alias_norm` 唯一约束，改为普通复合索引 `@Index(['country_iso2', 'alias_norm'])`**（每个 alias 行指向一个 `region_code`），由 Resolver 查询结果数决定：命中 1 个 → 自动映射；命中多个 → 返回 `ambiguous` + 候选列表，绝不静默取第一条。而 `dict_alias` 的 `(type_code, alias)` 因为字典项通常百级规模、歧义应人工裁决，**保留唯一约束**，冲突时写入报错提示先删旧映射。

### 4.4 运营片区表 `destination_region`（接管 `region_groups`）

```ts
// libs/middleground/src/entities/destinationRegion.entity.ts
@Entity({ name: DbNameEnum.destinationRegion })
@Unique('uq_destination_region', ['destination_code', 'code'])
export class DestinationRegion extends BaseEntity {
  @Index()
  @Column({ type: 'varchar', length: 64 })
  destination_code: string; // → destination_country.code（如 malaysia）

  @Column({ type: 'varchar', length: 48 })
  code: string; // west / east（保持存量值，兼容 attraction.region_code）

  @Column({ type: 'varchar', length: 80 })
  name: string; // 西马 / 东马（新增中文名，列表直接显示「西马（west）」）

  @Column({ type: 'jsonb', default: () => "'[]'" })
  city_codes: string[]; // 规范行政城市 code 列表：["MY.1735161", "MY.1733734"]

  @Column({ type: 'jsonb', default: () => "'[]'" })
  city_names: string[]; // 冗余中文名快照：["吉隆坡", "槟城"]，兼容原 region_groups.cities 读取结构

  @Column({ type: 'int', default: 0 })
  sort_order: number;

  @Column({ type: 'boolean', default: true })
  is_enabled: boolean;
}
```

迁移期：`destination_country.region_groups` JSONB 继续由 `DestinationsService` 双写（`{ code, cities: city_names }`）以兼容存量读取方，新增 `region_names` / 片区列表接口读 `destination_region`；C 端和 Agent 契约稳定后再评估停写 JSONB。

### 4.5 未解析映射待确认表 `common_dict_unresolved`

```ts
@Entity({ name: DbNameEnum.dictUnresolved })
@Unique('uq_dict_unresolved', ['kind', 'raw_value', 'context_key'])
export class DictUnresolved extends BaseEntity {
  @Column({ type: 'varchar', length: 24 })
  kind: string; // 'dict' | 'geo'

  @Column({ type: 'varchar', length: 64, default: '' })
  dict_type: string; // kind='dict' 时如 attraction_category

  @Column({ type: 'varchar', length: 200 })
  raw_value: string; // 原始值，如 '古晋' 或 'South-East'

  @Column({ type: 'varchar', length: 120, default: '' })
  context_key: string; // 作用域上下文，如 country_iso2='MY' 或 destination_code='malaysia'

  @Column({ type: 'varchar', length: 24, default: 'unresolved' })
  reason: string; // unresolved（无匹配） | ambiguous（多候选） | out_of_scope

  @Column({ type: 'jsonb', default: () => "'[]'" })
  candidates: string[]; // 候选 code 列表

  @Column({ type: 'int', default: 1 })
  hit_count: number; // 命中次数，方便优先处理高频脏值

  @Column({ type: 'varchar', length: 16, default: 'pending' })
  status: string; // pending / resolved / ignored

  @Column({ type: 'varchar', length: 64, nullable: true })
  resolved_code: string | null;
}
```

这张表是**后期能「全面维护」的关键**：运营在管理端打开「未识别映射」列表，看到 `raw_value="古晋" hit_count=42 reason="ambiguous"`，点一下「绑定到 `MY.1735161`」，系统自动写入 `GeoRegionAlias`（或 `DictAlias`），历史未解析数据一键重跑映射回填，后续导入自动命中。**这是 shen-quan 和 origo-trek 都没有闭环的环节（它们只把 warning 打进日志就丢了），origo-travel 有现成的审核流文化，正好补上。**

### 4.6 存量表结构变更

```sql
-- 1) 国家主表：补标准编码与英文名，code 保持不动
ALTER TABLE destination_country
  ADD COLUMN IF NOT EXISTS iso2 varchar(2) NULL,
  ADD COLUMN IF NOT EXISTS iso3 varchar(3) NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS name_en varchar(120) NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS continent_code varchar(8) NOT NULL DEFAULT 'AS';
-- 回填后加唯一索引（部分空值不加约束，先回填再建 partial unique index）
CREATE UNIQUE INDEX IF NOT EXISTS uq_destination_country_iso2
  ON destination_country (iso2) WHERE iso2 IS NOT NULL;

-- 2) 景点表：新增行政城市码 city_code；category 列原地收敛为规范字典 code（见 §6 回填）
ALTER TABLE destination_attraction
  ADD COLUMN IF NOT EXISTS city_code varchar(40) NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS idx_attraction_city_code ON destination_attraction (city_code);
CREATE INDEX IF NOT EXISTS idx_attraction_category ON destination_attraction (category);
CREATE INDEX IF NOT EXISTS idx_attraction_dest_region ON destination_attraction (destination_code, region_code);

-- 3) 路线表：新增规范城市码数组 city_codes，原 cities 列保留中文名快照供展示
ALTER TABLE destination_route
  ADD COLUMN IF NOT EXISTS city_codes jsonb NOT NULL DEFAULT '[]'::jsonb;

-- 4) AI 生成日志：补 destination_code，支持按国家统计生成需求
ALTER TABLE ai_generation_log
  ADD COLUMN IF NOT EXISTS destination_code varchar(64) NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS idx_ai_gen_log_dest_code ON ai_generation_log (destination_code);

-- 5) 行程表：为「行程目的地热度统计」与圈子热度统计提供复合索引
CREATE INDEX IF NOT EXISTS idx_trip_destination_code ON trip_itinerary (destination_code);
CREATE INDEX IF NOT EXISTS idx_circle_post_dest_code ON circle_post (destination_code);
```

**`category` 原地收敛 vs 新增 `category_code` 列的取舍（明确推荐）**：**原地收敛 `category` 存字典 `code`**，不新增 `category_code`。
理由：`category` 目前全是自由文本、无外部系统硬编码引用，双列并存必然出现「一边改了另一边没改」的漂移；原地 UPDATE 成规范 code 后，`category` 与其他维度（`iso2`/`city_code`/`region_code`）语义完全一致——**列里存的都是字典/地域 code，展示名一律查字典**。C 端返回 DTO 时由后端富化 `category_name`（中文名）一起下发。

---

## 5. 映射解析器（Resolver）与查询服务设计

### 5.1 代码落点（遵守「数据源唯一」「不跨端直连」铁律）

全部放在 `origo-travel-backend/libs/middleground/src/` 下，以**跨域只读单件（Query Service）**形式暴露给 `apps/console`、`apps/app`、`timedTask`/采集脚本注入使用（借鉴 `shen-quan` 的 `AddressQuery` 模式：不拖入整个 CRUD Service 和写权限）：

```
libs/middleground/src/
├── dict/
│   ├── dict.query.ts          # DictQuery：只读查询、label 映射、缓存
│   ├── dict.resolver.ts       # DictResolver：别名解析、歧义处理
│   └── dict.service.ts        # 写侧：upsert、启停、别名维护、待确认队列处理
├── geo/
│   ├── geo.query.ts           # GeoQuery：地域树、按码取链 getRegionChain、回退上级、label
│   ├── geo.resolver.ts        # GeoResolver：国家/城市名/经纬度 → city_code
│   └── geo.service.ts         # 写侧：GeoNames 导入、别名绑定、未解析项重映射
└── entities/                  # dict.entity.ts / geoRegion.entity.ts / destinationRegion.entity.ts
```

`apps/console` 通过薄 Controller 调这些 Service；`apps/app`（C 端）只注入 `DictQuery` / `GeoQuery` 获取启用项与展示 label；`origo-travel-agent`（FastAPI）**不碰这些表**，只接收后端传给它的编码与名称快照。

### 5.2 文本归一化与匹配优先级

`normalizeAlias(raw)` 规则：
1. `trim` → 去多余连续空格 → 统一小写（对英文/马来文）；
2. 全角转半角、统一标点（`‐‑‒–—` → `-`）；
3. 繁简转换（如「檳城」→「槟城」，可复用项目内合规引擎已有的繁简映射或轻量映射表，不引重型库）；
4. 城市名后缀清洗生成**候选 key 列表**（原值优先，清洗值其次）：中文剥 `市/省/县/区/自治州/自治区/特别行政区/联邦直辖区`，英文剥 `city of / municipality of / state of / federal territory of` 等前缀与 `state/province/city` 后缀。**注意：清洗值只作为别名写入表，不在查询时盲目模糊 LIKE，避免「沙巴」匹配出无关词。**

`DictResolver.resolve(typeCode, raw)` 优先级：
1. 精确等于 `dict_item.code` 且启用 → 直接返回（已规范数据短路）。
2. 查 `dict_alias`（`type_code + normalizeAlias(raw)`）→ 命中且目标 `is_enabled=true` 返回 `target_code`。
3. 查 `dict_item.name` / `name_en` 精确匹配（忽略大小写）→ 命中唯一返回 `code`。
4. 未命中/停用项 → 若 `type_code='tag'` 且 `allow_custom=true`：返回 `unresolved`（推荐 tag 也不自动建项，由后台批量确认后一键建项，防垃圾标签泛滥）；记入 `common_dict_unresolved`（upsert，`hit_count + 1`），返回 `{ code: null, reason }`。

`GeoResolver.resolveCity({ raw, countryIso2, lat, lng })` 优先级：
1. 若 `raw` 本身是合法 `geo_region.code`（如 `MY.1735161` 或 6 位国内 `adcode`）→ 直接查表命中。
2. 若提供了 `countryIso2`（如 `MY`）：查 `geo_region_alias` WHERE `country_iso2 = 'MY' AND alias_norm IN (:candidates)`（candidates 含原名与剥后缀名）→ 过滤出 `level IN (2,3)` 的目标，经 `geo_region` 存在性与启用校验。
   - 命中 **1 个** 且 `level=3` → 返回 `city_code`；若 `level=2`（如匹配到「沙巴」州）→ 城市级未决，但把 `admin1_code='MY-12'` 放入结果，同时尝试用 POI 坐标或更细名称定 `level=3`，定不了则记录待确认（**绝不拿州 code 冒充城市 code**）。
   - 命中 **多个** → `reason='ambiguous'`，写入候选列表进待确认队列。
3. 未传 `countryIso2`：先用国家别名（`destination_country` 的 `iso2`/`code`/`name`/`name_en` + 国家别名表）识别国家，再走第 2 步。
4. 有 `(lat, lng)` 且文本未决：调逆地理编码（国内腾讯 `getAdminInfoByLocation` 拿 adcode 精确匹配 `geo_region.adcode`；海外 provider 拿 `city/district/state` 名称或 GeoNames ID），用坐标结果**反证/消歧**文本候选（例如候选有两个「Springfield」，坐标落在俄亥俄州则选 `US.…` 那个）。若候选不在字典中，返回 `unresolved` + 坐标逆地理链供运营确认。
5. 全部失败 → 返回 `city_code: ''`，写 `common_dict_unresolved`（kind=`'geo'`）。

### 5.3 按码取链与父级回退（借鉴 `shen-quan` 的 Query 方法）

```ts
// GeoQuery 核心方法签名（递归 CTE 实现，无 6 位尾数假设）
async getRegionByCode(code: string): Promise<GeoRegion | null>;
async getRegionChain(code: string): Promise<GeoRegion[]>; // 返回 [国家, 一级行政区, 城市, ...] 从根到叶
async getRegionChainOrFallback(code: string): Promise<{ chain: GeoRegion[]; fallback_from: string | null }>;
async getDescendantCodes(code: string, targetLevel?: GeoLevel): Promise<string[]>; // 查某国家/某州下所有城市码
async searchRegions(keyword: string, opts?: { countryIso2?: string; level?: GeoLevel; limit?: number }): Promise<GeoRegion[]>;
```

- `getRegionChain` 用一条 SQL 递归 CTE（`WITH RECURSIVE` 向上找 `parent_code`）实现，结果按 `level` 升序排列，走 `code` 唯一索引，单次 <2ms，缓存到 Redis（key `geo:chain:<code>`，TTL 24h，写操作精确失效）。
- `getRegionChainOrFallback`：传入码在 `common_geo_region` 中已被停用或删除时，沿 `parent_code` 向上退到最近一个启用节点返回（例如某街区停用 → 返回市级链），对应 `shen-quan` 的「查不到逐级回退，避免可见范围/统计静默归零」。
- `searchRegions`：支持中文名 `ILIKE`、英文名 `ILIKE`、code 精确/前缀，以及 **`EXISTS (SELECT 1 FROM common_geo_region_alias a WHERE a.region_code = r.code AND a.alias_norm LIKE :kw)`**——用户输入 `kl`、`吉隆坡`、`Kuala Lumpur` 都能搜出吉隆坡 `MY.1735161`。

### 5.4 缓存与 Redis 键约定

沿用项目 Redis 缓存方式（`destinationCache.service.ts` 同层）：
- 字典：`dict:items:<type_code>`（启用项+label map，TTL 24h，写操作 `DEL` 失效）；整表聚合 `dict:all-enabled` 供 C 端一次性拉取。
- 地域：`geo:chain:<code>`、`geo:children:<parent_code>`、`geo:search:<hash>`（短 TTL 5～10 分钟）。
- 解析器热缓存：进程内 `LRU`（容量 5,000，TTL 10 分钟）缓存 `normalizeAlias → code`，避免 POI 批量导入时每条打 3 次 SQL；写别名后发布 Redis pub/sub 或简单清本地版本号（P1 规模下「写操作递增 Redis `dict:ver` key，本地 LRU 校验版本号」即可，轻量且多实例安全）。

---

## 6. 存量数据回填与采集/审核流接入

### 6.1 国家主表 `iso2` 回填与新国家建档规则

1. 内置一份 ISO 3166-1 alpha-2 全量国家对照 JSON（含中英文常用名），在迁移脚本 `scripts/migrate/seedDictAndGeo.ts` 中：
   - 用 `destination_country.code`（如 `malaysia`）和 `name`（如 `马来西亚`）匹配出 `iso2 = 'MY'`、`iso3 = 'MYS'`、`continent_code = 'AS'`、`name_en = 'Malaysia'`。
   - 同步在 `common_geo_region` 写入国家节点 `{ code: 'MY', level: 1, kind: 'country', country_iso2: 'MY', iso2: 'MY', name: '马来西亚', name_en: 'Malaysia', geoname_id: 1733045 }`。
   - 把 `destination_country.code`（`malaysia`）也注册进该地域节点的 `common_geo_region_alias`（`alias_norm='malaysia'` → `MY`），以后任何来源给 `malaysia` 或 `MY` 都能互相换算。
2. **删除 `scripts/kbSync.ts:67` 的 `const aliasCode = { MY: 'malaysia' }` 硬编码**，改为调用 `DictQuery` / `GeoQuery` 的 `resolveDestinationCode(input)`：先按 `iso2` 大写查 `destination_country.iso2`，再按 `code` 查 `destination_country.code`，再查国家别名。映射规则从此只维护在数据库里。
3. `kbAudits.service.ts` 新国家建档处：
   - `code` 生成策略改为：优先 `iso2.toLowerCase()`（如 `my`）；若该 `code` 已被其他 `iso2` 占用才回退 `slugify(nameEn)`。**注意**：存量 `malaysia` 保持不变，新国家才用新策略，两者都能被 `iso2` 索引和别名搜索覆盖。
   - 建档时必须要求审核单提供或确认 `iso2`（采集源未给时从国家名解析，解析不出在审核界面标红必填），**不再允许只凭 slug 建出一个没有 ISO2、没有大洲的空壳国家**。
   - 建档后自动创建 `common_geo_region` 国家节点（如不存在），并从片区/城市草稿中经 `GeoResolver` 预填 `destination_region` 与 POI `city_code`。

### 6.2 存量景点与路线回填脚本（幂等，可反复跑）

脚本 `origo-travel-backend/scripts/migrate/backfillCodes.ts`（`--dry-run` 默认只出报告，加 `--apply` 才落库）：

```
for each destination_country d:
  1. 遍历 d.region_groups (JSONB):
     - 按城市名列表 city_names 逐个 GeoResolver.resolveCity(name, { countryIso2: d.iso2 }) 求 city_codes
     - upsert destination_region(destination_code=d.code, code=group.code, name=中文名映射['west'→'西马','east'→'东马'] 或原名, city_codes, city_names)
  2. 遍历 destination_attraction WHERE destination_code = d.code:
     - category: 用 DictResolver.resolve('attraction_category', a.category) 求规范 code；命中则暂存待 UPDATE
     - city_code:
       a) 若源数据/详情 JSONB 有 city 字段或英文城市名 → GeoResolver 解析
       b) 否则看 a.region_code 对应 destination_region.city_codes：若仅 1 个城市且 POI 名明确归属 → 候选
       c) 否则若有 lat/lng → 逆地理反解到最近 city 节点（限制距离阈值，如距城市中心 >80km 视为未决，防把海岛判给大陆城市）
     - 未解析项统一 upsert 进 common_dict_unresolved，不阻塞主流程
  3. 事务内执行确认后的批量 UPDATE（只改 category 收敛值与非空 city_code，绝不把已有非空值覆盖成空）
for each recommended_route r:
  - 遍历 r.cities 中文名 → GeoResolver 求 city_codes 写入 r.city_codes
  - theme 用 DictResolver.resolve('route_theme', r.theme) 收敛为规范 code
for each ai_generation_log g WHERE destination_code = '':
  - 若能通过 trip_id / user 上下文关联到 trip_itinerary.destination_code 则回填（无关联留空不猜）
```

产出报告（stdout + JSON 文件）：
- 各字典未映射 TOP 100 `raw_value` 及出现次数；
- 各国家 `city_code` 未解析率（目标 P1 验收：热门国家 POI `city_code` 非空率 ≥ 90%，其余全部进待确认队列可见）；
- `region_code` 与 `city_code` 冲突清单（例如 POI `region_code='west'` 但解析出的 `city_code` 属于东马城市 → 列入报告由人工确认，系统不擅自改 `region_code`）。

### 6.3 增量入口收敛（保证以后不再脏）

所有写入口统一在 Service 层收口（Controller 不各自拼装）：

| 入口 | 改造动作 |
|---|---|
| `content.service.ts`（`attractions/create`、`attractions/update`、`routes/create`、`routes/update`） | 写入前强制校验：`destination_code` 必须存在于 `destination_country`；`city_code` 若非空必须是 `level=3` 且属于该国家；`region_code` 若非空必须存在于 `destination_region`（`destination_code + code`）；`category` / `theme` 必须命中启用字典项（允许传别名，由 Resolver 归一后落库）。校验失败抛 400 带明确 messageKey，**不再静默存任意字符串** |
| `kbAudits.service.ts`（审核通过建档 POI，当前 `:438` 硬编码 `region_code: ''`） | 用采集候选数据里的城市名/坐标跑 `GeoResolver` 填 `city_code`；若该 POI 所属城市在 `destination_region` 某片区 `city_codes` 中唯一归属该片区，则顺带推导 `region_code`（**推不出才留 `''` 并在审核页提示运营手选**）；`category` 先经 `DictResolver` 归一，解析不了按 `allow_custom=false` 落到默认 `experience` 还是留原值？**明确推荐：落到审核单里标黄让审核人下拉选，未选默认 `landmark` 之类都不合适——允许审核建档时 `category` 必填下拉（预填解析结果），从根上不让脏 category 进正式表** |
| `trip` 行程生成落库 & `circle_post` 发布 | `days` JSONB 内城市项在原有 `city` 字符串旁增加 `city_code` 字段；`plan_snapshot` 在 `destinationCode` 外保留原结构（`destinationCode` 是前端 camelCase 契约，不动），由后端保证其等于 `destination_code` |
| `ai_generation_log` 写入 | 插入时写入 `destination_code`（从行程请求上下文直接带） |

### 6.4 与 `origo-travel-agent` 的契约

- Agent 无状态、不直连库（工作区硬约束 #2）。
- 后端调 Agent 时，请求体在原有目的地字段基础上附带规范化上下文对象（后端组装，不由前端传）：
  ```json
  {
    "destination_code": "malaysia",
    "country_iso2": "MY",
    "country_name": "马来西亚",
    "city_hints": [
      { "city_code": "MY.1735161", "name": "吉隆坡", "name_en": "Kuala Lumpur" },
      { "city_code": "MY.1733734", "name": "槟城", "name_en": "Penang" }
    ]
  }
  ```
- Agent prompt 里写「吉隆坡（MY.1735161）」这类结构化提示，**LLM 输出行程时也带上 `city_code`**；后端解析 Agent 返回 JSON 后，对 LLM 漏填或写错的 `city_code` 用 `GeoResolver` 兜底校验/纠正一遍再落 `trip_itinerary.days`。**这是把 LLM 自由文本输出收敛到标准编码最有效的一环。**

---

## 7. 接口设计（对齐 `origo-travel-api-naming` 五动作 + 全链路 `snake_case`）

现有 console 控制器风格（已核对 `destinations.controller.ts` / `content.controller.ts`）：
- 路由：`GET <resource>/list`、`GET <resource>/details/:id`、`POST <resource>/create`、`PUT <resource>/update/:id`、`DELETE <resource>/delete/:id`（存量裸 `@Get()`/`@Post()` 兼容路由不删，新模块只写五动作标准路由）。
- 字段命名：DTO、Query、Response 全部 `snake_case`（如 `destination_code`、`type_code`、`sort_order`、`page_size`），并在 `origo-travel-console` 的 `apiDefinitions` 通过 `alova gen` 重新生成，**不手改生成文件**。

### 7.1 字典管理接口（`DictsController`，前缀 `dicts`）

| 动作 | 方法与路径 | 说明 |
|---|---|---|
| list | `GET /dicts/list?type_code=&keyword=&is_enabled=&page=&page_size=` | 字典项分页列表，支持按 code/name/name_en/别名搜；返回每项附带 `alias_count` |
| details | `GET /dicts/details/:id` | 字典项详情（含完整别名数组） |
| create | `POST /dicts/create` | body: `{ type_code, code, name, name_en?, sort_order?, alias_list?: string[] }`；`code` 正则 `^[a-z0-9_]{2,64}$`（`continent` 除外） |
| update | `PUT /dicts/update/:id` | body: `{ name?, name_en?, sort_order?, is_enabled?, alias_list? }`；**`code` 与 `type_code` 不可改**（改了等于新建） |
| delete | `DELETE /dicts/delete/:id` | 仅做逻辑停用（`is_enabled=false`）或物理删除前检查引用计数：**默认只允许停用**，若硬删需二次确认参数 `force=true` 且返回引用计数警告 |

辅助分类与别名路由（领域辅助动作，动宾 kebab-case 或归入五动作资源）：
- `GET /dict-categories/list`：列出所有字典分类（含每项 item 数）。
- 批量保存整类字典（沿用 `origo-trek` 整组编辑体验）：`PUT /dicts/sync-type` body `{ type_code, items: Array<{ id?, code, name, name_en?, sort_order?, is_enabled?, alias_list? }> }`——**只 upsert 不删除，未传项保持原样**，返回每项变更摘要并写审计日志。

### 7.2 地域与片区接口（`GeoRegionsController` 前缀 `geo-regions`、`DestinationRegionsController` 前缀 `destination-regions`）

`geo-regions`：
- `GET /geo-regions/list?country_iso2=&level=&parent_code=&keyword=&page=&page_size=`：扁平筛选列表（表格分析用）。
- `GET /geo-regions/tree?country_iso2=MY&max_level=3`：地域树（带启用状态、城市 POI 引用计数），供级联选择器用，走 Redis 缓存。
- `GET /geo-regions/details/:id`：详情 + `chain`（完整链 `马来西亚 / 吉隆坡`）+ `alias_list`。
- `POST /geo-regions/create`、`PUT /geo-regions/update/:id`、`DELETE /geo-regions/delete/:id`（同样默认停用，不做物理删；`code` 不可改）。
- `POST /geo-regions/resolve`（辅助校验动作，或拆为独立 `POST /geo-resolve/resolve` 严格守五动作命名）：body `{ raw, country_iso2? }` → `{ city_code?, chain?, matched_by, reason?, candidates? }`，管理端「测试映射」按钮和批量预检共用。

`destination-regions`（运营片区）：
- 标准五动作 `list / details/:id / create / update/:id / delete/:id`（list 按 `destination_code` 筛选；create/update 校验 `city_codes` 都属于该国家；`delete` 前检查 `attraction.region_code` 引用数，有引用则拒绝并提示先迁移或改为停用 `is_enabled=false`）。

### 7.3 未解析映射队列接口（`DictUnresolvedController` 前缀 `dict-unresolved`）

- `GET /dict-unresolved/list?kind=&status=&country_iso2=&page=&page_size=`（默认只显示 `status='pending'`，按 `hit_count DESC` 排序）
- `POST /dict-unresolved/bind`（批量绑定动作；也可建模为 `update/:id` 传 `{ resolved_code }`：**为严格守五动作规范，主接口用 `PUT /dict-unresolved/update/:id` 传 `{ action: 'resolve', resolved_code }` 或 `{ action: 'ignore' }`**）：
  - 当 `kind='geo'` 时：自动为该 `raw_value`（连同归一化名）写入 `common_geo_region_alias` 指向 `resolved_code`，并重跑所有引用该未解析项的待回填记录（或把存量未映射 POI/路线中匹配该 `raw_value` 的行批量 `UPDATE` 掉）。
  - 当 `kind='dict'` 时：写入 `dict_alias` 指向目标 `target_code`，同样批量回填受影响存量行。一次人工裁决，全库同类脏数据清零。

### 7.4 存量接口的查询与响应增强（破坏性最小化）

1. `GET /destinations/list`：
   - 新增可选 query：`keyword`（同时 `ILIKE` `name`、`name_en`、`code`、`iso2` 及国家别名子查询）、`continent_code`、`is_enabled`、`page`（默认 1）、`page_size`（默认 50，最大 200）。
   - **向后兼容**：不传 `page` 时维持原返回结构（或 `{ items, total }` 由新参数控制——推荐统一返回 `{ list, total, page, page_size }` 并同步改 console 调用处，console 内部项目无外部开放消费者，一次改干净）。
2. `GET /attractions/list`、`GET /routes/list`、`GET /prompts/list`（`content.controller.ts`）：
   - 新增 query：`keyword`、`destination_code`、`city_code`、`region_code`、`category`、`theme`、`enabled`。
   - 示例：`keyword` 条件 `name ILIKE :kw OR code ILIKE :kw OR city_name ILIKE :kw`（POI 表若无 `city_name` 冗余列，则 join `common_geo_region` on `code = city_code` 或 `EXISTS` 别名表）。
   - **响应富化（强烈推荐，C 端和管理端都受益）**：列表项在原字段旁直接返回 label 字段，前端无需自己拼字典：
     ```json
     {
       "destination_code": "malaysia",
       "destination_name": "马来西亚",
       "country_iso2": "MY",
       "region_code": "west",
       "region_name": "西马",
       "city_code": "MY.1735161",
       "city_name": "吉隆坡",
       "category": "landmark",
       "category_name": "地标"
     }
     ```
     实现方式：`ContentService` 批量查出当页所有 `destination_code` / `city_code` / `category` 集合 → 一次 `IN` 查询字典和地域表组装 `Map` → 内存填充 label（100 条/页只需 3 次轻量 `IN` 查询，无 N+1）。C 端 `app` 接口同理返回 `category` + `category_name`，原有 `category` 字段语义切为 code（需同步改 C 端展示为 `category_name || category`，列入联调清单）。
3. C 端字典/地域只读接口（挂 `apps/app`，复用 `DictQuery`/`GeoQuery`）：
   - 因 C 端不是运营 CRUD，提供只读 `GET /meta/dictionaries?type_codes=...` 和 `GET /meta/geo-search?keyword=&country_iso2=`（搜索城市下拉）、`GET /meta/countries`（只返回启用国家，带 `iso2`/`continent_code`/`continent_name`）。

---

## 8. 管理端（`origo-travel-console`）交互改造

### 8.1 `contentManager.tsx` 扩展字段类型（最小侵入）

当前 `ContentField["type"]` 是纯字符串输入枚举（`:28`），扩展三个声明式类型即可覆盖全部字典/地域字段，无需推翻现有组件：

```ts
type ContentField = {
  key: string;
  label: string;
  type: "text" | "textarea" | "number" | "boolean" | "list" | "nullableText" | "nullableNumber"
      | "dictSelect" | "countrySelect" | "regionSelect" | "citySelect";
  dictType?: string;          // type === 'dictSelect' 时指定字典分类，如 'attraction_category'
  dependsOn?: string;         // regionSelect / citySelect 联动字段名，如 'destinationCode'
  multiple?: boolean;         // citySelect 多选（供 route cityCodes 使用）
  // ...保留原有 label/hint/required 等
};
```

- 组件内部用远程下拉（支持输入中文/英文/code/别名防抖搜索 `geo-regions/list` 或 `dicts/list`），选项 label 统一 **`马来西亚（MY）`**、**`西马（west）`**、**`地标（landmark）`**，选中后存 value 为 `code`。
- 表单提交时把选中的 code 写进 DTO（注意核对 `contentManager` 现有的 camelCase form key → 接口 snake_case 映射逻辑，保持与 `destinationCode` 现有链路一致，新增 `city_code` 或 `cityCode` 以对应页面既有转换方式为准，统一后全走 snake_case）。

### 8.2 各页面字段与表格列改造点

| 页面文件 | 原配置 | 改为 |
|---|---|---|
| `src/app/(admin)/attractions/page.tsx` | `{ key: "destinationCode", type: "text" }`、`{ key: "regionCode", type: "text" }`、`{ key: "category", type: "text", placeholder: "地标 / 海岛 / 美食 / 体验" }` | `destinationCode` → `type: "countrySelect"`；`regionCode` → `type: "regionSelect", dependsOn: "destinationCode"`（清空国家自动清空片区）；`category` → `type: "dictSelect", dictType: "attraction_category"`；新增 `city_code` → `type: "citySelect", dependsOn: "destinationCode"` |
| `src/app/(admin)/routes/page.tsx` | `destinationCode` 文本框、`theme` 文本框、`cities` 手填 list | `destinationCode` 改 `countrySelect`；`theme` 改 `dictSelect`（`route_theme`）；新增 `city_codes` 多选 `citySelect`；原 `cities` 设为只读展示（由后端根据 `city_codes` 同步生成中文名数组，不再让运营手填两套） |
| `src/app/(admin)/prompts/page.tsx` | `destinationCode` → `nullableText`「留空表示通用」 | 改 `countrySelect` 且 `nullable` 允许清空（清空即通用）；`routeCode` 改按 `destinationCode` 联动的下拉 |
| 表格列渲染 | 直接 `row.destination_code` 显示 `malaysia` | 新增通用 `CodeLabelCell`：主文本中文名 + 右侧浅灰小字 code（或 AntD `Tag`）；后端已返回 `destination_name`/`category_name`/`city_name`，直接渲染，前端零字典拼装 |
| 列表顶部筛选栏 | 前端内存 `JSON.stringify(row).includes(kw)` | 改为受控筛选表单（关键词输入框防抖 + 国家下拉 + 片区下拉 + 类别下拉 + 启停状态）触发后端 `list` 请求并传分页参数；表格接后端 `total` 分页 |

### 8.3 新增三个管理页面（菜单归入「内容/目的地配置」分组）

1. **字典管理 `/dicts`**：左侧字典分类列表（景点类别、路线主题、大洲、标签…），右侧对应字典项表格（code、中文名、英文名、别名标签云、排序、启停 Switch、引用次数）。点「别名管理」抽屉可增删别名，系统预检别名是否已被其他项占用。
2. **全球地域与城市 `/geo-regions`**：
   - 顶部国家选择器 + 层级 Tab（全部 / 一级行政区 / 城市）+ 关键词搜索；
   - 支持「导入 GeoNames 城市包」（上传或填服务器本地 zip 路径，后台任务解析 `cities1000` 筛选启用国家导入，批量写入 `geo_region` + 英文名/别名）；
   - 支持「添加别名」「绑定国内 adcode」（输入城市 adcode 或名称，关联腾讯编码）。
3. **未识别映射 `/dict-unresolved`**：按命中次数排序展示未识别/歧义原始值，右侧抽屉展示候选地域链或字典项，运营一键「绑定并全局回填」。**把脏数据维护从「改代码发版」变成「后台点两下」**。

### 8.4 目的地编辑页片区维护升级

`DestinationsService` 编辑目的地的表单里，`region_groups` 不再手编 JSON：
- 片区编辑表格：片区名称（如「西马」）、code（`west`）、关联城市（`citySelect` 多选吉隆坡/槟城…，显示中文名）、排序、启停；
- 保存时调 `destination-regions` 写接口并同步刷新 `destination_country.region_groups` 兼容快照。

---

## 9. 后期统计与表格分析（统一口径与 SQL 模板）

### 9.1 统一统计铁律

1. **国家统计只按 `iso2`（ISO2）GROUP BY**：SQL 中 `JOIN destination_country dc ON dc.code = t.destination_code`，`SELECT dc.iso2, dc.name, COUNT(*)`。不再用 `destination_code` slug 做报表列（slug 是展示链接/路由用的，统计码是 `MY`）。
2. **城市统计只按 `city_code`（`level=3` 节点 code）GROUP BY**：片区 `region_code` 只用于「西马 vs 东马」运营分析；因为 `destination_region.city_codes` 定义了片区包含哪些城市，**片区与城市统计可以无损互相换算**。
3. **名称只做展示，绝不用名称 JOIN**：`SELECT` 输出列统一带上 `code` + `中文名称` 两列，导出 Excel 时「国家编码」「国家名称」「城市编码」「城市名称」「类别编码」「类别名称」分列，运营直接透视表可用。
4. **未知/空值单列一组 `'未指定'` 计数展示，不静默丢弃**：报表里空 `city_code` 也要暴露数量，倒逼数据补全（同时反映在 `/dict-unresolved` 队列里）。

### 9.2 常用统计 SQL 模板

```sql
-- A. 各国景点/路线覆盖与中文分类分布（直接出表/导出 Excel）
SELECT dc.iso2 AS country_code,
       dc.name AS country_name,
       dc.continent_code,
       a.city_code,
       gr.name AS city_name,
       a.category AS category_code,
       di.name AS category_name,
       COUNT(*) AS poi_count
FROM destination_attraction a
JOIN destination_country dc ON dc.code = a.destination_code
LEFT JOIN common_geo_region gr ON gr.code = a.city_code
LEFT JOIN common_dict_item di ON di.type_code = 'attraction_category' AND di.code = a.category
WHERE a.enabled = true
GROUP BY dc.iso2, dc.name, dc.continent_code, a.city_code, gr.name, a.category, di.name
ORDER BY dc.iso2, poi_count DESC;

-- B. 按大洲统计目的地/行程热度（continent_code 落列后直接 SUM，无需代码常量表）
SELECT dc.continent_code, di.name AS continent_name, COUNT(t.id) AS trip_count
FROM trip_itinerary t
JOIN destination_country dc ON dc.code = t.destination_code
LEFT JOIN common_dict_item di ON di.type_code = 'continent' AND di.code = dc.continent_code
GROUP BY dc.continent_code, di.name
ORDER BY trip_count DESC;

-- C. 城市维度综合热度（POI 数 + 行程生成数 + 圈子笔记数，供运营挑冷热门城市）
SELECT gr.code AS city_code, gr.name AS city_name, dc.iso2,
       (SELECT COUNT(*) FROM destination_attraction a WHERE a.city_code = gr.code) AS poi_cnt,
       (SELECT COUNT(*) FROM circle_post cp WHERE cp.destination_code = dc.code
         AND cp.status = 'active') AS dest_post_cnt
FROM common_geo_region gr
JOIN common_geo_region dc_geo ON dc_geo.code = gr.country_iso2
JOIN destination_country dc ON dc.iso2 = dc_geo.iso2
WHERE gr.level = 3 AND gr.country_iso2 = 'MY';

-- D. 数据健康度巡检（每日定时任务可跑，推送到管理端看板）
SELECT dc.iso2,
       COUNT(*) AS total_poi,
       COUNT(*) FILTER (WHERE a.city_code = '') AS missing_city_cnt,
       COUNT(*) FILTER (WHERE a.region_code = '') AS missing_region_cnt,
       COUNT(*) FILTER (WHERE di.code IS NULL) AS invalid_category_cnt
FROM destination_attraction a
JOIN destination_country dc ON dc.code = a.destination_code
LEFT JOIN common_dict_item di ON di.type_code = 'attraction_category' AND di.code = a.category AND di.is_enabled = true
GROUP BY dc.iso2;
```

> 远期若做「全球任意 POI 周边/距离统计」，再按 P2 引入 `common_address`（多态地址表，`target_type + target_id`）与 PostGIS `geography`。**P0/P1 不强依赖 PostGIS**：本地开发 PG（端口 54330）是原生实例，不一定启用了 `postgis` 扩展；先存 `lat/lng` float 列 + btree 索引即可支撑经纬度范围框选与 Python/JS Haversine 距离计算，避免迁移 SQL 因扩展缺失直接报错。

---

## 10. 初始地域与别名数据从哪来（冷启动方案）

1. **国家层（~250 个 ISO2）**：随仓库附带 `libs/middleground/src/geo/data/countries.json`（ISO2 / ISO3 / 中英文标准名 / 大洲 / GeoNames 国家 ID），离线导入，无外部接口依赖。
2. **一级行政区（州/省）与热门城市**：
   - **推荐直接下载 GeoNames 官方离线包导入**（一次性脚本 `scripts/geo/importGeonames.ts`，幂等按 `geoname_id` upsert）：
     - `admin1CodesASCII.txt` → 生成 `level=2` 节点（code 取 ISO 3166-2 规则，如 `MY.14` 转 `MY-14`；`CN.44` → `CN-44`）；
     - `cities500.zip`（或 `cities1000.zip`）→ 生成 `level=3` 城市节点（`code = <country_iso2>.<geoname_id>`，名称、英文名、经纬度、`admin1` 父级 code）；
     - `alternateNamesV2.zip`（或 `cities` 行自带 `alternatenames` 列）→ 提取中文简体/繁体名、英文别称、当地通用缩写写入 `common_geo_region_alias`（如吉隆坡自动获得 `Kuala Lumpur`、`KL` 等候选别名）。
   - 国内城市额外用民政部/腾讯 adcode 对照表回填 `adcode` 列（只填能精确匹配上的，匹配不上留 `NULL`），保证国内地图逆地理编码无缝接入。
3. **中文标准地名优化**：GeoNames 部分城市中文名是港台译法（如「吉隆坡」没问题，但某些欧美城市中文名冷门），导入时用内置国家城市中文名覆盖表修正主流目的地 `name`，其余原名放 `alias`，保证主流旅游城市显示运营熟悉的中文。

---

## 11. 分阶段实施计划与验收标准

### P0：编码底座与存量止血（约 3～4 人日，不改 C 端展示结构）

- 新建 7 张表实体与迁移 SQL（`common_dict_category`、`common_dict_item`、`common_dict_alias`、`common_geo_region`、`common_geo_region_alias`、`destination_region`、`common_dict_unresolved`），注册 `DbNameEnum`。
- 存量表加列（`destination_country` 的 `iso2/iso3/name_en/continent_code`，`attraction.city_code`，`route.city_codes`，`ai_generation_log.destination_code`）与索引。
- 落地 `DictQuery` / `DictResolver` / `GeoQuery` / `GeoResolver`（含 Redis 缓存、别名匹配、待确认队列写入）。
- 导入国家基础包 + GeoNames 马来西亚/中国及首批目标国家地域数据。
- **禁止修改 `destination_country.code`**：`updateDestination` 移除 `code` 字段修改能力（若传入与现值不同直接返回 400 提示 `code 不可修改，如需调整名称请修改 name`）。
- 跑幂等回填脚本（先 `--dry-run` 审报告，再 `--apply`）。
- 删除 `scripts/kbSync.ts` 的 `aliasCode` 硬编码，改走数据库映射。
- **验收**：`malaysia` 对应 `iso2='MY'`；种子库 `attraction.category` 100% 是启用字典 code；`west` 在 `destination_region` 有「西马」名称且 `city_codes` 非空；改 `code` 请求返回 400。

### P1：接口收口、审核/导入防脏、管理端交互与统计可用（约 4～5 人日）

- `content` / `attractions` / `routes` / `prompts` 列表接口支持 `keyword` + 多维筛选 + 分页，响应带 `*_name` label 富化字段；写接口加字典/地域归属强校验。
- 字典/地域/片区/未解析队列四组五动作接口上线，Swagger `alova gen` 重新生成 `origo-travel-console` 接口定义。
- `contentManager.tsx` 支持 `dictSelect` / `countrySelect` / `regionSelect` / `citySelect` 与 `CodeLabelCell`，改造 attractions / routes / prompts 三页；新增 `/dicts`、`/geo-regions`、`/dict-unresolved` 三个页面与菜单。
- `kbAudits.service.ts` 审核建档：去掉 `region_code: ''` 硬编码，接入 `GeoResolver` 预填 `city_code` 与片区推导，国家建档强制 `iso2` 校验并自动建 `geo_region` 国家节点。
- `ai_generation_log` 写入 `destination_code`。
- **验收**：
  - 管理端 POI 列表搜「吉隆坡」「KL」「MY」或「马来西亚」都能命中对应行；表格不裸显 `malaysia`/`landmark`；编辑国家后片区下拉自动联动。
  - 手工在审核页确认一个未识别别名后，`common_dict_unresolved` 状态变为 `resolved` 且别名表落库，后续同名导入自动命中。
  - §9.2 统计 SQL 能直接跑出带中文名的国家/城市/分类报表。

### P2：C 端契约富化、Agent 编码协同、多态全球地址扩展（按业务优先级排期）

- C 端 `app` 接口返回 `category_name`/`city_code`/`city_name` 等字段，前端切换使用（同步改 i18n 兜底 `category_name || category`）。
- 行程生成：后端给 Agent 传 `country_iso2` 与 `city_hints`，Agent 输出 JSON 带 `city_code`，后端落库前校验纠正，`days` JSONB 写入 `city_code`。
- 引入 `common_address` 多态地址表（`target_type + target_id + country_iso2 + city_code + province_code + district_code + detail_address + full_address + lat + lng`）与 `AddressQuery`（借鉴 `shen-quan`，用于酒店、集合点、自定义地点）；如需地图空间检索再确认并启用 PostGIS 扩展。
- 定时数据健康度巡检任务（§9.2 D SQL）与运营报表导出按钮。

---

## 12. 风险与回滚策略

| 风险 | 影响 | 应对与回滚 |
|---|---|---|
| `attraction.category` 原地收敛为英文 code 后，C 端若仍直接渲染 `category` 会短暂露出英文 | C 端显示英文分类 | P0 收敛前确认 C 端展示逻辑；若 P0 先落库而 C 端未改，后端在 C 端响应 DTO 里做映射（把 code 转回中文名放在原 `category` 字段，另加 `category_code`），P2 再切换 C 端读新字段。**宁可后端做一层展示兼容，也不让 C 端裸奔英文 code** |
| GeoNames 自动匹配把同名小城映射错 | 个别 POI 城市归属偏差 | 匹配策略只在「别名唯一命中 + 国家一致」时自动落值；有坐标时必须与坐标逆地理结果一致才自动写，否则进 `/dict-unresolved` 人工裁决。回填 SQL 按脚本执行前自动备份表（`CREATE TABLE destination_attraction_backup_<ts> AS SELECT * FROM destination_attraction`），可按主键 `id` 精准回滚 |
| `destination_region` 与 `region_groups` JSONB 双写不一致 | 新旧读取方看到不同片区 | 所有写片区入口收口到 `DestinationRegionService.saveForDestination` 单事务内同时写表和 JSONB；禁止业务代码单独 `UPDATE destination_country SET region_groups`（在 service 层加保护注释/断言） |
| 列表加分页后，旧调用方不传分页参数行为改变 | 旧管理页一次拿不到全量下拉 | 后端 `page` 参数缺省时不截断（返回全部匹配项但格式仍为 `{ list, total }` 或兼容数组由接口版本区分）；管理端下拉类请求显式传 `page_size=200` 或专用精简 options 查询 |
| 缓存导致字典改名/停用后仍显示旧 label | 短暂 label 不一致 | 所有字典/地域写方法统一调用 `cache.del` 精确失效对应 `type_code` / `code` 键，并递增 Redis 版本号使进程内 LRU 失效 |

---

## 13. 本方案依赖的事实

- `origo-travel-backend` 使用 TypeORM（非 Prisma），实体继承 `BaseEntity`（`id` uuid、`created_at`、`updated_at`），表名集中在 `DbNameEnum`。
- 数据库 / 实体 / DTO / HTTP / query 已统一全链路 `snake_case`（仅个别历史 JSONB 内部字段如 `plan_snapshot.destinationCode` 与 console 表单局部 key 例外，本方案不强行改这些历史内部快照键以免破坏前端契约）。
- 新增接口遵循 `origo-travel-api-naming` 五动作规范，console 现有实现为 `GET list`、`GET details/:id`、`POST create`、`PUT update/:id`、`DELETE delete/:id`。
- 业务数据只允许落 `origo-travel-backend` 的 PostgreSQL / Redis；`origo-travel-agent` 无状态、不直连库，只能由后端组装参数通过 HMAC 调用传递。
- 本地方向约束：本地 PG(54330) / Redis(63800) 使用原生服务，不为本方案强开 Docker 或默认启用 PostGIS 扩展。
- `origo-trek` 字典的「只 upsert 不物理删、启停 Switch、别名表、歧义返回 null」机制与 `shen-quan` 地址的「按码取链、逐级回退父码、编码与名称双写」机制均已源码核实，可作为直接对照实现。

## 14. 有意不沿用的旧约定与外部做法

- **不沿用 `DestinationsService.updateDestination` 可改 `code`**：旧逻辑允许直接改主业务码且不级联，必须收紧为不可变。
- **不沿用 `scripts/kbSync.ts` 的 `aliasCode = { MY: 'malaysia' }` 代码常量映射**：改由数据库别名/ISO2 列维护，新增国家不再改代码。
- **不沿用 `attraction` 审核建档 `region_code: ''` 与 `category` 自由文本入库**：所有分类与地域入库前过 Resolver + 强校验或进待确认队列。
- **不沿用 `origo-trek` 的 `overseas_<ISO2>` 把国家混进城市字典、以及 `CONTINENT_BY_COUNTRY` 代码常量推大洲**：大洲落 `continent_code` 列，国家与城市在同一地域树里用显式 `level` 区分。
- **不沿用 `shen-quan` 的固定 province/city/district/street 四表结构、`00`/`0000` 尾数层级判断与仅靠名称 LIKE 拼链**：全球层级不规则，改用自关联 `parent_code` + 显式 `level` + 别名表精确匹配。
- **不沿用 console 列表「全量拉取 + 前端 `JSON.stringify` 内存搜索」与「`type:"text"` 手填编码」**：改服务端筛选分页与下拉联动。


---

## 附：P0 落地验收记录（2027-01-02）

按「不做旧表兼容、重建编码体系」原则完成 P0 落地并实测通过：

### 后端（origo-travel-backend）
- **数据表（7 张新增 + 业务列调整）**：`dict_group`、`dict_item`、`geo_country`（252 国）、`geo_city`（14,630 城，GeoNames ID 外部键 + slug 内部 code）、`region_mapping`（1,146 条内置映射，含 `REGION_TO_CITY_ALIASES` 与历史区域码 `west/kl` 等）、`unresolved_code`（未识别编码队列）；`destination`/`attraction`/`recommended_route` 改为存标准 code（`destination_code` 引用 `geo_country.code`、`attraction.category` 引用 `poi_category` code、`route.theme` 引用 `destination_category` code、城市统一 `city_codes`）。
- **核心服务 `CodeDictionaryService`**（`libs/middleground/src/dict/codeDictionary.service.ts`）：内存缓存 + 失效刷新；`resolveDictCode` 按 `code/value/name_zh/name_en/name_zh_hant/aliases` 匹配并做繁简归一（`traditionalToSimplified`）；`resolveCountry`（code/ISO2/中文/别名）、`resolveCity`（code/中文名/英文名/别名/城市前缀如 `KL`、`槟城`）；写路径 `normalizeAttractionInput` / `normalizeRouteInput` / `normalizeDestinationInput` 自动把别名、ISO2、中文名归一为 code，未命中写 `unresolved_code` 并兜底 `other`/`classic`。
- **治理接口**（`/api/v1/code-governance`）：`overview`、`stats`、`sync-geonames`、`rescan`、`seed`（幂等合并不存在的 seed 与别名）、`unresolved/list|details|resolve`（确认目标 code 时可自动建 `region_mapping` 并回刷业务存量行）。
- **字典与国家城市接口**：`/api/v1/dict/*`、`/dict-items/*`、`/geo/countries/*`（含 `options`、大洲过滤）、`/geo/cities/*`（含 `search` 别名搜索）、`/region-mappings/*`。
- **KB 抓取类别直接产 code**：`POI_CATEGORY_MAP` 直接映射为 `museum/gallery/religion/park/other/attraction` 等 code，`kbAudits` 审核入库走 `normalizeAttractionInput`。
- **C 端与后端双应用**：`nest build console` / `nest build app` 重建 `dist` 并重启 3000、3001（注意 Swagger DTO 依赖 Nest CLI 编译，不可直接用裸 `tsc` 产物替代正式运行）。

### 管理端（origo-travel-console）
- 新增菜单组「编码与字典」（权限 resourceKey `dicts/geo/code-governance`）：
  - `/dicts` 字典分组 + 字典项两级 CRUD（code、简繁中英文名、英文、别名、排序、启停）；
  - `/countries` 国家主数据 CRUD（ISO2/ISO3/中文名/英文名/大洲/亚区/币种/搜索）；
  - `/cities` 城市主数据 CRUD（城市 code/中文名/英文名/国家/GeoNames ID/经纬度/别名，大洲与国家下拉过滤 + 中文名搜索）；
  - `/code-governance` 编码治理台：总览卡片、GeoNames 同步、幂等补种子、存量重扫归一、标准编码统计报表数据源、别名/历史区域码映射 CRUD、未识别编码人工确认归一。
- 改造 `/attractions`（类别/目的地 select、城市自动归一、类别与城市展示中文 label、OTA 携程/Trip.com 外链）、`/routes`（主题 select、城市列表自动转 `city_codes`）、`/destinations`（大洲筛选、去掉旧 `regionGroups` 文本框），编辑保存统一走后端归一。
- `npm run gen:api` 后接 `node scripts/fix-alova-types.mjs` 把 `Alova2Method` 修回 Promise 泛型供 UI 直接 `await`。

### 验收结果
- `pnpm build:libs`、`nest build console`、`nest build app` 通过；后端 Jest **7 套件 / 42 用例全过**；console `tsc --noEmit`、`eslint`、`pnpm build` 通过。
- HTTP 实测：CRUD 与别名归一全链路通过（`MY/马来西亚 → malaysia`、`KL/吉隆坡 → kuala-lumpur`、`自然风光/自然風光 → nature`、`博物馆/紀念館 → museum`、`岛屿/海島 → beach`、`category_label`/`city_name` 自动回填）；未识别项 resolve 接口自动建映射并置为 `resolved`。
- ego-browser UI 实测登录与 `/dicts`、`/code-governance`、`/countries`、`/cities`（搜「吉隆坡」命中 `kuala-lumpur`）、`/attractions`（中文类别与城市标签列、OTA 外链）页面正常。

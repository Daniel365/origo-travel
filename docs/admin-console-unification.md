# 管理后台统一方案：全面学习源弈行后台 + 吸收 meta-tactics 管理端

> 状态：方案已定稿，随本文档执行落地（先写文档，再执行）。
> 主体：`origo-travel-console`（Next.js 16 + React 19 + Base UI + Tailwind v4 + alova）。
> 参考对象：
> - **源弈行后台** `/Applications/MyWork/origo-trek/apps/admin`（Nuxt 3 + Tailwind 4 + reka-ui / shadcn-vue）——**本次对齐的第一基准**。
> - **meta-tactics 后台** `/Applications/MyWork/meta-tactics/meta-tactics-media/apps/admin`（Nuxt 4 SPA + reka-ui）——**第二参考，择优吸收**。

---

## 1. 目标与边界

### 1.1 用户目标

1. 后台管理全面学习**源弈行**的后台管理，使两套后台管理在**结构、交互规范、权限模型、列表状态机、错误反馈、视觉壳层**上统一。
2. 同时学习 **meta-tactics** 的后台管理，吸收其在**侧栏折叠与移动抽屉、顶栏面包屑与全局跳转搜索、三态组件、分页跳页、必填确认原因、主题切换**上的成熟做法。

### 1.2 统一什么、保留什么

- **统一的是「规范与体验骨架」**：权限判定与页面三态（denied/read/write）、菜单过滤与最长前缀激活、侧栏分组折叠 + 顶栏壳层、列表查询状态机与 URL 同步、加载/错误/空三态分离、分页器（pageSize + 跳页）、结构化错误提示（`ErrorNotice`）、语义徽标、二次确认（支持要求填写原因并叠层展示）、登录页视觉与错误呈现。
- **保留各自技术栈**：`origo-travel-console` 继续用 Next.js 16 + React 19 + Base UI + alova；不把它改写成 Vue/Nuxt，不引入 reka-ui / shadcn-vue / Pinia。
- **保留各自业务域**：origo-travel 的圈子审核、会员规格与权益、目的地/路线/提示词/景点、行程与生成日志、AI 模型配置都是自身业务，不照搬源弈行的稿件/广告/安装 HTTP 接口业务。
- **不臆造后端能力**：
  - 前端权限只做**菜单可见性、按钮可用性与体验层拦截**，真正鉴权仍由后端 `ActiveAdminGuard` + `@Roles` 保证（与源弈行 CONVENTIONS 铁律一致）。
  - 不新增源弈行式 `/install` HTTP 接口（源弈行需要 Web 安装向导填数据库连接；origo-travel 已有幂等初始化 CLI `origo-travel-backend/scripts/dbInit.ts` 与本机原生 PG/Redis 约定，见第 9 节）。

---

## 2. 三套后台现状对比

| 维度 | origo-travel-console（改造前） | 源弈行 admin（主学） | meta-tactics admin（辅学） |
|---|---|---|---|
| 壳层 | 左栏 `w-14 md:w-56` + `<main>`，**无顶栏** | 侧栏分组可折叠 + 顶栏上下文/用户区 | 可折叠侧栏 + 移动抽屉 + 顶栏面包屑/全局搜索/环境徽标 |
| 侧栏 | 移动端仅图标无抽屉；分组不可折叠；全量渲染不按角色过滤 | `visibleNavGroups(role)` 按 `requires` 过滤；激活组自动展开 | 桌面宽度折叠 localStorage 记忆；移动抽屉锁滚动、路由变化关闭 |
| 菜单激活 | `navContext` 顺序 find 返回第一个匹配 | `activeNavFor` **最长前缀**只选 1 个；`withActiveGroupOpen` 强制展开激活组 | 同思路 + 详情页 `EXTRA_PAGES` 补充面包屑 |
| 权限模型 | `profile.role === 'admin'` 散落各页；菜单对 operator 不隐藏；operator 访问 `/system-users` 会真实发出 403 请求 | `lib/permissions.ts` `can(role, resource, action)`；`pageAccess` → `denied/read/write`；`PageAccessNotice` denied 不发请求 | 支持 `resource:*` 通配；写按钮 ghost/sm + destructive 红字 |
| 列表状态 | `usePagedList` 只有 loading，失败仅 toast；筛选不同步 URL；`setQuery` 丢弃白名单外字段 | 列表查询状态机 + URL 查询参数同步 + 错误与空态严格区分 | `DataState.vue` loading 骨架 / error Alert+重试 / empty 图标+CTA，**error 绝不画成 empty** |
| 分页 | 仅上一页/下一页 + 文本 | 分页组件 + 筛选重置页码 | `Pagination.vue`：`pageSizeOptions` + 「跳至 N 页」+ 切 pageSize 回第 1 页 |
| 三态组件 | 无；`DataTable` 内嵌一行文字 | `ErrorNotice` / `PageAccessNotice` / `StatusBadge` | `DataState.vue` + `Badge`（success/warning/maintenance） |
| 徽标 | default/secondary/destructive/outline/ghost/link | `success/warning/info` + label 映射 | 语义色 soft 变体 |
| 二次确认 | `useConfirm` 返回 `boolean`，已有 `elevated` 叠层与 `closable=false` | 叠层确认规范 | `useConfirm({ requireReason: true })` 返回原因字符串/null，关闭必 settle |
| Input / 弹窗 | **已对齐 meta-tactics v1.0**（小眼睛保焦点、IME 保护、`Modal` 基于 Base UI，`closable=false`、`elevated`） | 一致规范 | Input `LAYOUT_RE`、pointerdown.prevent 保选区、Dialog `closable=false` + `elevated`（已完成） |
| 错误展示 | 一行 `tError` 字符串 / toast，无错误码与详情折叠 | `ErrorNotice.vue`：友好文案 + request_id（如有）+ `<details>` 原始详情；`describeApiError` 含 HTTP 状态 | 错误提示与表单内 `Alert` 统一 |
| 登录页 | 灰底 `bg-muted/30` + 朴素小卡片 | `layouts/auth.vue` 深色底 + indigo/sky 径向光斑 + `bg-white/95 backdrop-blur` 卡片 + 角色权限说明 + `ErrorNotice` | 品牌卡 + 语义提示 |
| 主题 | `.dark` CSS 变量已定义但未挂 `ThemeProvider`，`Toaster theme="light"` 写死，`--font-sans` 自引用 | 支持亮暗 | 支持亮暗切换 |
| 配置页 | `system-config` 有 SMTP/验证码/圈子/原始项 4 个 tab；后端已有 `ai_config` 却无专属表单 | AI 配置有结构化表单与掩码保留 | 表单行内错误与保存反馈 |
| 掩码密钥保存 | **存在缺陷**：列表返回 `******`，SMTP 不改密码保存会把 `"******"` 写回数据库覆盖真密码 | 后端合并脱敏占位 | — |

---

## 3. 借鉴映射决策（谁学什么）

| 能力 | 主参考 | 落地方案（适配 Next 16 + React + Base UI） |
|---|---|---|
| 权限资源矩阵与页面三态 | 源弈行 `permissions.ts` / `pageAccess` / `PageAccessNotice` | 新建 `src/lib/permissions.ts`、`src/components/business/pageAccessNotice.tsx`；菜单按角色隐藏，`denied` 页不发请求 |
| 菜单过滤/最长前缀/非菜单详情面包屑 | 源弈行 `lib/nav.ts` + meta-tactics `EXTRA_PAGES` | 重写 `src/config/nav.ts`：`resource`、`key`、`visibleNavGroups`、`activeNavFor`、`withActiveGroupOpen`、`navBreadcrumbs` |
| 侧栏折叠 + 分组折叠 + 移动抽屉 | 源弈行分组折叠 + meta-tactics 宽度折叠/抽屉 | 重写 `sidebar.tsx`：桌面 `w-60 ↔ w-16` 持久化、分组 chevron 折叠、移动 `Drawer` 遮罩锁滚动 |
| 顶栏（面包屑 + ⌘K 跳转搜索 + 环境徽标 + 主题 + 用户菜单） | meta-tactics | 新建 `src/components/layout/topbar.tsx` 与 `adminShell.tsx`；搜索跳转列表页 `?keyword=...` |
| 列表查询状态机 + URL 同步 | 源弈行 useListPage 思想 | 新建 `src/lib/urlQuery.ts` + 升级 `usePagedList`；**不用 `useSearchParams()`**，改用 `window.location.search` + `history.replaceState` + `popstate`/自定义事件监听，规避 Next 16 静态预渲染强制 `<Suspense>` 限制且保留 `router.replace` 分享链接能力 |
| 三态组件 `DataState` | meta-tactics `DataState.vue` | 新建 `src/components/table/dataState.tsx`（同时提供块级 `<DataState>` 与表格行 `<DataStateRow>`），`DataTable` 接入 `error/onRetry/emptyText`；加载中用骨架行，错误态显示 `ErrorNotice` + 重试，绝不把 error 画成 empty |
| 分页器增强 | meta-tactics `Pagination.vue` | `Pagination` 新增可选 `pageSizeOptions`（默认 `[10,20,50,100]`）、页码窗口、「跳至 N 页」；`onChange` 回调签名扩为 `{ page, pageSize }`（旧调用解构 `page` 完全兼容） |
| 搜索框受控同步 | 源弈行筛选回显 | `SearchBar` 支持可选受控 `value`（URL 恢复时回显），保留非受控兼容；清空回第 1 页 |
| 二次确认填写原因 | meta-tactics `requireReason` | `ConfirmProvider` 重载 `useConfirm`：传 `requireReason: true` 时返回 `Promise<string \| null>`，否则 `Promise<boolean>`；内部用 `Textarea`，trim 非空才放行，关闭/取消 settle `null/false` |
| 结构化错误展示 | 源弈行 `ErrorNotice.vue` + `describeApiError` | 新建 `src/components/ui/alert.tsx`、`src/components/business/errorNotice.tsx`；展示友好文案（`tError`）、HTTP `statusCode`、业务 `code`、若后端真返回 `request_id` 才显示、`<details><pre>` 折叠 `data/message/stack` |
| 语义徽标与必填红星 | 源弈行 `StatusBadge` + meta-tactics `Badge`/`Label` | `Badge` variant 增加 `success`、`warning`、`info`（含 dark 适配）；`Label` 增加可选 `required` 红星；`BoolColumn` true 用 `success` |
| 深色主题与全局样式 | meta-tactics + 现有 shadcn 变量 | 根 layout 挂 `next-themes` `ThemeProvider`（`attribute="class" defaultTheme="system" enableSystem`），`Toaster` 改 `theme="system"`，修 `--font-sans: var(--font-geist-sans)`，顶栏提供浅色/深色/跟随系统切换 |
| 登录页与鉴权壳 | 源弈行 `layouts/auth.vue` + `LoginForm.vue` | 登录页改为光斑渐变背景 + 毛玻璃卡片 + 底部角色权限说明 + `ErrorNotice`；`AuthGuard` 跳转 `next` 保留 query，失败页用 `ErrorNotice` 展示真实错误与重试 |
| AI 模型配置表单 | 源弈行结构化配置卡 + origo-travel 现有 SMTP 卡模式 | `/system-config` 新增 `AI 模型` Tab，读写 `system_config` key=`ai_config`（`provider` mock/openai、`api_key`、`api_base`、`model`、`timeout` 5–600、`temperature` 0–2），`api_key` 用 `PasswordInput` 并支持脱敏占位 |
| 脱敏密钥写回保护 | 源弈行后端口径（掩码不覆盖真值） | 后端 `SystemConfigService.update` 递归合并：JSON 中敏感键值为 `MASK`（`******`）时保留库中原真值，并补 Jest 单测；一次修好 SMTP 与 AI Key |

---

## 4. 权限与页面访问设计

### 4.1 角色与后端事实矩阵

origo-travel 后端角色只有 `admin`（管理员）与 `operator`（运营）。**后端控制器 `@Roles` 真实现状**：

| 资源键 `ResourceKey` | 后端接口鉴权 | admin | operator | 备注 |
|---|---|---|---|---|
| `dashboard`（`/`） | 登录即可 | read/write（无写操作） | 同左 | 概览页 |
| `users` | 无 `@Roles`（登录后台即可） | read / write / delete | read / write / delete | 调整方案、状态均有二次确认 |
| `membership` | 无 `@Roles` | 全动作 | 全动作 | 会员规格与权益 |
| `circles` | 无 `@Roles` | read / write / delete | read / write / delete | 圈子审核 |
| `destinations` / `routes` / `prompts` / `attractions` | 无 `@Roles` | 全动作 | 全动作 | 内容与供给 |
| `trips` | 无 `@Roles` | 全动作 | 全动作 | UI 本身只读（查看详情） |
| `logs` | 无 `@Roles` | 全动作 | 全动作 | 生成日志（只读视图） |
| `site-config` | 无 `@Roles` | 全动作 | 全动作 | 站点品牌与展示配置 |
| `system-users` | `@Roles(ConsoleRole.admin)` | read / write / delete | **无权限（denied）** | 菜单对 operator 隐藏；直输 URL 显示拒绝页且不发请求 |
| `system-config` | `@Roles(ConsoleRole.admin)` | read / write / delete | **无权限（denied）** | 同上 |

### 4.2 前端 API 形状（保持 origo-travel「参数对象」调用习惯）

```ts
export type ConsoleRoleName = "admin" | "operator";
export type ResourceKey = "dashboard" | "users" | "membership" | "circles" | "destinations" | "routes"
  | "prompts" | "attractions" | "trips" | "logs" | "site-config" | "system-users" | "system-config";
export type ResourceAction = "read" | "write" | "delete";
export type PageAccess = "denied" | "read" | "write";

export function can({ role, resource, action }: { role: string; resource: ResourceKey; action: ResourceAction }): boolean;
// 支持 "*" 或 `${resource}:*` 通配（吸收 meta-tactics 思路），未知角色一律 false（fail-closed）

export function pageAccess({ role, readResource, writeResource, writeAction }: {
  role: string;
  readResource: ResourceKey;
  writeResource?: ResourceKey | null; // 显式传 null 表示该页对当前角色只读
  writeAction?: ResourceAction;       // 默认 'write'
}): PageAccess;

export function combinedPageAccess({ accesses }: { accesses: readonly PageAccess[] }): PageAccess;
export function canAny({ role, resource, actions }: { role: string; resource: ResourceKey; actions: readonly ResourceAction[] }): boolean;
export function roleLabel(role: string): string;
export function deniedMessage({ role, pageTitle, requirement }: { role: string; pageTitle: string; requirement: string }): string;
export function readOnlyMessage({ role, pageTitle }: { role: string; pageTitle: string }): string;
```

### 4.3 `PageAccessNotice` 行为

- `access === "denied"`：渲染告警卡片（OctagonAlert 图标、标题「无访问权限」、说明文案含当前角色与所需权限、返回概览按钮）；页面组件在 `denied` 分支直接返回该组件，**不挂载业务数据 hooks 请求**（同时 `usePagedList` 新增 `enabled` 参数做双保险）。
- `access === "read"`：渲染琥珀色「只读模式」提示条，业务页根据 `canWrite = access === "write"` 隐藏/禁用新建、编辑、删除、行内修改控件。
- `access === "write"`：不渲染提示，正常渲染。

---

## 5. 布局壳与导航设计

```
<AuthGuard>
  <ConfirmProvider>
    <AdminShell>            // 管理折叠状态、移动抽屉开关、⌘K 搜索聚焦
      <Sidebar />           // 桌面固定侧栏（折叠/展开 + 分组折叠）+ 移动端抽屉
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar />          // 面包屑 + 全局跳转搜索(⌘K) + 环境徽标 + 主题切换 + 用户菜单(绑定邮箱/退出)
        <main className="min-w-0 flex-1 overflow-y-auto bg-muted/20 p-4 md:p-6">{children}</main>
      </div>
    </AdminShell>
  </ConfirmProvider>
</AuthGuard>
```

- **菜单数据**：每个 `NavItem` 增加 `resource: ResourceKey`；`NavGroup` 增加稳定 `key`（`overview/users/content/operations/system`）。
- **可见性**：`visibleNavGroups(role)` 过滤掉 `can(role, item.resource, 'read') === false` 的菜单项，空分组不渲染。
- **激活与面包屑**：`activeNavFor({ pathname })` 只匹配最长前缀的单个 `NavItem`（`/` 仅精确匹配）；`navBreadcrumbs({ pathname })` 返回 `[分组名, 菜单页名, 子页名?]`，子页由 `extraPages` 表覆盖：
  - `/destinations/new` → 「新建目的地」（挂在 `/destinations` 下）
  - `/destinations/:id`（非 `new`）→ 「编辑目的地」
  - `/trips/details/:id` → 「行程详情」（挂在 `/trips` 下）
- **侧栏**：
  - 桌面展开宽 `w-60`、折叠宽 `w-16`，折叠态持久化到 `localStorage("mt_console_sidebar_collapsed")`，悬停图标有 `title` 提示。
  - 分组标题可点击折叠/展开（ChevronDown 旋转），折叠状态持久化；`useEffect` 监听路由变化调用 `withActiveGroupOpen` 确保当前激活组展开。折叠侧栏宽度时所有图标直接可点跳转。
  - 移动端（`< md`）侧栏收进抽屉：顶栏汉堡按钮打开，`fixed inset-0 z-50` 遮罩 + 左侧 `w-64` 面板，打开时锁 `document.body.style.overflow`，Esc 关闭，路由变化自动关闭。
- **顶栏**：
  - 左：移动菜单按钮 + 桌面侧栏折叠按钮 + 面包屑（当前页加粗，中间层级可点）。
  - 中右：**全局跳转搜索框**——输入文字实时下拉匹配菜单项（按标题/描述模糊匹配，无匹配显示提示）；选择菜单（点击或 ↑/↓ + Enter）跳到「该菜单路径 + `?keyword=输入词`」（若输入词为空则仅跳菜单路径）。`⌘K` / `Ctrl+K` 全局聚焦该搜索框，`Esc` 关闭下拉并 blur。
  - 右：环境徽标（`localhost`/`127.0.0.1`/`[::1]` 显示「本地开发」`secondary`，否则显示「线上环境」`warning`）；主题切换（Sun/Moon 循环 浅色→深色→跟随系统，下拉三项）；用户菜单（点击用户名弹出：角色 Badge、邮箱状态、绑定邮箱、退出登录）。
- **绑定邮箱**：从 `sidebar.tsx` 抽取为独立 `src/components/layout/bindEmailDialog.tsx`（复用给顶栏用户菜单触发），保留 60s 冷却、`devCode` 提示、`ErrorNotice` 错误展示。

---

## 6. 列表状态机与 URL 同步设计

### 6.1 `urlQuery.ts`

支持键：`page`（正整数，默认 1）、`pageSize`（正整数，默认 `pageSizeDefault`）、`keyword`（字符串）、`status`（字符串）及页面自定义字符串键。
- `parseListQueryFromUrl({ defaults, extraKeys }): ListQuery`：读取 `window.location.search`；非法数字/非正整数回落默认；`keyword` 去 trim。
- `serializeListQuery({ query, defaults, extraKeys }): string`：与 `defaults` 相同的键**不写入** URL（保持地址干净，如默认 page=1、pageSize=20、keyword 空都不写）。
- `replaceListQueryInUrl({ search })`：用 `window.history.replaceState` 替换当前 URL（不触发 Next 页面重挂载、不丢滚动位置），并 `window.dispatchEvent(new Event("mt:urlchange"))` 通知同页其它订阅方。
- 监听 `popstate` 与 `mt:urlchange`：浏览器前进/后退时回写 `query`（不回环写 URL）。

### 6.2 `usePagedList` 升级（向后兼容）

```ts
interface UsePagedListInput<T> {
  fetcher: (input: { query: ListQuery }) => Promise<Paged<T>>;
  enabled?: boolean;            // 默认 true；false 时不请求、清空 loading（配合 denied 双保险）
  urlSync?: boolean;            // 默认 true：开启 URL 双向同步
  defaultQuery?: Partial<ListQuery>; // 如 { pageSize: 20 } 或自定义筛选默认值
  extraQueryKeys?: readonly string[]; // 需要参与 URL 同步的扩展字段名
}
export interface PagedListState<T> {
  rows: T[];
  pageInfo: PageInfo;
  loading: boolean;
  error: unknown | null;        // 新增：最近一次请求错误（成功后清空）
  query: ListQuery;
  setQuery: (input: { patch: Partial<ListQuery>; resetPage?: boolean }) => void;
  reload: () => void;
  replaceRow: ...;
  removeRow: ...;
}
```

规则：
1. 初始 `query` 在客户端由 `parseListQueryFromUrl({ defaults: { page:1, pageSize: pageSizeDefault, ...defaultQuery }, extraKeys })` 合并生成（首帧 SSR 用 `defaultQuery` 避免 hydration 不一致：客户端首次 effect 内若 URL 与初始 query 不同则同步一次——实现上首屏初始值用 `defaultQuery` 默认态，mount effect 立刻读 URL 合并，若不同再触发一次请求；为避免首屏白发一次默认请求，把初始 `loading` 置 true 并在 mount 读取 URL 后一次性发请求）。
2. `query` 变化时写回 URL（`replaceState`，仅序列化非默认键）。
3. `setQuery({ patch })`：合并非 `undefined` 字段（保留额外键，不再白名单丢弃）；若 patch 显式给了 `keyword`/`status`/额外筛选键但**没给 `page`**，自动把 `page` 归 1；若给了 `pageSize` 且与旧值不同且没给 `page`，自动 `page: 1`。
4. 请求竞态保护：用递增 `requestSeq` ref，仅最新一次请求可写 `rows/pageInfo/error/loading`。失败时**保留旧 `rows` 与 `pageInfo`**，`setError(err)`，不再重复弹 toast（错误直接展示在表格 `ErrorNotice` 内，避免 toast + 表格双重噪音；调用方也可读取 `list.error`）。
5. 卸载或 `enabled=false` 时取消当次写回。

### 6.3 分页器 / 搜索框 / 三态接入页面

- `Pagination`：
  - props：`pageInfo`、`onChange: (input: { page: number; pageSize: number }) => void`、可选 `disabled?: boolean`、`pageSizeOptions?: readonly number[]`。
  - 布局：左侧「共 X 条 · 第 p / P 页」+ 每页条数选择（原生/OptionSelect 下拉）；右侧页码窗口（首页/末页恒显，`p-1..p+1`，间隔省略号）、上一页/下一页、「跳至 [input] 页」（Enter 或 blur 触发，自动 clamp 1..pages，输入非数字忽略）。
- `SearchBar`：新增可选 `value?: string`（受控同步：当外部 `value` 变化且不同于内部输入时同步内部 state），提交 `keyword.trim()`；`onSearch` 回调签名不变。
- 接入页面（6 个 `usePagedList` 页面）：
  - `/users`（`users`）、`/trips`（`trips`）、`/logs`（`logs`）、`/destinations`（`destinations`）、`/system-users`（`system-users`）、`/system-config`（`system-config` 原始配置 tab）。
  - 每个页面把 `<DataTable ... error={list.error} onRetry={list.reload} emptyText={...} />` 接上；`Pagination` 的 `onChange={({ page, pageSize }) => list.setQuery({ patch: { page, pageSize } })}`；`SearchBar` 传 `value={list.query.keyword ?? ""}`。
  - 非 `usePagedList` 的本地过滤表格（`contentManager`、`circles`）也接入 `DataTable` 的错误态与增强分页样式（如已有本地分页则只接 `error/onRetry`）。
  - 在 6 个页面及有写操作的列表页加 `pageAccess` 控制：`users` 行内修改按 `canWrite` 禁用；`destinations` 新建/编辑/删除/开关按 `canWrite` 控制。

---

## 7. 错误与反馈组件规范

### 7.1 `Alert`（`src/components/ui/alert.tsx`）

shadcn 结构：`Alert({ variant: "default" | "destructive" | "warning" | "info" | "success", ... })` + `AlertTitle` + `AlertDescription`，纯 CSS Grid 布局，支持图标作为首个子元素。

### 7.2 `ErrorNotice`（`src/components/business/errorNotice.tsx`）

Props：`{ error: unknown; title?: string; onRetry?: () => void; compact?: boolean; className?: string }`。
- 用 `ApiError.from({ error })` 归一：
  - 友好主文案：`tError({ error })`（命中 `errors.<CODE>` 字典，缺失时回退 `error.message || errors.UNKNOWN`）。
  - 元信息行：`HTTP {statusCode}`（`statusCode > 0` 时）+ `code: {code}` + 若 `error.data` 中存在字符串 `request_id` 则显示 `request_id: ...`（**后端没返回就不伪造**）。
  - `<details>`「错误详情（details）」：`<pre>` 输出格式化 JSON（包含 `code`、`statusCode`、`message`、`data`；非 `ApiError` 则输出 `String(error)` / message）。`compact` 模式下隐藏折叠详情只留一行元信息。
- `onRetry` 存在时在标题右侧显示「重试」小按钮。
- 应用场景：登录失败、忘记密码失败、绑定邮箱失败、`AuthGuard` 初始化失败、`DataTable` 错误态、页面级加载失败、`(admin)/error.tsx` 路由错误边界。

### 7.3 `Badge` 与 `EnumColumn`

- `badge.tsx` 新增 variant：
  - `success`: `bg-emerald-500/10 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-400`（配 ring/hover 色）
  - `warning`: `bg-amber-500/10 text-amber-700 dark:bg-amber-500/20 dark:text-amber-400`
  - `info`: `bg-sky-500/10 text-sky-700 dark:bg-sky-500/20 dark:text-sky-400`
- `columns.tsx` `BadgeVariant` 同步扩宽；`BoolColumn` true 改 `variant="success"`。
- 常用 `EnumColumn` variants 更新为语义色：`generationStatus.success` → `"success"`、`accountStatus.active` → `"success"`、`disabled` → `"destructive"`。

---

## 8. AI 模型配置 Tab 与脱敏密钥后端修复

### 8.1 `/system-config` 新增「AI 模型」Tab（`value="ai"`）

- 数据键：`ai_config`，类型 `json`。后端 `normalizeAiConfig` 契约（`origo-travel-backend/libs/middleground/src/ai/aiConfig.ts`）：
  - `provider`: `"mock" | "openai"`（默认 `"mock"`）
  - `api_key`: string（敏感字段，加密存储、列表脱敏）
  - `api_base`: string（默认 `https://api.openai.com/v1`，须 `http(s)://` 开头）
  - `model`: string（默认 `gpt-4o-mini`）
  - `timeout`: number（5–600 秒，默认 60）
  - `temperature`: number（0–2，默认 0.4）
- 表单：服务商 `OptionSelect`（mock 本地模拟 / openai OpenAI 兼容接口）、API Key `PasswordInput`（placeholder 显示脱敏提示「已配置，留空或保持 ****** 表示不修改」）、API Base URL、模型名、超时秒数、温度滑值/数字输入；`provider="mock"` 时提示「本地模拟模式不向模型服务发送 API Key」。保存走现有 `saveJsonConfig`（create-or-update，失败在表单顶部渲染 `ErrorNotice`）。
- 后端校验保护：保存前前端校验 `api_base` URL 格式、`timeout` 5–600、`temperature` 0–2，非法在表单内提示不提交。

### 8.2 后端脱敏值覆盖缺陷修复

现状：`SystemConfigService.toView` 把敏感叶（正则 `/(pass(word)?|secret|token|api_key|access_key)/i`）替换为 `"******"`，但 `update` 直接把前端 JSON 写库。前端若回传了脱敏 JSON，会把 `"******"` 当真密码保存（现有 `submitSmtp` 在 `smtp.smtp_pass` 为空时回传 `current.smtp_pass` 即 `"******"`，会覆盖真实密码）。

修复方案（最小且根治）：在 `SystemConfigService.update` 中，`type === json` 且同时存在新 `value` 与旧行值时，调用私有方法 `mergeMaskedSecrets({ next, prev })`：
- 递归遍历 `next` 的普通对象键：若键名命中 `SENSITIVE_FIELD` 且值为字符串 `MASK`（`******`），则替换为 `prev?.[key]` 的字符串原值（`prev` 对应值不是字符串或为空则置 `''`）；其它对象递归合并，数组与非敏感字段保持 `next` 原样。
- 同步把 `submitSmtp` 空密码分支改为不传该字段或传 `"******"` 让后端合并（保留显式清空密码的方式：走「重置」或 reveal-secret；文档注明留空/****** 均视为不修改）。为兼容前端「清空密码」诉求，约定：**`"******"` 视为不修改（后端合并原值）**，空字符串 `""` 视为显式清空。SMTP 前端空输入时传 `"******"` 即可安全保留原密码，AI Key 同理。
- 测试：在 `origo-travel-backend/libs/middleground/src/systemConfig/systemConfig.service.spec.ts` 新增 Jest 单测，覆盖：① 更新 `ai_config` 传 `api_key: "******"` 时保留库中已解密的 `api_key`；② 传新 key 时覆盖；③ SMTP 嵌套/非敏感字段不受影响；④ 显式空串 `""` 可清空。跑 `pnpm test -- systemConfig.service.spec.ts` 与后端 `tsc`/build 验证。

---

## 9. 初始化与基线数据（明确不走 `/install` HTTP 的理由）

- 源弈行 `/install` 面向「裸机部署时尚未建库建表、需网页填写数据库连接与 INSTALL_TOKEN」的场景。
- origo-travel 已有约定：本机原生 PostgreSQL(54330)/Redis(63800) 由工作区管理，幂等初始化脚本 `origo-travel-backend/scripts/dbInit.ts` 负责建表、种子管理员（`CONSOLE_SEED_ADMIN_PASSWORD`）与基线配置（`email_config`/`email_verification`/`circle_access`/`ai_config`/`site_config` 等），且 `NODE_ENV=production` 禁用。
- 因此在 `system-users` 或文档说明页提供**初始化指引入口**即可（文档列出命令），不在后台暴露未授权写库/改环境配置的 HTTP 安装接口。命令示例：
  ```bash
  cd origo-travel-backend && pnpm db:init
  ```

---

## 10. 文件改动清单

### 新增（origo-travel-console）
- `src/lib/permissions.ts`
- `src/lib/urlQuery.ts`
- `src/components/business/errorNotice.tsx`
- `src/components/business/pageAccessNotice.tsx`
- `src/components/ui/alert.tsx`
- `src/components/ui/skeleton.tsx`
- `src/components/table/dataState.tsx`
- `src/components/layout/topbar.tsx`
- `src/components/layout/adminShell.tsx`
- `src/components/layout/bindEmailDialog.tsx`
- `src/app/(admin)/error.tsx`

### 修改（origo-travel-console）
- `src/types/common.ts`：`ListQuery` 增加 `[key: string]: string | number | undefined` 索引签名以支持扩展筛选键（同时保持 `page`/`pageSize` number 类型）。
- `src/hooks/usePagedList.ts`：`enabled`、`urlSync`、`defaultQuery`、`extraQueryKeys`、`error`、竞态序号、筛选变更自动回第 1 页。
- `src/components/table/dataTable.tsx`、`pagination.tsx`、`searchBar.tsx`、`columns.tsx`
- `src/components/ui/badge.tsx`、`label.tsx`
- `src/components/confirmProvider.tsx`：`requireReason` + `Textarea` + 重载返回类型 + 自定义按钮文案。
- `src/config/nav.ts`：`resource`、`key`、`visibleNavGroups`、`activeNavFor`、`withActiveGroupOpen`、`navBreadcrumbs`。
- `src/components/layout/sidebar.tsx`：重构桌面/移动双形态与分组折叠；`authGuard.tsx`：`next` 保留 search + `ErrorNotice`。
- `src/app/(admin)/layout.tsx`：改用 `AdminShell`。
- `src/app/layout.tsx`：挂 `ThemeProvider`、`Toaster theme="system"`。
- `src/app/globals.css`：修 `--font-sans` 自引用。
- `src/app/login/page.tsx`：源弈行风格外壳 + `ErrorNotice`（保留忘记密码 Modal 与 `RedirectTarget`）。
- 6 个列表页（`users`、`trips`、`logs`、`destinations`、`system-users`、`system-config`）+ `system-config` 增加 AI 模型 Tab。
- `src/i18n/zhCN.ts`：补齐 `common`（分页、跳页、每页条数、错误详情）、`permissions`、`topbar`、`theme`、`aiConfig`、`systemConfig.tabs.ai` 等文案；已有 key 不改名。

### 修改（origo-travel-backend）
- `libs/middleground/src/systemConfig/systemConfig.service.ts`：`mergeMaskedSecrets` 保留脱敏占位原值。
- `libs/middleground/src/systemConfig/systemConfig.service.spec.ts`：新增 Jest 单测。

---

## 11. 验收标准与执行顺序

### 执行顺序
1. 写本文档（本步骤）。
2. 后端脱敏合并 + Jest 单测。
3. Console 基础层（i18n、Badge/Label/Alert/Skeleton、permissions、urlQuery、ErrorNotice、PageAccessNotice、DataState、usePagedList、Table/Pagination/SearchBar、ConfirmProvider）。
4. 壳层与导航（nav.ts、bindEmailDialog、Sidebar、Topbar、AdminShell、layout、ThemeProvider、AuthGuard、error.tsx、登录页）。
5. 6 个列表页接入 + `/system-config` AI 模型 Tab。
6. 静态检查：`pnpm exec tsc --noEmit`、`pnpm lint`（console）、后端 jest 单测与后端编译。
7. **先停 `console` dev 再 `pnpm build`**（严禁 dev 运行时直接 `next build` 覆盖 `.next`），构建通过后用工作区编排重启 `console`（`npm run dev console` 或等价后台托管命令，确认 5173 监听且 `backend:console` 3000 正常）。
8. 用 `ego-browser` 做真实浏览器验收（管理员 admin 账号登录）：
   - 登录页光斑卡片与错误 `ErrorNotice` 展示；
   - 顶栏面包屑、全局搜索跳转 `/users?keyword=...` 且列表自动带上关键字并回写 URL；
   - 侧栏分组折叠/展开、桌面宽度折叠持久化、移动宽度（375px）抽屉开合；
   - 分页器切 `pageSize` 回第 1 页、跳页输入生效；
   - 主题切换深色/浅色，页面与 Toaster 无刺眼白块；
   - `/system-config` AI 模型 Tab 读取与保存 `ai_config`（保存后立即恢复原始值或设置安全 mock 值，**不破坏线上可用配置**）；
   - 若可切换/创建临时 operator 账号则验证菜单隐藏与直输 `/system-users` 显示拒绝页且网络面板无 `/system-users/list` 请求（验证后清理临时账号；不改动现有 admin 密码）。

### 回滚
所有改动都在单一 Git 工作区（`Daniel365/origo-travel`）内，未提交前可用 `git diff` 审阅；涉及存量文件均为增量 props / 新组件替换，不改数据库 schema（仅修 `systemConfig.service.ts` 的值合并逻辑，向后兼容）。

---

## 12. 落地执行结果与验收记录（2027-01-01）

全部 7 步已执行完成。过程中对实现细节做了两处更符合直觉的修正，已在正文口径中以实际落地为准：

1. **顶栏全局搜索菜单跳转不附带 `keyword`**：早期 `goToMenu` 会把搜索框文字拼成 `?keyword=` 传给目标页（导致点「系统配置」跳到 `/system-config?keyword=配置` 并误过滤底层配置列表）。已修正为菜单项一律 `router.push(href)` 干净跳转；列表页关键字筛选由页内 `SearchBar` 提交并回写 `?keyword=`（实测 `/users?keyword=...` 与 URL 双向同步正常）。
2. **React 19 ESLint 严格规则适配**：`eslint-config-next` 的 `react-hooks/set-state-in-effect` 与 `react-hooks/refs` 拦截了 effect 内同步 `setState` 与 render 期写 ref。已全部改为 React 19 推荐写法：`useSyncExternalStore`（侧栏折叠持久化、`useClientReady`、URL search 订阅）、`useMemo` 派生 `openMap`/`keyword`/`loading`（请求快照 `key` 比对派生 loading，effect 只在异步回调里写快照）、`usePagedList` 用 `queryRef` 在 effect 中同步。最终 `tsc --noEmit` 0 错误、`pnpm lint` 0 错误 0 警告。

### 实际验收证据

| 验收项 | 结果 |
|---|---|
| 后端单测 `systemConfig.service.spec.ts` | 3/3 PASS（`******` 保留原密钥、明文覆盖与显式清空、嵌套敏感字段合并且不动非敏感字段） |
| 后端编译 `pnpm build`（libs + app + console） | PASS；已重启 3000 `backend:console` 加载新 `mergeMaskedSecrets` |
| Console `pnpm build`（Next 16 Turbopack） | PASS，17/17 路由生成成功（构建前先停 `console` dev，构建后恢复工作区托管 dev） |
| Console `tsc --noEmit` + `eslint` | 双 0（0 errors / 0 warnings） |
| 登录失败 `ErrorNotice` | 实测错误凭据展示「登录失败 / 用户名或密码错误 / HTTP 401 / code: AUTH_INVALID_CREDENTIALS」；正确账号正常进入概览 |
| 侧栏分组与桌面折叠持久化 | 分组 `aria-expanded` 在 false/true 间正常切换；桌面侧栏收起宽度 64px，刷新后仍为 64px（localStorage 持久化） |
| 顶栏面包屑 / 菜单搜索 / 环境徽标 | 面包屑 `用户与会员 / 用户` 正常；菜单搜索点「系统配置」干净跳转 `/system-config`（不带 `keyword`）；本地环境徽标「本地开发」正常 |
| 主题切换 | `浅色/深色/跟随系统` 菜单正常，点「深色」`<html>` 增加 `dark` 且 `localStorage.theme="dark"` |
| 移动端抽屉（375×812） | 桌面 aside `display:none`，点「打开菜单」后移动抽屉 aside `display:flex`，点链接或遮罩关闭 |
| 分页与跳页 | 每页条数为原生 `<select>`（10/20/50/100），实测 20→10 后 URL 变为 `/users?pageSize=10`；跳至 N 页对超页码自动夹紧到 `1..pages` |
| 权限模型与 `PageAccessNotice` | 新建临时 operator 实测：侧栏自动隐藏 `系统用户` 与 `系统配置`；直输 `/system-users` 显示「无访问权限 / 当前角色『运营』无法访问『系统用户』」且无表格无列表请求（`hasTable: false`）；测试后临时账号已删除清理 |
| `ai_config` AI 模型 Tab 与加密脱敏闭环 | Tab 在 mock/openai 间切换正常；填入测试 `api_key` 保存后列表接口只返回 `******`，`reveal-secret` 接口验证密文落库解密出的正是原明文；紧接着二次不改密钥直接保存（回传 `******`）后明文仍未丢失。测试后已把 `provider` 恢复为 `mock` |

当前服务状态：`backend:console`（3000）与 `console`（5173）均已通过工作区编排脚本在后台运行，可直接访问 `http://localhost:5173`。Next dev 角标有 1 条 `Insight` 为框架自身 `Next.js 16.4.0 is affected by a known security vulnerability` 升级提示，与本次改造无关，遵循章程「不擅自升级子项目框架」未改动版本。

# origo-travel 工作区协作章程

> 参照 `/Applications/MyWork/shen-quan` 的工作区治理方式建立：根目录只做编排与协作，四个子项目各自独立维护依赖、构建与 `AGENTS.md`，整个工作区作为单一 Git 仓库（`Daniel365/origo-travel`）管理。

## 目录规划

```
origo-travel/                       # 工作区根：仅编排资产，不放业务代码
├── package.json                   # 零依赖命令入口（dev / stop / build / check / status）
├── scripts/                       # 统一启动、中断、构建、检查、安装、状态脚本
│   └── lib/projects.mjs           # 唯一事实源：子仓库目录、任务 id、端口、分组、检查
├── .agents/skills/                # 给 Agent 的工作区编排技能
├── AGENTS.md                      # 本文件：跨端协作规则
├── README.md                      # 端口表与常用命令
├── origo-travel-backend/           # NestJS 11 + Fastify monorepo（apps/app + apps/console，唯一数据源）
├── origo-travel-agent/             # FastAPI 行程生成与判定服务（无状态）
├── origo-travel-console/           # Next.js 16 运营管理端
└── origo-travel-app/               # uni-app 3 + Vue 3 + Wot UI（C 端 H5 / 小程序 / App）
```

根 `.gitignore` 忽略依赖、构建产物与凭据，四个子项目全部纳入同一 Git 仓库；每个子项目自行维护依赖、构建与专属 `AGENTS.md`（`origo-travel-app/AGENTS.md`、`origo-travel-console/AGENTS.md` 已存在）。

## 端口表（与 shen-quan 同角色对齐）

| 任务 id | 目录 | dev script | 端口 | 对应 shen-quan |
|---|---|---|---|---|
| `backend:console` | `origo-travel-backend` | `dev:cs` | **3000** | `backend:console` |
| `backend:app` | `origo-travel-backend` | `dev:app` | **3001** | `backend:mp` |
| `agent:api` | `origo-travel-agent` | `dev` | **3100** | `agent:api` |
| `console` | `origo-travel-console` | `dev` | **5173** | `console` |
| `app` | `origo-travel-app` | `dev:h5` | **5174** | `app` |

**运行约束**：端口口径与 `shen-quan` 完全一致，两套工作区不能同时启动。`scripts/stop.mjs --dry-run` 会把非本工作区进程标黄，启动任何任务前先跑一次确认。
端口只改 `scripts/lib/projects.mjs` 与各子项目里的 env/config；新增任务先改 `projects.mjs`，再同步 `package.json` 的 `dev:*` / `stop:*` 脚本。

## 与 shen-quan 一致的任务命名与启动语义

- 同一仓库跑多个应用 → `<仓库>:<应用>`（`backend:console`、`backend:app`）；单应用仓库直接用短名（`console`、`app`、`agent:api`）。
- `node scripts/dev.mjs <任务|分组>` 支持任意组合；`npm run dev` 默认起 `core`（全部 5 个）。
- `npm run stop` 按**端口**中断，连 Ctrl+C 漏掉的孤儿进程和手动启动的实例一起收掉；`stop --dry-run` 只检查。
- 地址探测同时试 `127.0.0.1` 与 `::1`（Next/Vite 可能只绑 IPv6）。
- Ctrl+C 收整棵进程树（Windows 用 `taskkill /T`）。

## 九条硬约束

1. **端口单一事实源**：`scripts/lib/projects.mjs` 的 `TASKS[].port` 是唯一权威；改端口必须同步子项目 env/config 并重新构建产物（如 `origo-travel-backend/dist`）。
2. **数据源唯一**：业务数据只经 `origo-travel-backend` 的 PostgreSQL/Redis；`origo-travel-agent` 无状态，不直连数据库。
3. **不跨端直连**：`origo-travel-console` / `origo-travel-app` 统一走后端 `/api/v1`；后端经 HMAC 签名调 `agent:api`（`AGENT_BASE_URL=http://127.0.0.1:3100`）。
4. **优先最小改动**：各子项目有自己的 `AGENTS.md` 与约定（如 app 文案走 `i18nText()`、pages.json 为生成文件、console 的 Next 16 规则），改动前先读对应文件。
5. **启动前查端口**：`npm run stop:dry`；工作区并存时不要盲目 kill `shen-quan` 的进程。
6. **只读检查优先**：`npm run check` 默认只读（`type-check` / `lint`），`npm run check:fix` 才允许改文件的步骤。
7. **不批量格式化**：不对无关目录执行 `prettier --write` / `eslint --fix` 全量扫。
8. **凭据不入仓**：`.env`、密钥、token 只放本地环境，仓库里只留 `.env.example`。
9. **本地开发不启 Docker**：PostgreSQL(54330) / Redis(63800) 用本机原生服务（`~/.local/share/origo-travel/`），不要 `open -a Docker` 或 `docker compose up` 来起本地依赖；仅在部署编排时使用 Docker，所有容器/镜像/卷/项目名统一 `origo-travel-xxx`（如 `origo-travel-postgres`、`origo-travel-redis`、`origo-travel-agent`）。

## 五步派单流程（沿用 shen-quan 编排器）

1. **定位**：读本文件 + `README.md` + `scripts/lib/projects.mjs`，确认改动落在哪个子仓库。
2. **拆卡**：按「后端 / Agent / 管理端 / 用户端」拆最小可验收单元；跨端需求先定接口契约再分工。
3. **派单**：明确目标目录、端口、dev script、验收命令；一次只动一个子仓库，避免并发写冲突。
4. **回收**：逐仓跑 `pnpm lint` / `pnpm type-check` / `pnpm build`（或工作区统一 `npm run build`），汇总结果。
5. **验收**：`npm run dev:list` 核对端口 → `npm run stop:dry` 核对占用 → 按 `README.md` 地址做功能验收。

## 角色与职责

- `bot-后端`：NestJS 双应用、Prisma schema、鉴权、业务 API、Agent HMAC 客户端。
- `bot-agent`：FastAPI 行程生成/判定、prompt 与评测，保持无状态。
- `bot-管理端`：Next.js 运营后台、内容/配置管理、服务端代理配置。
- `bot-用户端`：uni-app H5/小程序/App、i18n、Wot UI 组件与分包。
- `bot-编排`：工作区根脚本、端口表、文档、检查与部署编排。

## 交叉铁律（与 shen-quan 对齐）

- 契约先行：接口字段变更先改 `origo-travel-backend` 与 `origo-travel-app/src/api/types.ts`，再动 UI。
- 状态归属：服务端状态归后端，Agent 只做推理与判定，不持久化业务状态。
- 三语一致：用户端三个语言包键同步，文案走 `i18nText()`。
- 构建行为稳定：不擅自升级子项目框架，不手工维护 `src/pages.json`。
- 发布分离：后端/管理端/用户端与 Agent 各自独立部署，容器端口与开发端口按上表对齐。

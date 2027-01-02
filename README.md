# origo-travel 工作区

> 品牌：中文 **沅弈游**，英文 **OrigoTravel**（Nocturne 夜航视觉体系）。

按 `shen-quan` 的方式组织的四子项目工作区：根目录只放编排资产，业务代码分在四个子项目（同一 Git 仓库 `Daniel365/origo-travel`），端口与 `shen-quan` 同角色完全对齐。

## 目录与端口

| 子项目 | 职责 | 启动命令 | 端口 | 对应 shen-quan |
|---|---|---|---|---|
| `origo-travel-backend` | NestJS 11 + Fastify（apps/console + apps/app） | `npm run dev:backend-console` / `npm run dev:backend-app` | 3000 / 3001 | `backend:console` / `backend:mp` |
| `origo-travel-agent` | FastAPI 行程生成服务 | `npm run dev:agent-api` | 3100 | `agent:api` |
| `origo-travel-console` | Next.js 16 运营管理端 | `npm run dev:console` | 5173 | `console` |
| `origo-travel-app` | uni-app 3 C 端 H5 | `npm run dev:app` | 5174 | `app` |

访问地址：管理端 `http://localhost:5173`，C 端 H5 `http://localhost:5174`，管理端 API `http://localhost:3000`，用户端 API `http://localhost:3001`，Agent `http://localhost:3100`。

> 两套工作区端口相同，不能同时运行；启动前用 `npm run stop:dry` 看占用。
> 本地开发不启 Docker：PostgreSQL(54330) / Redis(63800) 走本机原生服务；Docker compose 仅用于部署，命名统一 `origo-travel-xxx`。

## 常用命令（零依赖，Node >= 22.12）

```bash
npm run dev:list          # 列出所有任务、分组、端口、别名
npm run dev               # 启动 core（全部 5 个任务）
npm run dev backend app   # 只起指定任务/分组，等价于 node scripts/dev.mjs backend app
npm run dev:backend       # 只起后端两个应用
npm run dev:frontend      # 只起管理端 + 用户端

npm run stop:dry          # 只检查 5 个端口占用，标出非本工作区进程
npm run stop              # 按端口中断全部（含孤儿进程）
npm run stop app          # 只停用户端

npm run build             # 默认 core 组构建
npm run build:all         # 全部构建
npm run check             # 只读静态检查（type-check / lint）
npm run check:fix         # 含会改文件的检查步骤
npm run status            # 工作区 git 状态 + 四个子项目脏文件数
npm run install:all       # 四个子仓库依次安装依赖
```

任务 id 规则与 `shen-quan` 一致：同仓库多应用用 `<仓库>:<应用>`，单应用仓库用短名；`npm script` 中冒号换成连字符（`dev:backend-console` = `dev.mjs backend:console`）。别名：`api`/`cs`→`backend:console`，`mp`→`backend:app`，`agent`→`agent:api`，`admin`→`console`，`h5`/`web`→`app`。

## 端口与配置的唯一事实源

`scripts/lib/projects.mjs` 定义目录、dev/build script、端口、分组、检查目标；`dev.mjs` / `stop.mjs` / `build.mjs` / `check.mjs` / `install.mjs` / `status.mjs` 全部从此读取。改端口时同步：

- `origo-travel-backend`: `apps/console/src/main.ts`、`apps/app/src/main.ts`、`.env.development`、`.env.example`、`libs/middleground/src/agent/agentClient.ts` → `pnpm build` 重建 `dist`
- `origo-travel-agent`: `app/config.py`、`.env.development`、`.env.example`、`Dockerfile`、`docker-compose.yml`
- `origo-travel-console`: `package.json`、`next.config.ts`、`Dockerfile`
- `origo-travel-app`: `.env.development`、`vite.config.ts`、`README.md`

详见 [AGENTS.md](AGENTS.md) 与 [.agents/skills/origo-travel-orchestrator/SKILL.md](.agents/skills/origo-travel-orchestrator/SKILL.md)。

## 品牌与站点配置（site_config）

参照 `shen-quan` 的 `site_config` 机制，品牌名、标语、版权、Logo/Icon 与可见平台统一由后端数据库管理，不在各端硬编码：

- **唯一事实源**：`origo-travel-backend` 的 `site_config` + `site_config_translation` 表（`libs/middleground/src/entities/siteConfig.entity.ts`，`scripts/dbInit.ts` 幂等 seed 沅弈游 / 沅弈遊 / OrigoTravel）。
- **读取接口**：用户端 `GET /api/v1/site-config?platform=app`、管理端 `GET /api/v1/site-config`（`@Public()` + Redis 缓存 300s）；管理端 `PUT /api/v1/site-config` 保存后立即清缓存。
- **管理页面**：管理端 `/site-config`（三语标题/标语/版权、Logo/Icon、平台勾选）。
- **客户端兜底**：`origo-travel-app/src/store/siteConfigStore.ts` 与 `origo-travel-console/src/i18n/zhCN.ts` 均内置同值默认配置，接口不可用时仍显示 沅弈游 / OrigoTravel，不出现空白或回退旧名。

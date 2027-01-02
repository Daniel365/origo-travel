# 端口同步清单（改端口时逐项核对）

与 `shen-quan` 同角色端口对照：

| 角色 | origo-travel 任务 | 端口 | shen-quan 对应 |
|---|---|---|---|
| 管理端 API | `backend:console` | 3000 | `backend:console` |
| 用户端 API | `backend:app` | 3001 | `backend:mp` |
| 推理服务 | `agent:api` | 3100 | `agent:api` |
| 运营后台 | `console` | 5173 | `console` |
| C 端 H5 | `app` | 5174 | `app` |

## 需要同步的文件

- 工作区：`scripts/lib/projects.mjs`（SSOT）、`README.md`、`AGENTS.md`
- `origo-travel-backend`：
  - `apps/console/src/main.ts`（`CONSOLE_PORT` 默认）
  - `apps/app/src/main.ts`（`APP_PORT` 默认）
  - `.env.development` / `.env.example`（`APP_PORT` / `CONSOLE_PORT` / `AGENT_BASE_URL`）
  - `libs/middleground/src/agent/agentClient.ts`（Agent 默认地址）
  - 改完执行 `pnpm build` 重建 `dist`
- `origo-travel-agent`：
  - `app/config.py`（`port` 默认）
  - `.env.development` / `.env.example`（`PORT`）
  - `Dockerfile`（`PORT` / `EXPOSE` / healthcheck）
  - `docker-compose.yml`（端口映射 + healthcheck + 注释）
- `origo-travel-console`：
  - `package.json`（dev / start `-p`）
  - `next.config.ts`（`BACKEND_ORIGIN` 默认）
  - `Dockerfile`（`ARG BACKEND_ORIGIN` / `PORT` / `EXPOSE`）
- `origo-travel-app`：
  - `.env.development`（`VITE_API_BASE_URL` / `VITE_DEV_PROXY_TARGET`）
  - `vite.config.ts`（`server.port` / proxy 默认）
  - `README.md`（启动说明）

## 验证

```bash
npm run dev:list
npm run stop:dry
grep -rn -E '4(100|101|201|300)' --exclude-dir=node_modules --exclude-dir=venv --exclude-dir=.next --exclude-dir=logs . || echo CLEAN
```

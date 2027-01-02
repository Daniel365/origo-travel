---
name: origo-travel-orchestrator
description: 在 origo-travel 四子项目工作区里定位任务、启停服务、改端口、派单与验收的编排技能。用户提到启动/端口/子项目/工作区/协作/怎么维系时加载。
---

# origo-travel 工作区编排器

本技能是 `/Applications/MyWork/shen-quan/.agents/skills/shenquan-pro-orchestrator` 的适配版，服务于本工作区的 4 个子仓库。

## 第一动作：读事实源

任何任务开始先读：

1. `AGENTS.md`（工作区章程、八条硬约束）
2. `README.md`（端口表、常用命令）
3. `scripts/lib/projects.mjs`（唯一事实源：REPOS / TASKS / ALIASES / GROUPS / CHECKS）

**不要凭记忆猜端口或子项目路径。**

## 任务表速查

| id | 仓库 | dev script | 端口 | build |
|---|---|---|---|---|
| `backend:console` | `origo-travel-backend` | `dev:cs` | 3000 | `build`（双应用共用） |
| `backend:app` | `origo-travel-backend` | `dev:app` | 3001 | — |
| `agent:api` | `origo-travel-agent` | `dev` | 3100 | — |
| `console` | `origo-travel-console` | `dev` | 5173 | `build` |
| `app` | `origo-travel-app` | `dev:h5` | 5174 | `build:h5` |

分组：`core`（全部 5 个）、`backend`、`frontend`、`agent`、`all`。

## 常用命令

```bash
npm run dev:list              # 任务 / 分组 / 端口 / 别名
npm run stop:dry              # 端口占用检查（非本工作区进程标黄）
npm run dev backend:console   # 启动指定任务或分组
npm run stop app              # 按端口中断
npm run build                 # 统一构建
npm run check                 # 只读静态检查
npm run status                # 四仓 git 状态
```

## 五步派单

1. **定位** → 用 `projects.mjs` 判断落在哪个子仓库；跨端需求先定接口契约。
2. **拆卡** → 按 `bot-后端 / bot-agent / bot-管理端 / bot-用户端` 拆最小单元，一次只动一个仓库。
3. **派单** → 给清目标目录、dev script、端口与验收命令；先读各仓自己的 `AGENTS.md`。
4. **回收** → 子仓 `pnpm lint` / `pnpm type-check` / `pnpm build`，或工作区 `npm run build`。
5. **验收** → `npm run dev:list` + `npm run stop:dry` + 浏览器/接口实测。

## 改端口的唯一流程

1. 改 `scripts/lib/projects.mjs` 的 `TASKS[].port`，保持与 `shen-quan` 同角色一致。
2. 同步子仓库 env/config 见「端口同步清单」`references/port-sync.md`。
3. `origo-travel-backend` 改完必须 `pnpm build` 重建 `dist`。
4. `npm run dev:list && npm run stop:dry && grep -rn 旧端口` 验证无残留。
5. 两套工作区同端口，不能同时跑；`stop.mjs` 会标出非本工作区进程，不要盲杀。

## 硬约束摘要

- 只改职责范围内的子仓库，不批量格式化，不顺手重构。
- 后端是唯一数据源；Agent 无状态；前端不直连数据库。
- 凭据不入仓；用户端文案走 `i18nText()`，三语键一致；`src/pages.json` 是生成文件。
- **本地开发不启 Docker**：PostgreSQL(54330) / Redis(63800) 走本机原生服务，不要 `open -a Docker` 或 `docker compose up`；Docker 仅用于部署，且容器/镜像/卷/项目名统一 `origo-travel-xxx`。

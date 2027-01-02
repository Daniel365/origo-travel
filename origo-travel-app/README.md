# 沅弈游（OrigoTravel） App

全链路 AI 旅行落地管家的用户端（H5 / 微信小程序 / App），基于 [wot-starter v2](https://starter.wot-ui.cn/guide/installation.html)：uni-app + Vue 3 + Wot UI。

## 本地启动

在仓库根目录（`origo-travel/`）按顺序启动（本机原生 PostgreSQL 54330 / Redis 63800，不需要 Docker）：

```bash
# 1. PostgreSQL(54330) + Redis(63800)，本机原生服务（数据目录 ~/.local/share/origo-travel/）
#    pg_ctl -D ~/.local/share/origo-travel/pgdata -l /tmp/origo-travel-pg.log -o "-p 54330 -k /tmp -h 127.0.0.1" start
#    redis-server --port 63800 --requirepass travel_dev --appendonly yes --dir ~/.local/share/origo-travel/redis --daemonize yes
cd origo-travel-backend

# 2. 依赖、建表和种子数据（管理员账号 admin，密码见 .env.development 的 CONSOLE_SEED_ADMIN_PASSWORD）
pnpm install && pnpm build && pnpm db:init

# 3. 用户端接口(3001) 和管理端接口(3000)，各开一个终端
pnpm dev:app
pnpm dev:cs

# 4. 行程生成服务(3100)，默认 mock（只有马来西亚样例）
cd ../origo-travel-agent && pnpm dev

# 5. 本项目（H5: http://localhost:5174）
cd ../origo-travel-app && pnpm install && pnpm dev:h5

# 6. 可选：管理后台 http://localhost:5173
cd ../origo-travel-console && pnpm dev
```

微信小程序：`pnpm dev:mp-weixin`，用微信开发者工具导入 `dist/dev/mp-weixin`，并勾选「不校验合法域名」。
上线前把 `.env.production` 的 `VITE_API_BASE_URL` 换成真实的 HTTPS 域名。

## 目录与分包

| 位置 | 内容 |
|---|---|
| `src/pages/` | 主包，只放三个 tab：规划、行程、我的 |
| `src/subTrip/` | 分包：行程详情、调整顺序，以及只有它们用到的组件和工具 |
| `src/subUser/` | 分包：登录注册 |
| `src/locales/` | 语言包 `zh-Hans` / `zh-Hant` / `en` |
| `src/api/` | 接口和返回类型，与 `origo-travel-backend/apps/app` 对应 |

分包预下载配置在 `pages.config.ts` 的 `preloadRule`。新页面优先放进分包。

## 国际化

写法参照 shen-quan-pro-app：模板和脚本里用 `i18nText('key')`，切换语言用 `setLocale()`（同步 vue-i18n、wot-ui、uni 三处）。
新增文案要同时写进三个语言包。目的地内容（行程、签证、酒店等）由后端下发，目前只有中文。

## 检查

```bash
pnpm lint
pnpm type-check
pnpm build:h5 && pnpm build:mp-weixin
pnpm lint:wot   # wot CLI 检查
```

查组件用法：`wot list`、`wot info Button`、`wot demo Button`、`wot doc Button`。
`wot lint` 会把 `wd-tab`、`wd-radio-group`、`wd-cell-group` 等子组件报成 unknown-component，它们在安装的包里存在，可以忽略。

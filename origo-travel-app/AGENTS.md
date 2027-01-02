# Project Guidelines

## Scope

沅弈游（OrigoTravel） 用户端，基于 uni-app、Vue 3 和 Wot UI（从 wot-starter v2 起步）。优先做最小改动，保持现有页面、路由、组件和构建行为稳定。

## Architecture

- 主包页面在 `src/pages`（只放 tab 页）；分包在 `src/subTrip`、`src/subUser`，仅分包用到的组件和工具放在分包目录里。
- 通用组件位于 `src/components`；状态位于 `src/store`；请求封装位于 `src/api`；语言包位于 `src/locales`。
- `pages.config.ts` 与 `@uni-helper/vite-plugin-uni-pages` 负责页面生成；`src/pages.json` 是生成文件，不要手工维护。
- 接口类型 `src/api/types.ts` 与 `../travel-companion-backend/apps/app` 保持一致。
- `.agents/skills/` 保存给 Agent 使用的技能说明。

## Build And Test

- 安装依赖：`pnpm install`
- 代码检查：`pnpm lint`，组件检查：`pnpm lint:wot`
- 类型检查：`pnpm type-check`
- 构建：`pnpm build:h5`、`pnpm build:mp-weixin`

## Conventions

- Vue 组件使用 `<script setup lang="ts">` 和 Composition API，保持严格类型。
- 界面文案一律走 `i18nText()`，三个语言包的键保持一致。
- 网络流程必须考虑加载、成功、空数据、失败和恢复/重试状态。
- 不得把凭据写入仓库；不得默认使用只在浏览器可用的 API 破坏小程序端。
- 用 wot-ui 组件前先用 wot CLI 查 API（`wot info` / `wot demo` / `wot doc`）。
- 修改 Wot UI、主题、API 或模板相关代码时，优先读取 `.agents/skills/` 中对应的 `SKILL.md`。
- 未经明确要求，不要顺手重构无关模块。

## 已知的平台差异

- 小程序端打包 vue-i18n runtime 版，不填充 `{占位符}`，`i18nText` 里做了手动替换。
- `wd-sticky` 在 H5 端自带 44px 导航栏补偿，`offset-top` 要扣掉。
- `wd-tabbar` 的层级需低于弹层（默认 10），否则底部面板被遮住。
- `uni.request` 对无 body 的请求也带 JSON Content-Type，后端 `AppBootstrap` 已兼容。

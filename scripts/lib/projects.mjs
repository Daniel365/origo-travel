/**
 * 工作区唯一事实源：子仓库目录、包管理器、可启动任务与端口。
 * dev.mjs / stop.mjs / build.mjs / install.mjs / check.mjs / status.mjs 都从这里读，
 * 新增子项目或改端口只改这一个文件。
 *
 * 端口口径：与 shen-quan 同角色端口对齐（前端 51xx / 后端 30xx·31xx / 推理 31xx）。
 * 两套工作区不能同时启动，互不重叠地跑时需先停另一套（stop.mjs 会标出非本工作区进程）。
 *
 * 命名约定（与 shen-quan 一致）：
 *   同一仓库跑多个应用 → `<仓库>:<应用>`  例：backend:console / backend:app
 *   一个仓库只跑一个应用 → 直接用短名      例：console / app / agent:api
 */
import { fileURLToPath } from 'node:url'
import { dirname, join, resolve } from 'node:path'

/** 工作区根目录。默认是本文件上两级；ORIGO_TRAVEL_ROOT 可覆盖（便于演练） */
export const ROOT = process.env.ORIGO_TRAVEL_ROOT
  ? resolve(process.env.ORIGO_TRAVEL_ROOT)
  : resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')

/** 四个子仓库（各自独立项目，互不嵌套，工作区根层只放编排资产） */
export const REPOS = {
  backend: {
    dir: 'origo-travel-backend',
    pm: 'pnpm',
    label: 'NestJS 11 + Fastify monorepo · 2 个应用（唯一数据源）',
  },
  agent: {
    dir: 'origo-travel-agent',
    pm: 'pnpm',
    label: 'FastAPI 行程生成与判定服务（无状态）',
  },
  console: {
    dir: 'origo-travel-console',
    pm: 'pnpm',
    label: '运营管理端 Next.js 16 + React 19',
  },
  app: {
    dir: 'origo-travel-app',
    pm: 'pnpm',
    label: 'C 端 uni-app 3 + Vue 3 + Wot UI（H5 / 小程序 / App）',
  },
}

/**
 * 可启动任务。
 * id    —— 命令行里的名字（node scripts/dev.mjs <id>；npm script 里冒号换连字符）
 * repo  —— REPOS 的键
 * dev   —— 该仓库 package.json 里的 dev script 名
 * build —— 该仓库 package.json 里的 build script 名（null = 无构建步骤）
 * port  —— 开发端口，与 shen-quan 同角色对齐
 */
export const TASKS = [
  {
    id: 'backend:console',
    repo: 'backend',
    dev: 'dev:cs',
    build: 'build',
    port: 3000,
    path: '',
    title: '管理端 API（apps/console）· 对齐 shen-quan backend:console',
  },
  {
    id: 'backend:app',
    repo: 'backend',
    dev: 'dev:app',
    build: null, // 与 backend:console 同仓库共用 pnpm build，不重复构建
    port: 3001,
    path: '',
    title: '用户端 API（apps/app）· 对齐 shen-quan backend:mp',
  },
  {
    id: 'agent:api',
    repo: 'agent',
    dev: 'dev',
    build: null,
    port: 3100,
    path: '',
    title: '行程生成服务（FastAPI）· 对齐 shen-quan agent:api',
  },
  {
    id: 'console',
    repo: 'console',
    dev: 'dev',
    build: 'build',
    port: 5173,
    path: '/',
    title: '运营管理端（Next.js）· 对齐 shen-quan console',
  },
  {
    id: 'app',
    repo: 'app',
    dev: 'dev:h5',
    build: 'build:h5',
    port: 5174,
    path: '/',
    title: 'C 端 H5（uni-app）· 对齐 shen-quan app',
  },
]

/** 旧名 / 手滑写法 → 规范 id */
export const ALIASES = {
  api: 'backend:console',
  cs: 'backend:console',
  'be:console': 'backend:console',
  mp: 'backend:app',
  'be:app': 'backend:app',
  'backend-cs': 'backend:console',
  'backend-app': 'backend:app',
  agent: 'agent:api',
  'agent-api': 'agent:api',
  admin: 'console',
  h5: 'app',
  web: 'app',
}

/** 分组：node scripts/dev.mjs <分组> 一次起一组 */
export const GROUPS = {
  core: ['backend:console', 'backend:app', 'agent:api', 'console', 'app'],
  backend: ['backend:console', 'backend:app'],
  frontend: ['console', 'app'],
  agent: ['agent:api'],
  all: TASKS.map((t) => t.id),
}

export const GROUP_ALIASES = {
  be: 'backend',
  fe: 'frontend',
}

/**
 * 静态检查目标：各仓库的 lint / 类型检查脚本。
 * steps 每项 [script 名, 标签, write?]，write:true 表示会改文件，默认不跑，--fix 才跑。
 */
export const CHECKS = [
  {
    id: 'app',
    repo: 'app',
    steps: [
      ['type-check', 'type'],
      ['lint', 'lint'],
      ['lint:fix', 'lint:fix', true],
    ],
  },
  {
    id: 'console',
    repo: 'console',
    steps: [['lint', 'lint']],
  },
  {
    id: 'backend',
    repo: 'backend',
    // backend 的 lint 自带 --fix，归到 write 组
    steps: [['lint', 'lint', true]],
  },
]

export function repoPath(repoKey) {
  return join(ROOT, REPOS[repoKey].dir)
}

export function taskDir(task) {
  return repoPath(task.repo)
}

export function taskUrl(task) {
  if (!task.port) return ''
  return `http://localhost:${task.port}${task.path || ''}`
}

export function taskById(id) {
  return TASKS.find((t) => t.id === id)
}

export function scriptSuffix(id) {
  return id.replace(/:/g, '-')
}

/** 拼出可直接交给 shell 的单条命令，避免 spawn(shell:true) + args 的 DEP0190 警告 */
export function pmCommand(pm, args) {
  return [pm, ...args].join(' ')
}

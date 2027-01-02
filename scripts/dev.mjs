#!/usr/bin/env node
/**
 * 统一开发启动器（零依赖，纯 Node）。
 *
 *   node scripts/dev.mjs                       # 默认启动 core 组
 *   node scripts/dev.mjs backend:console app   # 启动指定任务
 *   node scripts/dev.mjs backend               # 启动整个分组（后端两个应用）
 *   node scripts/dev.mjs --list                # 列出任务 / 分组 / 端口
 *
 * 任务 id 语义：<仓库>:<应用>。同仓库多应用才带冒号，单应用仓库直接用短名。
 * 每个任务在各自仓库目录里跑 pnpm run <script>，输出带彩色前缀。
 * Ctrl+C 一次性收掉整棵进程树（Windows 用 taskkill /T）。
 */
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import net from 'node:net'
import {
  ROOT,
  REPOS,
  TASKS,
  GROUPS,
  ALIASES,
  GROUP_ALIASES,
  taskDir,
  taskUrl,
  taskById,
  pmCommand,
} from './lib/projects.mjs'
import { ensureLocalInfra } from './dev/ensure-local-infra.mjs'

const argv = process.argv.slice(2)
const useColor = process.stdout.isTTY && !process.env.NO_COLOR
const c = (code) => (s) => (useColor ? `\x1b[${code}m${s}\x1b[0m` : s)
const dim = c('2')
const bold = c('1')
const red = c('31')
const green = c('32')
const yellow = c('33')
const cyan = c('36')
const magenta = c('35')

const PALETTE = ['36', '35', '32', '33', '34', '96', '95', '92', '93', '94']
const IDW = 17 // 任务 id 列宽（backend:console = 15）
const REPOW = 9

function printList() {
  console.log(bold('\n任务（<仓库>:<应用>；单应用仓库直接用短名）'))
  let lastRepo = null
  for (const t of TASKS) {
    if (t.repo !== lastRepo) {
      lastRepo = t.repo
      console.log(`\n  ${bold(magenta(REPOS[t.repo].dir))} ${dim(REPOS[t.repo].label)}`)
    }
    const url = taskUrl(t) || '—（无 HTTP）'
    console.log(
      `    ${cyan(t.id.padEnd(IDW))} ${dim('pnpm run')} ${t.dev.padEnd(9)} ${green(
        url.padEnd(24),
      )} ${dim(t.title)}`,
    )
  }

  console.log(bold('\n分组'))
  for (const [name, ids] of Object.entries(GROUPS)) {
    console.log(`  ${magenta(name.padEnd(9))} ${dim(ids.join('  '))}`)
  }

  console.log(bold('\n旧名兼容'))
  const pairs = Object.entries(ALIASES)
  for (let i = 0; i < pairs.length; i += 4) {
    console.log(
      '  ' +
        pairs
          .slice(i, i + 4)
          .map(([a, b]) => `${dim(a)} → ${cyan(b)}`)
          .join('   '),
    )
  }

  console.log(
    dim('\n用法：node scripts/dev.mjs <任务|分组>...   例：node scripts/dev.mjs backend:console app\n'),
  )
}

function resolveTargets(args) {
  const picked = []
  const unknown = []
  for (const raw of args) {
    const key = raw.replace(/^dev:/, '')
    const groupKey = GROUPS[key] ? key : GROUP_ALIASES[key]
    if (groupKey && GROUPS[groupKey]) {
      picked.push(...GROUPS[groupKey])
      continue
    }
    const id = taskById(key) ? key : ALIASES[key]
    if (id && taskById(id)) picked.push(id)
    else unknown.push(raw)
  }
  return { ids: [...new Set(picked)], unknown }
}

/**
 * 端口是否被占用。
 * Nuxt dev 默认只绑 ::1（IPv6），只探 127.0.0.1 会漏判，所以两个地址都试。
 */
function probe(host, port) {
  return new Promise((resolve) => {
    const sock = net.connect({ host, port, timeout: 400 })
    const done = (busy) => {
      sock.destroy()
      resolve(busy)
    }
    sock.once('connect', () => done(true))
    sock.once('timeout', () => done(false))
    sock.once('error', () => done(false))
  })
}

async function checkPort(port) {
  if (!port) return false
  if (await probe('127.0.0.1', port)) return true
  return probe('::1', port)
}

const children = new Map()
let shuttingDown = false

function prefixStream(stream, tag, write) {
  let buf = ''
  stream.setEncoding('utf8')
  stream.on('data', (chunk) => {
    buf += chunk
    const lines = buf.split(/\r?\n/)
    buf = lines.pop() ?? ''
    for (const line of lines) write(`${tag} ${line}\n`)
  })
  stream.on('end', () => {
    if (buf) write(`${tag} ${buf}\n`)
    buf = ''
  })
}

function killTree(child) {
  if (!child.pid || child.killed) return
  if (process.platform === 'win32') {
    spawn('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true })
  } else {
    try {
      process.kill(-child.pid, 'SIGTERM')
    } catch {
      child.kill('SIGTERM')
    }
  }
}

function shutdown(code = 0) {
  if (shuttingDown) return
  shuttingDown = true
  for (const { child } of children.values()) killTree(child)
  setTimeout(() => process.exit(code), 300)
}

async function main() {
  if (argv.length === 0) {
    printList()
    return startTasks(GROUPS.core)
  }
  if (argv.includes('--help') || argv.includes('-h')) return printList()
  if (argv.includes('--list') || argv.includes('-l')) return printList()

  const { ids, unknown } = resolveTargets(argv)
  if (unknown.length) {
    console.log(yellow(`未识别的任务：${unknown.join(', ')}（用 --list 查看）`))
  }
  if (!ids.length) {
    printList()
    process.exitCode = 1
    return
  }
  await ensureLocalInfra()
  return startTasks(ids)
}

async function startTasks(ids) {
  const tasks = ids.map((id) => taskById(id)).filter(Boolean)

  for (const t of tasks) {
    const dir = taskDir(t)
    if (!existsSync(dir)) {
      console.log(red(`✖ ${t.id}: 目录不存在 ${dir}（子仓库尚未放进工作区）`))
      continue
    }
    if (!existsSync(`${dir}/node_modules`)) {
      console.log(yellow(`! ${t.id}: ${REPOS[t.repo].dir} 未安装依赖，先跑 npm run install:all`))
    }
  }

  const busy = []
  for (const t of tasks) {
    if (await checkPort(t.port)) busy.push(t)
  }
  if (busy.length) {
    console.log(
      yellow(`! 端口已占用：${busy.map((t) => `${t.id}:${t.port}`).join(', ')}（可能已有实例在跑）`),
    )
  }

  console.log(bold(`\n▶ 启动 ${tasks.length} 个任务\n`))
  for (const [i, t] of tasks.entries()) {
    const tag = c(PALETTE[i % PALETTE.length])(`[${t.id}]`.padEnd(IDW + 2))
    const repo = REPOS[t.repo]
    const dir = taskDir(t)
    const child = spawn(pmCommand(repo.pm, ['run', t.dev]), {
      cwd: dir,
      shell: true,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, FORCE_COLOR: useColor ? '1' : '0' },
      windowsHide: true,
    })
    children.set(t.id, { child, task: t })
    prefixStream(child.stdout, tag, (s) => process.stdout.write(s))
    prefixStream(child.stderr, tag, (s) => process.stderr.write(s))

    child.on('exit', (code, signal) => {
      children.delete(t.id)
      const how = signal ? `信号 ${signal}` : `退出码 ${code}`
      const line = `${tag} ${code === 0 ? green('已退出') : red('异常退出')}（${how}）\n`
      process.stdout.write(line)
      if (!shuttingDown && children.size === 0) {
        console.log(dim('\n所有任务已结束。\n'))
        process.exit(code === 0 ? 0 : 1)
      }
    })
    child.on('error', (err) => {
      process.stderr.write(`${tag} ${red(`启动失败：${err.message}`)}\n`)
      children.delete(t.id)
    })
  }

  const urls = tasks.filter((t) => t.port && !busy.includes(t))
  if (urls.length) {
    console.log(dim('\n可访问地址：'))
    for (const t of urls) {
      console.log(`  ${cyan(t.id.padEnd(IDW))} ${green(taskUrl(t).padEnd(26))} ${dim(t.title)}`)
    }
  }
  console.log(dim(`\n工作区：${ROOT}\nCtrl+C 结束全部。\n`))
}

process.on('SIGINT', () => shutdown(0))
process.on('SIGTERM', () => shutdown(0))
process.on('SIGHUP', () => shutdown(0))

main().catch((err) => {
  console.error(red(`启动器异常：${err.stack || err.message}`))
  shutdown(1)
})

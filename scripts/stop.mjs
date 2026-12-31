#!/usr/bin/env node
/**
 * 统一端口中断器（零依赖，纯 Node）。
 *
 *   node scripts/stop.mjs                     # 中断全部 5 个任务端口（四仓库）
 *   node scripts/stop.mjs backend:console      # 只中断指定任务
 *   node scripts/stop.mjs backend               # 中断整个分组（后端两个应用）
 *   node scripts/stop.mjs --list               # 列出任务 / 分组 / 端口
 *   node scripts/stop.mjs --dry-run            # 只报占用，不杀
 *
 * 与 dev.mjs 共用 scripts/lib/projects.mjs 的任务表，端口永远只有一处事实源。
 * 杀的是**监听该端口的进程**，不管它是不是本启动器起的——被 Ctrl+C 漏掉的孤儿、
 * 手动 pnpm dev 起的实例、Docker 映射过来的端口，一并收掉。
 *
 * 已标出非本工作区进程：3000/3001/3100/5173/5174 与 shen-quan 同端口，
 * 两套工作区并存时会互相标黄，避免误以为是自己的进程。
 */
import { execFileSync } from 'node:child_process'
import net from 'node:net'
import {
  ROOT,
  REPOS,
  TASKS,
  GROUPS,
  ALIASES,
  GROUP_ALIASES,
  taskById,
} from './lib/projects.mjs'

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

const IDW = 17
const IS_WIN = process.platform === 'win32'

function printList() {
  console.log(bold('\n任务（<仓库>:<应用>；单应用仓库直接用短名）'))
  let lastRepo = null
  for (const t of TASKS) {
    if (t.repo !== lastRepo) {
      lastRepo = t.repo
      console.log(`\n  ${bold(magenta(REPOS[t.repo].dir))} ${dim(REPOS[t.repo].label)}`)
    }
    const port = t.port ? green(String(t.port).padEnd(6)) : dim('—（无 HTTP）'.padEnd(6))
    console.log(`    ${cyan(t.id.padEnd(IDW))} ${port} ${dim(t.title)}`)
  }

  console.log(bold('\n分组'))
  for (const [name, ids] of Object.entries(GROUPS)) {
    console.log(`  ${magenta(name.padEnd(9))} ${dim(ids.join('  '))}`)
  }

  console.log(
    dim('\n用法：node scripts/stop.mjs [任务|分组]...   不传参 = 全部端口\n'),
  )
}

function resolveTargets(args) {
  const picked = []
  const unknown = []
  for (const raw of args) {
    const key = raw.replace(/^stop:/, '')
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

/** 端口是否有人在听（IPv4 / IPv6 都试，Nuxt dev 只绑 ::1） */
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

async function isBusy(port) {
  if (await probe('127.0.0.1', port)) return true
  return probe('::1', port)
}

/** 取监听该端口的 PID 列表 */
function pidsOnPort(port) {
  try {
    if (IS_WIN) {
      // netstat -ano：最后一段是 PID，LISTENING 才算
      const out = execFileSync('netstat', ['-ano', '-p', 'TCP'], { encoding: 'utf8' })
      const pids = new Set()
      for (const line of out.split(/\r?\n/)) {
        if (!/LISTENING/i.test(line)) continue
        const cols = line.trim().split(/\s+/)
        const local = cols[1] || ''
        if (!local.endsWith(`:${port}`)) continue
        const pid = cols[cols.length - 1]
        if (/^\d+$/.test(pid) && pid !== '0') pids.add(Number(pid))
      }
      return [...pids]
    }
    // macOS / Linux：lsof 直接给 PID
    const out = execFileSync('lsof', ['-nP', `-iTCP:${port}`, '-sTCP:LISTEN', '-t'], {
      encoding: 'utf8',
    })
    return [...new Set(out.split(/\s+/).filter(Boolean).map(Number))]
  } catch {
    // lsof 无匹配时退出码 1，属正常
    return []
  }
}

/**
 * 进程命令行，用于日志里说清「杀的是谁」。
 * 同时判断它是否属于本工作区（命令里带 ROOT 路径），外来进程额外标注——
 * 3001/5174 这类端口常被别的项目顺手占用，杀掉前用户应该看得见。
 */
function describePid(pid) {
  try {
    if (IS_WIN) {
      const out = execFileSync('wmic', ['process', 'where', `ProcessId=${pid}`, 'get', 'Name'], {
        encoding: 'utf8',
      })
      return { cmd: out.split(/\r?\n/).map((s) => s.trim()).filter(Boolean)[1] || `pid ${pid}`, own: true }
    }
    const out = execFileSync('ps', ['-o', 'command=', '-p', String(pid)], { encoding: 'utf8' })
    const cmd = out.trim().replace(/\s+/g, ' ')
    if (!cmd) return { cmd: `pid ${pid}`, own: false }
    return {
      cmd: cmd.length > 68 ? `${cmd.slice(0, 68)}…` : cmd,
      own: cmd.includes(ROOT),
    }
  } catch {
    return { cmd: `pid ${pid}`, own: false }
  }
}

function killPid(pid) {
  try {
    if (IS_WIN) {
      execFileSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore' })
    } else {
      // 先 TERM 让 dev server 走正常清理（Nuxt/Vite 会删 .nuxt 临时文件）
      process.kill(pid, 'SIGTERM')
    }
    return true
  } catch (err) {
    if (err?.code === 'ESRCH') return true // 已经没了
    return false
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function stopOne(task, { dryRun }) {
  if (!task.port) return { task, skipped: 'no-port' }
  if (!(await isBusy(task.port))) return { task, idle: true }

  const pids = pidsOnPort(task.port)
  if (!pids.length) {
    // 端口有人应答但拿不到 PID（多半是别的用户 / Docker 端口映射）
    return { task, unknown: true }
  }

  const infos = pids.map((pid) => ({ pid, ...describePid(pid) }))
  const detail = infos.map((i) => `${i.pid}(${i.cmd})`).join(', ')
  const foreign = infos.filter((i) => !i.own)
  if (dryRun) return { task, pids, detail, foreign, dryRun: true }

  const failed = pids.filter((pid) => !killPid(pid))

  // 给 1.5s 优雅退出窗口，再复查
  for (let i = 0; i < 15; i++) {
    await sleep(100)
    if (!(await isBusy(task.port))) break
  }

  if (await isBusy(task.port)) {
    // 还活着就 SIGKILL（Windows 已 /F，无需二次）
    if (!IS_WIN) {
      for (const pid of pids) {
        try {
          process.kill(pid, 'SIGKILL')
        } catch {
          /* 已退出 */
        }
      }
      await sleep(300)
    }
    if (await isBusy(task.port)) return { task, pids, detail, foreign, failed: true }
  }

  return { task, pids, detail, foreign, killed: true, failedPids: failed }
}

async function main() {
  if (argv.includes('--help') || argv.includes('-h') || argv.includes('--list') || argv.includes('-l')) {
    return printList()
  }

  const dryRun = argv.includes('--dry-run') || argv.includes('-n')
  const args = argv.filter((a) => !a.startsWith('-'))

  let ids
  if (args.length === 0) {
    ids = TASKS.map((t) => t.id) // 不传参 = 全部任务端口
  } else {
    const resolved = resolveTargets(args)
    if (resolved.unknown.length) {
      console.log(yellow(`未识别的任务：${resolved.unknown.join(', ')}（用 --list 查看）`))
    }
    ids = resolved.ids
    if (!ids.length) {
      printList()
      process.exitCode = 1
      return
    }
  }

  const tasks = ids.map((id) => taskById(id)).filter(Boolean)
  const portTasks = tasks.filter((t) => t.port)

  if (!portTasks.length) {
    console.log(yellow('\n选中的任务都没有 HTTP 端口。\n'))
    return
  }

  console.log(bold(`\n${dryRun ? '▶ 检查' : '▶ 中断'} ${portTasks.length} 个端口\n`))

  const results = []
  for (const t of portTasks) {
    results.push(await stopOne(t, { dryRun }))
  }

  let killedCount = 0
  let idleCount = 0
  let failCount = 0
  let occupiedCount = 0

  for (const r of results) {
    const { task } = r
    const label = cyan(task.id.padEnd(IDW))
    const port = String(task.port).padEnd(6)

    if (r.skipped) continue
    if (r.idle) {
      idleCount++
      console.log(`  ${dim('·')} ${label} ${dim(port)} ${dim('未占用')}`)
      continue
    }
    if (r.unknown) {
      failCount++
      console.log(`  ${yellow('?')} ${label} ${green(port)} ${yellow('被占用但拿不到 PID（Docker 映射 / 其他用户）')}`)
      continue
    }
    if (r.dryRun) {
      occupiedCount++
      const mark = r.foreign.length ? yellow('⚠') : cyan('→')
      const note = r.foreign.length ? ` ${yellow('（非本工作区进程）')}` : ''
      console.log(`  ${mark} ${label} ${green(port)} ${dim(r.detail)}${note}`)
      continue
    }
    if (r.failed) {
      failCount++
      console.log(`  ${red('✖')} ${label} ${green(port)} ${red('未能中断')} ${dim(r.detail)}`)
      continue
    }
    killedCount++
    const warn = r.failedPids?.length ? ` ${yellow(`(${r.failedPids.length} 个 PID 已自然退出)`)}` : ''
    const note = r.foreign.length ? ` ${yellow('（含非本工作区进程）')}` : ''
    console.log(`  ${green('✔')} ${label} ${green(port)} ${dim('已中断')} ${dim(r.detail)}${note}${warn}`)
  }

  const tail = []
  if (dryRun && occupiedCount) tail.push(cyan(`${occupiedCount} 个占用`))
  if (killedCount) tail.push(green(`${killedCount} 已中断`))
  if (idleCount) tail.push(dim(`${idleCount} 未占用`))
  if (failCount) tail.push(red(`${failCount} 未成功`))
  console.log(dim(`\n${tail.join(' · ') || '无端口可处理'}\n`))

  if (failCount) process.exitCode = 1
}

main().catch((err) => {
  console.error(red(`中断器异常：${err.stack || err.message}`))
  process.exitCode = 1
})

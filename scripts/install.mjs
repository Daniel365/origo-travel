#!/usr/bin/env node
/**
 * 一次性给四个仓库装依赖（零依赖）。
 *
 *   node scripts/install.mjs                 # 六个仓库全装（含 agent/frontend）
 *   node scripts/install.mjs backend app    # 只装指定仓库或任务所属仓库
 *   node scripts/install.mjs agent --agent-python  # 额外装 agent 的 Python 依赖
 */
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { REPOS, ALIASES, taskById, repoPath, pmCommand } from './lib/projects.mjs'

const argv = process.argv.slice(2)
const withPython = argv.includes('--agent-python')
const names = argv.filter((a) => !a.startsWith('-'))

let repoKeys = Object.keys(REPOS)
if (names.length) {
  const wanted = new Set()
  for (const n of names) {
    const t = taskById(n) || taskById(ALIASES[n])
    if (t) wanted.add(t.repo)
    else if (REPOS[n]) wanted.add(n)
    else console.log(`跳过未知目标：${n}`)
  }
  repoKeys = [...wanted]
}

function run(pm, args, cwd) {
  return new Promise((resolve) => {
    console.log(`\x1b[36m▶ ${cwd}\x1b[0m  ${pm} ${args.join(' ')}`)
    // 拼成单条命令交给 shell，避免 spawn(args, {shell:true}) 的 DEP0190 警告
    const child = spawn(pmCommand(pm, args), {
      cwd,
      stdio: 'inherit',
      shell: true,
      windowsHide: true,
    })
    child.on('exit', (code) => resolve(code ?? 1))
    child.on('error', (err) => {
      console.error(`  启动失败：${err.message}`)
      resolve(1)
    })
  })
}

const results = []
for (const key of repoKeys) {
  const repo = REPOS[key]
  const dir = repoPath(key)
  if (!existsSync(dir)) {
    results.push([key, 'missing'])
    continue
  }
  const code = await run(repo.pm, ['install'], dir)
  results.push([key, code === 0 ? 'ok' : `fail(${code})`])

  if (key === 'agent' && withPython && code === 0) {
    const py = await run(repo.pm, ['run', 'install'], dir)
    results.push(['agent:python', py === 0 ? 'ok' : `fail(${py})`])
  }
}

const w = Math.max(...results.map(([k]) => k.length), 8)
console.log('\n=== 安装结果 ===')
for (const [k, v] of results) console.log(`  ${k.padEnd(w)}  ${v}`)

// 目录不在 = 子仓库还没放进工作区，直接指路
const missing = results.filter(([, v]) => v === 'missing').map(([k]) => k)
if (missing.length) {
  console.log(`\n有 ${missing.length} 个仓库本地不存在（${missing.join(', ')}）`)
  console.log('把对应子仓库放到工作区根目录后再跑本脚本。')
}

process.exitCode = results.some(([, v]) => v !== 'ok') ? 1 : 0

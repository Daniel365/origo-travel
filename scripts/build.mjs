#!/usr/bin/env node
/**
 * 统一构建（零依赖）。
 *
 *   node scripts/build.mjs                 # core 组
 *   node scripts/build.mjs all             # 全部
 *   node scripts/build.mjs backend app     # 指定任务或分组
 *
 * 构建脚本名直接取自 TASKS 的 build 字段（backend:console → pnpm run build:cs），
 * 没有 build 字段的任务（如 agent:api 纯 Python）标记为 skip。
 */
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import {
  REPOS,
  GROUPS,
  GROUP_ALIASES,
  ALIASES,
  taskDir,
  taskById,
  pmCommand,
} from './lib/projects.mjs'

const argv = process.argv.slice(2)
const names = argv.length ? argv : GROUPS.core

function run(pm, script, cwd) {
  return new Promise((resolve) => {
    console.log(`\x1b[36m▶ ${cwd} :: pnpm run ${script}\x1b[0m`)
    const child = spawn(pmCommand(pm, ['run', script]), {
      cwd,
      stdio: 'inherit',
      shell: true,
      windowsHide: true,
    })
    child.on('exit', (code) => resolve(code ?? 1))
    child.on('error', () => resolve(1))
  })
}

const ids = []
for (const n of names) {
  const groupKey = GROUPS[n] ? n : GROUP_ALIASES[n]
  if (groupKey && GROUPS[groupKey]) ids.push(...GROUPS[groupKey])
  else {
    const id = taskById(n) ? n : ALIASES[n]
    if (id && taskById(id)) ids.push(id)
    else console.log(`跳过未知目标：${n}`)
  }
}

const results = []
for (const id of [...new Set(ids)]) {
  const task = taskById(id)
  if (!task || !task.build) {
    results.push([id, 'skip(无构建脚本)'])
    continue
  }
  const dir = taskDir(task)
  if (!existsSync(dir)) {
    results.push([id, 'missing dir'])
    continue
  }
  const code = await run(REPOS[task.repo].pm, task.build, dir)
  results.push([id, code === 0 ? 'ok' : `fail(${code})`])
  if (code !== 0) break
}

const w = Math.max(...results.map(([k]) => k.length), 8)
console.log('\n=== 构建结果 ===')
for (const [k, v] of results) console.log(`  ${k.padEnd(w)}  ${v}`)
process.exitCode = results.some(([, v]) => v.startsWith('fail')) ? 1 : 0

#!/usr/bin/env node
/**
 * 统一静态检查（零依赖）。
 *
 *   node scripts/check.mjs                 # 全部仓库：类型检查 + lint（只读）
 *   node scripts/check.mjs console app     # 只检查指定仓库
 *   node scripts/check.mjs --fix           # 额外跑会改文件的脚本（eslint --fix / test）
 *   node scripts/check.mjs --list          # 列出每个仓库会跑哪些步骤
 *
 * 默认只跑**只读**步骤（type-check / lint / format:check），不加 --fix 绝不改文件，
 * 遵守工作区硬约束「不批量格式化」。
 */
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { CHECKS, REPOS, repoPath, pmCommand } from './lib/projects.mjs'

const argv = process.argv.slice(2)
const withFix = argv.includes('--fix')
const listOnly = argv.includes('--list') || argv.includes('-l')
const names = argv.filter((a) => !a.startsWith('-'))

function checkDir(c) {
  const base = repoPath(c.repo)
  return c.subdir ? join(base, c.subdir) : base
}

function printList() {
  console.log('\n静态检查目标（默认只读；--fix 才跑会改文件的步骤）\n')
  for (const c of CHECKS) {
    const readonly = c.steps.filter((s) => !s[2]).map((s) => s[0])
    const write = c.steps.filter((s) => s[2]).map((s) => s[0])
    console.log(`  ${c.id.padEnd(11)} ${REPOS[c.repo].dir}${c.subdir ? '/' + c.subdir : ''}`)
    console.log(`  ${''.padEnd(11)} 只读：${readonly.join(' → ') || '—'}`)
    console.log(`  ${''.padEnd(11)} --fix：${write.join(' → ') || '—'}\n`)
  }
}

function run(pm, script, cwd) {
  return new Promise((resolve) => {
    console.log(`\x1b[36m▶ ${script}\x1b[0m  \x1b[2m${cwd}\x1b[0m`)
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

if (listOnly) {
  printList()
  process.exit(0)
}

let targets = CHECKS
if (names.length) {
  const wanted = new Set()
  for (const n of names) {
    const hit = CHECKS.find((c) => c.id === n || c.repo === n)
    if (hit) wanted.add(hit.id)
    else console.log(`跳过未知目标：${n}（用 --list 查看）`)
  }
  targets = CHECKS.filter((c) => wanted.has(c.id))
}

const results = []
for (const c of targets) {
  const dir = checkDir(c)
  if (!existsSync(dir)) {
    results.push([c.id, 'missing dir'])
    continue
  }
  if (!existsSync(join(dir, 'node_modules'))) {
    results.push([c.id, 'skip(未装依赖)'])
    continue
  }
  const steps = c.steps.filter((s) => withFix || !s[2])
  let failed = null
  for (const [script, label] of steps) {
    const code = await run(REPOS[c.repo].pm, script, dir)
    if (code !== 0) {
      failed = `${label} fail(${code})`
      break
    }
  }
  results.push([c.id, failed ?? 'ok'])
}

const w = Math.max(...results.map(([k]) => k.length), 8)
console.log('\n=== 检查结果 ===')
for (const [k, v] of results) {
  const paint = v === 'ok' ? '\x1b[32m' : v.startsWith('skip') ? '\x1b[33m' : '\x1b[31m'
  console.log(`  ${k.padEnd(w)}  ${paint}${v}\x1b[0m`)
}
if (!withFix) console.log('\n\x1b[2m（只读模式：未跑 eslint --fix / test。需要时加 --fix）\x1b[0m')
console.log('')
process.exitCode = results.some(([, v]) => v.includes('fail') || v.includes('missing')) ? 1 : 0

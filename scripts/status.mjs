#!/usr/bin/env node
/**
 * 工作区 git 状态 + 四个子项目脏文件数（零依赖）。
 *
 *   node scripts/status.mjs
 *
 * 根是单一 Git 仓库；按子项目目录统计未提交/未跟踪文件数。
 */
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { existsSync } from 'node:fs'
import { ROOT, REPOS, repoPath } from './lib/projects.mjs'

const exec = promisify(execFile)
const git = async (cwd, args) => {
  try {
    const { stdout } = await exec('git', args, { cwd, windowsHide: true })
    return stdout.trim()
  } catch {
    return ''
  }
}

if (!existsSync(`${ROOT}/.git`)) {
  console.log('\n工作区根尚未 git init。\n')
  process.exit(0)
}

const branch = (await git(ROOT, ['rev-parse', '--abbrev-ref', 'HEAD'])) || '?'
const lines = (await git(ROOT, ['status', '--porcelain'])).split('\n').filter(Boolean)
const ahead = (await git(ROOT, ['rev-list', '--count', '@{u}..HEAD'])) || '-'
const behind = (await git(ROOT, ['rev-list', '--count', 'HEAD..@{u}'])) || '-'

const pad = (s, n) => String(s).padEnd(n)
console.log(`\n${pad('工作区', 12)}${pad('分支', 14)}${pad('脏文件', 8)}${pad('领先', 8)}落后`)
console.log('-'.repeat(50))
console.log(pad('origo-travel', 12) + pad(branch, 14) + pad(String(lines.length), 8) + pad(`+${ahead}`, 8) + `-${behind}`)
console.log(`\n${pad('子项目', 12)}${pad('目录', 28)}脏文件`)
console.log('-'.repeat(50))
for (const [key, repo] of Object.entries(REPOS)) {
  const count = existsSync(repoPath(key))
    ? (await git(ROOT, ['status', '--porcelain', '--', repo.dir])).split('\n').filter(Boolean).length
    : 0
  console.log(pad(key, 12) + pad(repo.dir, 28) + count)
}
console.log('')

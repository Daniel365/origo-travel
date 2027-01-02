#!/usr/bin/env node
/**
 * 兼容入口：实际实现已上移到全机共享脚本
 * ~/.local/share/origo-travel/ensure-local-infra.mjs，
 * 由 origo-trek / origo-travel 与 LaunchAgent 共同使用。
 */
import { join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { homedir } from 'node:os'

const sharedPath = join(homedir(), '.local/share/origo-travel/ensure-local-infra.mjs')
const shared = await import(pathToFileURL(sharedPath).href)
export const ensureLocalInfra = shared.ensureLocalInfra

const invokedDirectly =
  process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (invokedDirectly) {
  const ok = await ensureLocalInfra()
  if (!ok) process.exitCode = 1
}

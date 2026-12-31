import { addDays, monthDay, parseDate } from './format'

const COVERS = [
  '/static/nocturne/cenang.jpg',
  '/static/nocturne/hill.jpg',
  '/static/nocturne/street.jpg',
  '/static/nocturne/beach.jpg',
  '/static/nocturne/gurney.jpg',
  '/static/nocturne/mangrove.jpg',
  '/static/nocturne/alor.jpg',
  '/static/nocturne/batu.jpg',
  '/static/nocturne/airport.jpg',
]

/** 根据目的地 code 稳定选一张真实旅行照片，避免列表里所有卡都一样 */
export function tripCover(code?: string): string {
  if (!code) {
    return COVERS[0]
  }
  if (code === 'malaysia') {
    return '/static/nocturne/cenang.jpg'
  }
  let hash = 0
  for (let i = 0; i < code.length; i += 1) {
    hash = (hash * 31 + code.charCodeAt(i)) >>> 0
  }
  return COVERS[hash % COVERS.length]
}

/** 2月14日 — 2月20日 */
export function tripDateRange(startDate: string, days: number): string {
  const start = parseDate(startDate)
  const end = addDays(start, Math.max(days - 1, 0))
  return `${monthDay(start)} — ${monthDay(end)}`
}

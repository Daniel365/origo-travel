import type { CircleTypeOption, CoverKey, CoversMap, PreferenceOption } from '@/api/types'

/** 本地默认兜底图；管理端 site_config.extra.covers 有值时优先用 COS 配置图 */
export const DEFAULT_COVERS: Record<CoverKey, string> = {
  homeHero: '/static/nocturne/hill.jpg',
  homeGuide: '/static/nocturne/gurney.jpg',
  tripsHero: '/static/nocturne/cenang.jpg',
  destinationHero: '/static/nocturne/alor.jpg',
  circlesHero: '/static/nocturne/street.jpg',
  mineHero: '/static/nocturne/beach.jpg',
  loginHero: '/static/nocturne/street.jpg',
  profileHero: '/static/nocturne/street.jpg',
  membershipHero: '/static/nocturne/cenang.jpg',
  tripDetailHero: '/static/nocturne/hill.jpg',
  tripCardCover: '/static/nocturne/cenang.jpg',
}

export const DEFAULT_PREFERENCE_OPTIONS: PreferenceOption[] = [
  { code: 'beach', label: { 'zh-Hans': '海边', 'zh-Hant': '海邊', 'en': 'Beach' }, enabled: true, sort_order: 1 },
  { code: 'nightMarket', label: { 'zh-Hans': '夜市', 'zh-Hant': '夜市', 'en': 'Night market' }, enabled: true, sort_order: 2 },
  { code: 'temple', label: { 'zh-Hans': '寺庙', 'zh-Hant': '寺廟', 'en': 'Temples' }, enabled: true, sort_order: 3 },
  { code: 'foodStreet', label: { 'zh-Hans': '美食街', 'zh-Hant': '美食街', 'en': 'Food street' }, enabled: true, sort_order: 4 },
]

/** 与后端 DEFAULT_CIRCLE_TYPES 一致的离线兜底 */
export const DEFAULT_CIRCLE_TYPES: CircleTypeOption[] = [
  { code: 'plan', label: { 'zh-Hans': '旅游计划', 'zh-Hant': '旅遊計劃', 'en': 'Travel plan' }, enabled: true, sort_order: 1 },
  { code: 'photo', label: { 'zh-Hans': '旅游拍照', 'zh-Hant': '旅遊拍照', 'en': 'Travel photo' }, enabled: true, sort_order: 2 },
]

export function resolveCover({ covers, key }: { covers?: CoversMap, key: CoverKey }): string {
  const custom = covers?.[key]?.trim()
  return custom || DEFAULT_COVERS[key]
}

/** 有后台配置则覆盖，否则用页面自算的兜底图（例如按目的地变化的行程封面） */
export function resolveCoverOr({
  covers,
  key,
  fallback,
}: {
  covers?: CoversMap
  key: CoverKey
  fallback: string
}): string {
  return covers?.[key]?.trim() || fallback
}

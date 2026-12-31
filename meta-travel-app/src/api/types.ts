/** 与 meta-travel-backend 的 Controller/DTO 生成契约（./globals）对齐 */
import type { CircleTypeOption, PreferenceOption } from './globals'

export type { ApiEnvelope, CircleTypeOption, PreferenceOption, SiteConfigLanguage, SiteOptionCatalog } from './globals'

export type UserPlan = 'free' | 'member'
export type Group = 'solo' | 'couple' | 'family'
export type Pace = 'slow' | 'normal' | 'dense'
export type Level = 'low' | 'mid' | 'high'
export type ItemType = 'transport' | 'sight' | 'food' | 'lodging' | 'ceremony'
export type TransitMode = 'none' | 'walk' | 'grab' | 'taxi' | 'metro' | 'train' | 'bus' | 'car' | 'ferry' | 'flight'
export type OptimizeAction = 'slowDown' | 'saveMoney' | 'comfort'
export type BudgetKey = 'flight' | 'lodging' | 'tickets' | 'food' | 'transport' | 'spare'
export type RiskCode = 'GEO_MIXED_REGIONS' | 'DAYS_CLAMPED' | 'RAINY_SEASON' | 'CLOSED_ON_WEEKDAY' | 'OVERTIME'

export interface UserProfile {
  id: string
  email: string
  nickname: string
  plan: UserPlan
  /** 当前分配的会员规格编码；免费基线为 null */
  planCode?: string | null
  dailyGenerateLimit: number
  generatedToday: number
  /** 已保存的旅行偏好；从未保存过时为 null */
  prefs?: Prefs | null
  wechatBound?: boolean
  wechatNickname?: string | null
  phoneBound?: boolean
  /** 会员到期时间（ISO）；member 且为空表示长期有效 */
  memberUntil?: string | null
}

export interface AuthSession {
  token: string
  user: UserProfile
}

export interface DestinationBrief {
  code: string
  name: string
  keywords: string[]
}

export interface Prefs {
  group: Group
  pace: Pace
  level: Level
  /** 后台可配置的出行兴趣 code 多选；空数组表示不限 */
  interests?: string[]
}

export interface TripItem {
  id: string
  type: ItemType
  title: string
  startTime: string
  durationMin: number
  transit: { mode: TransitMode, minutes: number }
  costCny: number
  note: string
  closedWeekday: number | null
}

export interface TripDay {
  index: number
  city: string
  title: string
  dayStart: string
  remind: string
  planB: string
  ceremony: boolean
  items: TripItem[]
}

export interface Risk {
  level: 'error' | 'warn' | 'info'
  code: RiskCode
  dayIndex?: number
  itemId?: string
  params?: Record<string, string | number | string[]>
}

export interface Hotel {
  name: string
  priceCny: number
  dist: string
  pros: string
  cons: string
  breakfast: string
  checkin: string
  deposit: string
}

export interface HotelGroup {
  city: string
  nights: number[]
  nightsUsed: number
  list: Hotel[]
}

export interface PackingGroup {
  code: string
  label: string
  items: string[]
  warn?: string
}

export interface CountdownGroup {
  before: number
  items: { text: string }[]
}

export interface LabelValue {
  label: string
  value: string
}

export interface TripKb {
  geoRule: string
  visa: LabelValue[]
  landing: string[]
  tips: LabelValue[]
  hotels: HotelGroup[]
  packing: PackingGroup[]
  countdown: CountdownGroup[]
}

export interface Trip {
  id: string
  title: string
  query: string
  startDate: string
  destination: { code: string, name: string }
  parsed: { days: number, rawDays: number, wedding: boolean, cities: string[] }
  prefs: Prefs
  days: TripDay[]
  hotelPick: Record<string, number>
  checklist: Record<string, boolean>
  risks: Risk[]
  budget: { rows: { key: BudgetKey, amountCny: number }[], totalCny: number }
  kb: TripKb
}

export interface TripSummary {
  id: string
  title: string
  destinationCode: string
  days: number
  startDate: string
  wedding: boolean
  totalCny: number
}

export interface Paginated<T> {
  list: T[]
  pageInfo: { total: number, page: number, pageSize: number }
}

export interface MembershipBenefitView {
  id: string
  code: string
  title: string
  description: string
  /** wot 图标名 */
  icon: string
  customizable: boolean
  sortOrder: number
}

export interface MembershipBenefitPersonalView extends MembershipBenefitView {
  selected: boolean
}

export interface MembershipPlanView {
  code: string
  name: string
  tagline: string
  description: string
  /** 展示价（元整数，0 表示免费）；本期不接支付 */
  priceCny: number
  /** 划线原价（元整数，0 表示不展示） */
  originalPriceCny: number
  /** 周期天数；0 表示长期 */
  periodDays: number
  dailyGenerateLimit: number
  sortOrder: number
  isDefault: boolean
  enabled: boolean
}

export interface MembershipOverview {
  plan: UserPlan
  planCode: string | null
  planName: string
  memberUntil: string | null
  dailyGenerateLimit: number
  generatedToday: number
  customizableLimit: number
  selectedCodes: string[]
  benefits: MembershipBenefitPersonalView[]
}

export interface MembershipCatalog {
  plans: MembershipPlanView[]
  benefits: MembershipBenefitView[]
}
export interface SiteConfigTranslation {
  title: string
  slogan: string
  footerCopyright: string
}

export type CoverKey
  = | 'homeHero'
    | 'homeGuide'
    | 'tripsHero'
    | 'destinationHero'
    | 'circlesHero'
    | 'mineHero'
    | 'loginHero'
    | 'profileHero'
    | 'membershipHero'
    | 'tripDetailHero'
    | 'tripCardCover'

export type CoversMap = Partial<Record<CoverKey, string>>

export interface SiteConfig {
  id: string
  code: string
  nameEn: string
  logoUrl: string | null
  iconUrl: string | null
  showPlatforms: string[]
  extra: Record<string, unknown> & {
    preferenceOptions?: PreferenceOption[]
    circleTypes?: CircleTypeOption[]
    covers?: CoversMap
  }
  translations: Record<'zh-Hans' | 'zh-Hant' | 'en', SiteConfigTranslation>
  updatedAt: string
}

/** 内容供给层：目的地 → 推荐路线 → 提示词 / 景点 → 行程实例 */

export interface ContentRoute {
  id: string
  code: string
  destinationCode: string
  title: string
  subtitle: string | null
  days: number
  theme: string | null
  cities: string[]
  highlights: string[]
  promptCode: string | null
  coverUrl: string | null
  sortOrder: number
  enabled: boolean
}

export interface ContentPrompt {
  id: string
  code: string
  title: string
  content: string
  destinationCode: string | null
  routeCode: string | null
  tag: string | null
  sortOrder: number
  enabled: boolean
}

export interface ContentAttraction {
  id: string
  code: string
  destinationCode: string
  regionCode: string | null
  name: string
  category: string | null
  summary: string | null
  recommendedMin: number | null
  tags: string[]
  sortOrder: number
  enabled: boolean
}

export interface CirclePlanSnapshot {
  title: string
  destinationCode: string
  days: number
  startDate: string
  totalCny?: number
}

export interface CircleAuthor {
  id: string
  nickname: string
}

export interface CirclePost {
  id: string
  authorId: string
  author?: CircleAuthor | null
  type: string
  title: string | null
  content: string
  images: string[]
  destinationCode: string | null
  regionCode: string | null
  tripId: string | null
  planSnapshot?: CirclePlanSnapshot | null
  likeCount: number
  commentCount: number
  favoriteCount: number
  likedByMe: boolean
  favoritedByMe: boolean
  status: 'active' | 'hidden'
  createdAt: string
  updatedAt: string
}

export interface CircleComment {
  id: string
  postId: string
  authorId: string
  author?: CircleAuthor | null
  content: string
  createdAt: string
  mine?: boolean
}

export interface CirclePostDetail extends CirclePost {
  comments: CircleComment[]
}

export interface CirclePage<T> {
  items: T[]
  total: number
  page: number
  pageSize: number
}

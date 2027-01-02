/**
 * 前端业务类型统一派生自后端 Swagger DTO 生成的 ./globals.d.ts。
 * 后端 DTO 是唯一事实源；本文件只做语义别名与少量前端展示侧收窄。
 */
import type {
  AuthSessionResponseDto,
  CircleAddCommentResponseDto,
  CircleAuthorResponseDto,
  CircleCommentResponseDto,
  CirclePageResponseDto,
  CirclePostDetailResponseDto,
  CirclePostResponseDto,
  CircleTypeOption,
  CircleUploadResponseDto,
  ContentAttractionResponseDto,
  ContentPromptResponseDto,
  ContentRouteResponseDto,
  DestinationBriefResponseDto,
  MembershipBenefitPersonalViewResponseDto,
  MembershipBenefitViewResponseDto,
  MembershipCatalogResponseDto,
  MembershipOverviewResponseDto,
  MembershipPlanViewResponseDto,
  PageInfoResponseDto,
  PreferenceOption,
  PrefsDto,
  SiteConfigViewResponseDto,
  TripBudgetResponseDto,
  TripCountdownGroupResponseDto,
  TripDayResponseDto,
  TripHotelGroupUsedResponseDto,
  TripHotelResponseDto,
  TripItemResponseDto,
  TripKbResponseDto,
  TripLabelValueResponseDto,
  TripPackingGroupResponseDto,
  TripRiskResponseDto,
  TripSummaryResponseDto,
  TripViewResponseDto,
  UserProfileResponseDto,
} from './globals'

export type {
  CircleTypeOption,
  OptionLabels,
  PreferenceOption,
  SiteOptionCatalogResponseDto as SiteOptionCatalog,
} from './globals'

export type UserPlan = UserProfileResponseDto['plan']
export type Group = PrefsDto['group']
export type Pace = PrefsDto['pace']
export type Level = PrefsDto['level']
export type ItemType = TripItemResponseDto['type']
export type TransitMode = TripItemResponseDto['transit']['mode']
export type OptimizeAction = 'slowDown' | 'saveMoney' | 'comfort'
export type BudgetKey = TripBudgetResponseDto['rows'][number]['key']
export type RiskCode = TripRiskResponseDto['code']

export type Prefs = PrefsDto
export type UserProfile = Omit<UserProfileResponseDto, 'prefs'> & { prefs?: Prefs | null }
export type AuthSession = Omit<AuthSessionResponseDto, 'user'> & { user: UserProfile }
export type DestinationBrief = DestinationBriefResponseDto

export type TripItem = TripItemResponseDto
export type TripDay = TripDayResponseDto
export type Risk = TripRiskResponseDto
export type Hotel = TripHotelResponseDto
export type HotelGroup = TripHotelGroupUsedResponseDto
export type PackingGroup = TripPackingGroupResponseDto
export type CountdownGroup = TripCountdownGroupResponseDto
export type LabelValue = TripLabelValueResponseDto
export type TripKb = TripKbResponseDto
export type Trip = TripViewResponseDto
export type TripSummary = TripSummaryResponseDto
export interface Paginated<T> {
  list: T[]
  page_info: PageInfoResponseDto
}

export type MembershipBenefitView = MembershipBenefitViewResponseDto
export type MembershipBenefitPersonalView = MembershipBenefitPersonalViewResponseDto
export type MembershipPlanView = MembershipPlanViewResponseDto
export type MembershipOverview = MembershipOverviewResponseDto
export type MembershipCatalog = MembershipCatalogResponseDto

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

export type SiteConfigLanguage = 'zh-Hans' | 'zh-Hant' | 'en'

export type SiteConfig = Omit<SiteConfigViewResponseDto, 'translations' | 'extra'> & {
  extra: Record<string, unknown> & {
    preference_options?: PreferenceOption[]
    circle_types?: CircleTypeOption[]
    covers?: CoversMap
  }
  translations: Record<SiteConfigLanguage, SiteConfigTranslation>
}

export type ContentRoute = ContentRouteResponseDto
export type ContentPrompt = ContentPromptResponseDto
export type ContentAttraction = ContentAttractionResponseDto

export interface ApiEnvelope<T = unknown> {
  success: boolean
  code: string
  data: T
  message?: string
}

export interface CirclePlanSnapshot {
  title: string
  destination_code: string
  days: number
  start_date: string
  total_cny?: number
}
export type CircleAuthor = CircleAuthorResponseDto
export type CirclePost = CirclePostResponseDto
export type CircleComment = CircleCommentResponseDto
export type CirclePostDetail = CirclePostDetailResponseDto
export type CirclePage<T> = Omit<CirclePageResponseDto, 'items'> & { items: T[] }
export type CircleAddComment = CircleAddCommentResponseDto
export type CircleUpload = CircleUploadResponseDto

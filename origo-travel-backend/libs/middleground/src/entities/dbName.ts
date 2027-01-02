/**
 * 全库表名唯一事实源（对齐 shen-quan DbNameEnum 约定）。
 * 前缀分类：console_ 后台账号域 / app_ C端用户与访客角色域 / trip_ 行程域 / circle_ 圈子域 /
 * destination_ 目的地与景点域 / membership_ 会员套餐域 / ai_ AI 模板与日志域 /
 * notification_ 消息通知域 / common_ 跨域公共基础设施域。
 */
export enum DbNameEnum {
  consoleUser = 'console_user',
  appUser = 'app_user',
  appUserIdentity = 'app_user_identity',
  appGuest = 'app_guest',
  appRole = 'app_role',
  appUserRoleLog = 'app_user_role_log',
  appUserBenefitSelection = 'app_user_benefit_selection',
  tripItinerary = 'trip_itinerary',
  circlePost = 'circle_post',
  circleComment = 'circle_comment',
  circleLike = 'circle_like',
  circleFavorite = 'circle_favorite',
  destinationCountry = 'destination_country',
  destinationAttraction = 'destination_attraction',
  destinationRoute = 'destination_route',
  destinationKbAudit = 'destination_kb_audit',
  membershipPlan = 'membership_plan',
  membershipBenefit = 'membership_benefit',
  aiPromptTemplate = 'ai_prompt_template',
  aiGenerationLog = 'ai_generation_log',
  notificationMessage = 'notification_message',
  notificationTemplate = 'notification_template',
  notificationPreference = 'notification_preference',
  notificationOutbox = 'notification_outbox',
  commonSystemConfig = 'common_system_config',
  commonSiteConfig = 'common_site_config',
  commonSiteConfigTranslation = 'common_site_config_translation',
  commonEmailCaptcha = 'common_email_captcha',
  geoCountry = 'geo_country',
  geoCity = 'geo_city',
  dictGroup = 'dict_group',
  dictItem = 'dict_item',
  regionMapping = 'region_mapping',
  unresolvedCode = 'unresolved_code',
}

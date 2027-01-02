export * from './dbName';
export * from './baseEntity';
export * from './kbAudit.entity';
export * from './appUser.entity';
export * from './appUserIdentity.entity';
export * from './appGuest.entity';
export * from './appRole.entity';
export * from './appUserRoleLog.entity';
export * from './consoleUser.entity';
export * from './destination.entity';
export * from './trip.entity';
export * from './aiGenerationLog.entity';
export * from './membershipPlan.entity';
export * from './membershipBenefit.entity';
export * from './userBenefitSelection.entity';
export * from './siteConfig.entity';
export * from './recommendedRoute.entity';
export * from './promptTemplate.entity';
export * from './attraction.entity';
export * from './circlePost.entity';
export * from './circleComment.entity';
export * from './circleLike.entity';
export * from './circleFavorite.entity';
export * from './notification.entity';
export * from './notificationOutbox.entity';
export * from './notificationPreference.entity';
export * from './messageTemplate.entity';
export * from './systemConfig.entity';
export * from './emailCaptcha.entity';
export * from './country.entity';
export * from './city.entity';
export * from './dictGroup.entity';
export * from './dictItem.entity';
export * from './regionMapping.entity';
export * from './unresolvedCode.entity';
import { AiGenerationLog } from './aiGenerationLog.entity';
import { AppGuest } from './appGuest.entity';
import { AppRole } from './appRole.entity';
import { AppUser } from './appUser.entity';
import { AppUserIdentity } from './appUserIdentity.entity';
import { AppUserRoleLog } from './appUserRoleLog.entity';
import { Attraction } from './attraction.entity';
import { CircleComment } from './circleComment.entity';
import { CircleFavorite } from './circleFavorite.entity';
import { CircleLike } from './circleLike.entity';
import { CirclePost } from './circlePost.entity';
import { ConsoleUser } from './consoleUser.entity';
import { Destination } from './destination.entity';
import { DestinationKbAudit } from './kbAudit.entity';
import { MessageTemplate } from './messageTemplate.entity';
import { SystemConfig } from './systemConfig.entity';
import { EmailCaptcha } from './emailCaptcha.entity';
import { MembershipBenefit } from './membershipBenefit.entity';
import { MembershipPlan } from './membershipPlan.entity';
import { Notification } from './notification.entity';
import { NotificationOutboxRow } from './notificationOutbox.entity';
import { NotificationPreference } from './notificationPreference.entity';
import { PromptTemplate } from './promptTemplate.entity';
import { RecommendedRoute } from './recommendedRoute.entity';
import { SiteConfig, SiteConfigTranslation } from './siteConfig.entity';
import { Trip } from './trip.entity';
import { UserBenefitSelection } from './userBenefitSelection.entity';
import { Country } from './country.entity';
import { City } from './city.entity';
import { DictGroup } from './dictGroup.entity';
import { DictItem } from './dictItem.entity';
import { RegionMapping } from './regionMapping.entity';
import { UnresolvedCode } from './unresolvedCode.entity';

export const ENTITIES = [
  AppUser,
  AppUserIdentity,
  AppGuest,
  AppRole,
  AppUserRoleLog,
  ConsoleUser,
  Destination,
  DestinationKbAudit,
  Trip,
  AiGenerationLog,
  MembershipPlan,
  MembershipBenefit,
  UserBenefitSelection,
  SiteConfig,
  SiteConfigTranslation,
  RecommendedRoute,
  PromptTemplate,
  Attraction,
  CirclePost,
  CircleComment,
  CircleLike,
  CircleFavorite,
  Notification,
  NotificationOutboxRow,
  NotificationPreference,
  MessageTemplate,
  SystemConfig,
  EmailCaptcha,
  Country,
  City,
  DictGroup,
  DictItem,
  RegionMapping,
  UnresolvedCode,
];

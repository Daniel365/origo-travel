export * from './baseEntity';
export * from './appUser.entity';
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
import { AiGenerationLog } from './aiGenerationLog.entity';
import { AppUser } from './appUser.entity';
import { Attraction } from './attraction.entity';
import { CircleComment } from './circleComment.entity';
import { CircleFavorite } from './circleFavorite.entity';
import { CircleLike } from './circleLike.entity';
import { CirclePost } from './circlePost.entity';
import { ConsoleUser } from './consoleUser.entity';
import { Destination } from './destination.entity';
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

export const ENTITIES = [
  AppUser,
  ConsoleUser,
  Destination,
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
];

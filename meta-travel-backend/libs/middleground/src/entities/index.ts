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
import { AiGenerationLog } from './aiGenerationLog.entity';
import { AppUser } from './appUser.entity';
import { ConsoleUser } from './consoleUser.entity';
import { Destination } from './destination.entity';
import { MembershipBenefit } from './membershipBenefit.entity';
import { MembershipPlan } from './membershipPlan.entity';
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
];

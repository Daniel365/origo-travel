import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  AiGenerationLog,
  AppUser,
  AttemptLimiter,
  AuthCookieService,
  ConsoleUser,
  DatabaseConfig,
  Destination,
  DestinationCacheService,
  envFiles,
  MembershipBenefit,
  MembershipPlan,
  MembershipPlanService,
  PasswordService,
  SiteConfig,
  SiteConfigService,
  SiteConfigTranslation,
  Trip,
  UserBenefitSelection,
} from '@travel/middleground';
import { RedisModule } from '@travel/redis';
import { ActivityController } from './activity/activity.controller';
import { ActiveAdminGuard } from './auth/activeAdmin.guard';
import { ConsoleAuthController } from './auth/consoleAuth.controller';
import { DestinationsController } from './destinations/destinations.controller';
import { DestinationsService } from './destinations/destinations.service';
import { MembershipController } from './membership/membership.controller';
import { MembershipService } from './membership/membership.service';
import { SiteConfigController } from './siteConfig/siteConfig.controller';
import { UsersController } from './users/users.controller';
import { UsersService } from './users/users.service';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: envFiles() }),
    TypeOrmModule.forRootAsync({ useFactory: () => DatabaseConfig.options() }),
    TypeOrmModule.forFeature([
      AppUser,
      ConsoleUser,
      Trip,
      Destination,
      AiGenerationLog,
      MembershipPlan,
      MembershipBenefit,
      UserBenefitSelection,
      SiteConfig,
      SiteConfigTranslation,
    ]),
    RedisModule.forRoot(),
  ],
  controllers: [
    ConsoleAuthController,
    DestinationsController,
    UsersController,
    ActivityController,
    MembershipController,
    SiteConfigController,
  ],
  providers: [
    DestinationsService,
    UsersService,
    MembershipService,
    MembershipPlanService,
    DestinationCacheService,
    SiteConfigService,
    PasswordService,
    AuthCookieService,
    AttemptLimiter,
    { provide: APP_GUARD, useClass: ActiveAdminGuard },
  ],
})
export class ConsoleModule {}

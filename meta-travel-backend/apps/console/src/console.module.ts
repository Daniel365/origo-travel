import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  AiGenerationLog,
  AppUser,
  Attraction,
  AttemptLimiter,
  AuthCookieService,
  CircleComment,
  CircleFavorite,
  CircleLike,
  CirclePost,
  ConsoleUser,
  DatabaseConfig,
  Destination,
  DestinationCacheService,
  envFiles,
  MembershipBenefit,
  MembershipPlan,
  MembershipPlanService,
  PasswordService,
  PromptTemplate,
  RecommendedRoute,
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
import { CircleAdminController } from './circle/circleAdmin.controller';
import { CircleAdminService } from './circle/circleAdmin.service';
import { ConsoleContentController } from './content/content.controller';
import { ConsoleContentService } from './content/content.service';
import { DestinationsController } from './destinations/destinations.controller';
import { DestinationsService } from './destinations/destinations.service';
import { MembershipController } from './membership/membership.controller';
import { MembershipService } from './membership/membership.service';
import { SiteConfigController } from './siteConfig/siteConfig.controller';
import { SystemUsersController } from './systemUsers/systemUsers.controller';
import { SystemUsersService } from './systemUsers/systemUsers.service';
import { UsersController } from './users/users.controller';
import { UsersService } from './users/users.service';
import { CosUploadController } from './upload/cosUpload.controller';
import { CosUploadService } from './upload/cosUpload.service';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: envFiles() }),
    TypeOrmModule.forRootAsync({ useFactory: () => DatabaseConfig.options() }),
    TypeOrmModule.forFeature([
      AppUser,
      ConsoleUser,
      Trip,
      Destination,
      RecommendedRoute,
      PromptTemplate,
      Attraction,
      CirclePost,
      CircleComment,
      CircleLike,
      CircleFavorite,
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
    ConsoleContentController,
    CircleAdminController,
    UsersController,
    ActivityController,
    MembershipController,
    SiteConfigController,
    SystemUsersController,
    CosUploadController,
  ],
  providers: [
    DestinationsService,
    ConsoleContentService,
    CircleAdminService,
    UsersService,
    MembershipService,
    MembershipPlanService,
    DestinationCacheService,
    SiteConfigService,
    SystemUsersService,
    PasswordService,
    AuthCookieService,
    AttemptLimiter,
    CosUploadService,
    { provide: APP_GUARD, useClass: ActiveAdminGuard },
  ],
})
export class ConsoleModule {}

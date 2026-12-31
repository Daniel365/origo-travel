import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ItineraryEngine } from '@travel/core';
import {
  AgentClient,
  AiGenerationLog,
  AppUser,
  Attraction,
  AttemptLimiter,
  CircleComment,
  CircleFavorite,
  CircleLike,
  CirclePost,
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
import { AuthController } from './auth/auth.controller';
import { AuthService } from './auth/auth.service';
import { CircleController } from './circle/circle.controller';
import { CircleService } from './circle/circle.service';
import { CircleUploadController } from './circle/circleUpload.controller';
import { ActiveUserGuard } from './common/activeUser.guard';
import { ContentController } from './content/content.controller';
import { ContentService } from './content/content.service';
import { DestinationsController } from './destinations/destinations.controller';
import { MembershipController } from './membership/membership.controller';
import { MembershipService } from './membership/membership.service';
import { SiteConfigController } from './siteConfig/siteConfig.controller';
import { QuotaService } from './trips/quota.service';
import { TripsController } from './trips/trips.controller';
import { TripsService } from './trips/trips.service';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: envFiles() }),
    TypeOrmModule.forRootAsync({ useFactory: () => DatabaseConfig.options() }),
    TypeOrmModule.forFeature([
      AppUser,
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
    AuthController,
    DestinationsController,
    ContentController,
    CircleController,
    CircleUploadController,
    TripsController,
    MembershipController,
    SiteConfigController,
  ],
  providers: [
    AuthService,
    TripsService,
    ContentService,
    CircleService,
    QuotaService,
    MembershipService,
    MembershipPlanService,
    AgentClient,
    DestinationCacheService,
    SiteConfigService,
    PasswordService,
    AttemptLimiter,
    { provide: ItineraryEngine, useValue: new ItineraryEngine() },
    { provide: APP_GUARD, useClass: ActiveUserGuard },
  ],
})
export class AppModule {}

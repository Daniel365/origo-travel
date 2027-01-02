import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ItineraryEngine } from '@travel/core';
import {
  AgentClient,
  AiConfigService,
  AiGenerationLog,
  AppAccessService,
  AppGuest,
  AppPermissionGuard,
  AppRole,
  AppUser,
  AppUserIdentity,
  Attraction,
  AttemptLimiter,
  CaptchaService,
  CircleComment,
  CircleFavorite,
  CircleLike,
  CirclePost,
  DatabaseConfig,
  Destination,
  DestinationCacheService,
  EmailCaptcha,
  EmailService,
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
  SystemConfig,
  SystemConfigService,
  Trip,
  UserBenefitSelection,
  DictGeoModule,
} from '@travel/middleground';
import { RedisModule } from '@travel/redis';
import { AuthController } from './auth/auth.controller';
import { AuthService } from './auth/auth.service';
import { GuestController } from './guest/guest.controller';
import { GuestService } from './guest/guest.service';
import { AppEmailController } from './email/email.controller';
import { CircleController } from './circle/circle.controller';
import { CircleService } from './circle/circle.service';
import { CircleUploadController } from './circle/circleUpload.controller';
import { ActiveUserGuard } from './common/activeUser.guard';
import { ContentController } from './content/content.controller';
import { ContentService } from './content/content.service';
import { DestinationsController } from './destinations/destinations.controller';
import { MembershipController } from './membership/membership.controller';
import { MembershipService } from './membership/membership.service';
import { NotificationsModule } from './notification/notification.module';
import { RealtimeModule } from './realtime/realtime.module';
import { SiteConfigController } from './siteConfig/siteConfig.controller';
import { PublicSystemConfigController } from './systemConfig/systemConfig.controller';
import { QuotaService } from './trips/quota.service';
import { TripsController } from './trips/trips.controller';
import { GenerateTaskStore } from './trips/generate-task.store';
import { TripsService } from './trips/trips.service';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: envFiles() }),
    TypeOrmModule.forRootAsync({ useFactory: () => DatabaseConfig.options() }),
    TypeOrmModule.forFeature([
      AppAccessService,
  AppGuest,
  AppPermissionGuard,
  AppRole,
  AppUser,
  AppUserIdentity,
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
      SystemConfig,
      EmailCaptcha,
    ]),
    RedisModule.forRoot(),
    DictGeoModule,
    RealtimeModule,
    NotificationsModule,
  ],
  controllers: [
    AuthController,
    GuestController,
    AppEmailController,
    PublicSystemConfigController,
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
    GuestService,
    EmailService,
    TripsService,
    GenerateTaskStore,
    ContentService,
    CircleService,
    QuotaService,
    MembershipService,
    MembershipPlanService,
    AgentClient,
    AiConfigService,
    DestinationCacheService,
    SiteConfigService,
    SystemConfigService,
    PasswordService,
    AttemptLimiter,
  CaptchaService,
    { provide: ItineraryEngine, useValue: new ItineraryEngine() },
    AppAccessService,
    CaptchaService,
    { provide: APP_GUARD, useClass: ActiveUserGuard },
    { provide: APP_GUARD, useClass: AppPermissionGuard },
  ],
})
export class AppModule {}

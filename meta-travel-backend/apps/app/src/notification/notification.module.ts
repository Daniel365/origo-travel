import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  AppUser,
  CirclePost,
  MessageTemplate,
  Notification,
  NotificationOutboxRow,
  NotificationPreference,
} from '@travel/middleground';
import { RealtimeModule } from '../realtime/realtime.module';
import { NotificationController } from './notification.controller';
import { NotificationService } from './notification.service';
import { WechatTemplateService } from './wechat-template.service';

/**
 * 圈子消息通知模块：由 AppModule imports 引入即可生效。
 * 实时推送通过 RealtimeModule 导出的 REALTIME_PUSH（即 RealtimeService）注入。
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([
      Notification,
      NotificationOutboxRow,
      NotificationPreference,
      MessageTemplate,
      AppUser,
      CirclePost,
    ]),
    RealtimeModule,
  ],
  controllers: [NotificationController],
  providers: [NotificationService, WechatTemplateService],
  exports: [NotificationService],
})
export class NotificationsModule {}

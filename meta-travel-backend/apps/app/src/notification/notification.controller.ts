import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthPrincipal, CurrentUser } from '@travel/middleground';
import { NotificationListQueryDto, UpdateNotificationPreferencesDto } from './notification.dto';
import {
  NotificationDeleteResponseDto,
  NotificationListResponseDto,
  NotificationPreferencesResponseDto,
  NotificationReadAllResponseDto,
  NotificationReadResponseDto,
  NotificationUnreadCountResponseDto,
} from './notification.response.dto';
import { NotificationService } from './notification.service';

/** 全部接口需登录（未标 @Public），接收者只能操作自己的通知 */
@ApiTags('notifications')
@Controller()
export class NotificationController {
  constructor(private readonly notifications: NotificationService) {}

  @Get('notifications/list')
  @ApiOperation({ operationId: 'listNotifications' })
  @ApiOkResponse({ type: NotificationListResponseDto })
  list(@CurrentUser() user: AuthPrincipal, @Query() query: NotificationListQueryDto) {
    return this.notifications.list(user.id, query);
  }

  @Get('notifications/unread-count')
  @ApiOperation({ operationId: 'getNotificationUnreadCount' })
  @ApiOkResponse({ type: NotificationUnreadCountResponseDto })
  unreadCount(@CurrentUser() user: AuthPrincipal) {
    return this.notifications.unreadCount(user.id);
  }

  @Post('notifications/read-all')
  @HttpCode(200)
  @ApiOperation({ operationId: 'readAllNotifications' })
  @ApiOkResponse({ type: NotificationReadAllResponseDto })
  readAll(@CurrentUser() user: AuthPrincipal) {
    return this.notifications.markAllRead(user.id);
  }

  @Post('notifications/read/:id')
  @HttpCode(200)
  @ApiOperation({ operationId: 'readNotification' })
  @ApiOkResponse({ type: NotificationReadResponseDto })
  read(@CurrentUser() user: AuthPrincipal, @Param('id', ParseUUIDPipe) id: string) {
    return this.notifications.markRead(user.id, id);
  }

  @Delete('notifications/delete/:id')
  @ApiOperation({ operationId: 'deleteNotification' })
  @ApiOkResponse({ type: NotificationDeleteResponseDto })
  remove(@CurrentUser() user: AuthPrincipal, @Param('id', ParseUUIDPipe) id: string) {
    return this.notifications.remove(user.id, id);
  }

  @Get('notification-preferences/details')
  @ApiOperation({ operationId: 'getNotificationPreferences' })
  @ApiOkResponse({ type: NotificationPreferencesResponseDto })
  preferences(@CurrentUser() user: AuthPrincipal) {
    return this.notifications.getPreferences(user.id);
  }

  @Put('notification-preferences/update')
  @ApiOperation({ operationId: 'updateNotificationPreferences' })
  @ApiOkResponse({ type: NotificationPreferencesResponseDto })
  updatePreferences(
    @CurrentUser() user: AuthPrincipal,
    @Body() dto: UpdateNotificationPreferencesDto,
  ) {
    return this.notifications.updatePreferences(user.id, dto);
  }
}

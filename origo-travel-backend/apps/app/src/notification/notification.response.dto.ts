import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class NotificationExtraResponseDto {
  @ApiPropertyOptional() post_title?: string;
  @ApiPropertyOptional() comment_excerpt?: string;
  @ApiPropertyOptional() actor_name?: string;
  @ApiPropertyOptional() actor_avatar?: string;
  @ApiPropertyOptional() post_cover?: string;
}

export class NotificationItemResponseDto {
  id: string;

  @ApiProperty({ enum: ['like', 'favorite', 'comment', 'system'] })
  type: string;

  title: string;
  content: string;
  read: boolean;

  @ApiProperty({ nullable: true })
  read_at: string | null;

  @ApiProperty({ nullable: true })
  post_id: string | null;

  @ApiProperty({ nullable: true })
  comment_id: string | null;

  extra: NotificationExtraResponseDto;
  created_at: string;
}

export class NotificationListResponseDto {
  list: NotificationItemResponseDto[];
  total: number;
  page: number;
  page_size: number;
  unread_count: number;
}

export class NotificationUnreadCountResponseDto {
  count: number;
}

export class NotificationReadResponseDto {
  id: string;
  unread_count: number;
}

export class NotificationReadAllResponseDto {
  unread_count: number;
}

export class NotificationDeleteResponseDto {
  id: string;
}

export class NotificationPreferencesResponseDto {
  like_enabled: boolean;
  favorite_enabled: boolean;
  comment_enabled: boolean;
  system_enabled: boolean;
  wechat_enabled: boolean;
}

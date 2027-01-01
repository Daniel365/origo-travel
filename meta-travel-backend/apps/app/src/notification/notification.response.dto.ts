import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class NotificationExtraResponseDto {
  @ApiPropertyOptional() postTitle?: string;
  @ApiPropertyOptional() commentExcerpt?: string;
  @ApiPropertyOptional() actorName?: string;
  @ApiPropertyOptional() actorAvatar?: string;
  @ApiPropertyOptional() postCover?: string;
}

export class NotificationItemResponseDto {
  id: string;

  @ApiProperty({ enum: ['like', 'favorite', 'comment', 'system'] })
  type: string;

  title: string;
  content: string;
  read: boolean;

  @ApiProperty({ nullable: true })
  readAt: string | null;

  @ApiProperty({ nullable: true })
  postId: string | null;

  @ApiProperty({ nullable: true })
  commentId: string | null;

  extra: NotificationExtraResponseDto;
  createdAt: string;
}

export class NotificationListResponseDto {
  list: NotificationItemResponseDto[];
  total: number;
  page: number;
  pageSize: number;
  unreadCount: number;
}

export class NotificationUnreadCountResponseDto {
  count: number;
}

export class NotificationReadResponseDto {
  id: string;
  unreadCount: number;
}

export class NotificationReadAllResponseDto {
  unreadCount: number;
}

export class NotificationDeleteResponseDto {
  id: string;
}

export class NotificationPreferencesResponseDto {
  likeEnabled: boolean;
  favoriteEnabled: boolean;
  commentEnabled: boolean;
  systemEnabled: boolean;
  wechatEnabled: boolean;
}

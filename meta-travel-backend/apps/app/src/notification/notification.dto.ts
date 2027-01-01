import { ApiPropertyOptional } from '@nestjs/swagger';
import { NotificationType } from '@travel/middleground';
import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';

const NOTIFICATION_TYPES: NotificationType[] = [
  NotificationType.like,
  NotificationType.favorite,
  NotificationType.comment,
  NotificationType.system,
];

export class NotificationListQueryDto {
  @ApiPropertyOptional({ type: Number, minimum: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ type: Number, minimum: 1, maximum: 50, default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  pageSize?: number;

  @ApiPropertyOptional({ enum: NOTIFICATION_TYPES, description: '为空表示不按类型筛选' })
  @IsOptional()
  @Transform(({ value }) => {
    if (value === '' || value === null) {
      return undefined;
    }
    return value as unknown;
  })
  @IsIn(NOTIFICATION_TYPES)
  type?: NotificationType;

  @ApiPropertyOptional({ type: Boolean, description: 'true / 1 表示只看未读' })
  @IsOptional()
  @Transform(({ value }) => {
    if (
      value === undefined ||
      value === null ||
      value === '' ||
      value === false ||
      value === 'false' ||
      value === '0' ||
      value === 0
    ) {
      return false;
    }
    if (value === true || value === 'true' || value === '1' || value === 1) {
      return true;
    }
    return value as unknown;
  })
  @IsBoolean()
  unreadOnly?: boolean;
}

/** 任意子集更新；缺省字段保持原值（无记录时保持默认 true） */
export class UpdateNotificationPreferencesDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  likeEnabled?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  favoriteEnabled?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  commentEnabled?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  systemEnabled?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  wechatEnabled?: boolean;
}

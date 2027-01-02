import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { AccountStatus } from '@travel/core';
import { APP_GUEST_ROLE_CODE, AppRoleType, PageQueryDto } from '@travel/middleground';
import {
  ArrayMaxSize,
  IsArray,
  IsEnum,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export const APP_ROLE_CODE_PATTERN = /^[A-Z][A-Z0-9_]{1,63}$/;

export class AppRoleListQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ enum: AccountStatus })
  @IsOptional()
  @IsEnum(AccountStatus)
  status?: AccountStatus;

  @ApiPropertyOptional({ description: '仅看内置/普通角色' })
  @IsOptional()
  @IsString()
  type?: string;
}

export class CreateAppRoleDto {
  @ApiProperty({ description: `角色编码（大写字母/数字/下划线，不能为 ${APP_GUEST_ROLE_CODE}）`, pattern: APP_ROLE_CODE_PATTERN.source })
  @IsString()
  @Matches(APP_ROLE_CODE_PATTERN)
  code: string;

  @ApiProperty({ minLength: 1, maxLength: 64 })
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  name: string;

  @ApiPropertyOptional({ maxLength: 255 })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  description?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  permissions?: string[];

  @ApiPropertyOptional({ enum: AccountStatus })
  @IsOptional()
  @IsEnum(AccountStatus)
  status?: AccountStatus;
}

export class UpdateAppRoleDto {
  @ApiPropertyOptional({ minLength: 1, maxLength: 64 })
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  name?: string;

  @ApiPropertyOptional({ maxLength: 255 })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  description?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  permissions?: string[];

  @ApiPropertyOptional({ enum: AccountStatus })
  @IsOptional()
  @IsEnum(AccountStatus)
  status?: AccountStatus;

  // 兼容上层传 code/type 字段时显式拒绝篡改 GUEST 角色
  @ApiPropertyOptional({ description: '仅普通角色可改 code，内置 GUEST 不可改' })
  @IsOptional()
  @IsString()
  @Matches(APP_ROLE_CODE_PATTERN)
  code?: string;

  @ApiPropertyOptional({ enum: [AppRoleType.normal], description: '禁止设置为 guest' })
  @IsOptional()
  @IsString()
  type?: string;
}

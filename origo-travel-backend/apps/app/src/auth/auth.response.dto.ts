import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Group, Level, Pace, UserPlan } from '@travel/core';

export class UserPrefsResponseDto {
  @ApiProperty({ enum: Group })
  group: string;
  @ApiProperty({ enum: Pace })
  pace: string;
  @ApiProperty({ enum: Level })
  level: string;
  @ApiPropertyOptional({ type: [String] })
  interests?: string[];
}

export class UserProfileResponseDto {
  id: string;
  email: string;
  nickname: string;
  @ApiProperty({ type: [String], description: 'C 端业务角色 id 列表（app_role）' })
  role_ids: string[];
  @ApiProperty({ enum: UserPlan })
  plan: string;
  @ApiProperty({ type: String, nullable: true })
  plan_code: string | null;
  daily_generate_limit: number;
  generated_today: number;
  @ApiProperty({ type: () => UserPrefsResponseDto, nullable: true })
  prefs: UserPrefsResponseDto | null;
  wechat_bound: boolean;
  @ApiProperty({ type: String, nullable: true })
  wechat_nickname: string | null;
  phone_bound: boolean;
  @ApiProperty({ type: String, nullable: true })
  member_until: string | null;
}

export class AuthSessionResponseDto {
  token: string;
  user: UserProfileResponseDto;
}

export class PasswordChangedResponseDto {
  changed: boolean;
  @ApiPropertyOptional({ description: '修改密码成功后重签发的会话 token（保持当前登录态不掉线）' })
  token?: string;
}

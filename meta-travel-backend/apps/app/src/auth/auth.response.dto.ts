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
  @ApiProperty({ enum: UserPlan })
  plan: string;
  @ApiProperty({ type: String, nullable: true })
  planCode: string | null;
  dailyGenerateLimit: number;
  generatedToday: number;
  @ApiProperty({ type: () => UserPrefsResponseDto, nullable: true })
  prefs: UserPrefsResponseDto | null;
  wechatBound: boolean;
  @ApiProperty({ type: String, nullable: true })
  wechatNickname: string | null;
  phoneBound: boolean;
  @ApiProperty({ type: String, nullable: true })
  memberUntil: string | null;
}

export class AuthSessionResponseDto {
  token: string;
  user: UserProfileResponseDto;
}

export class PasswordChangedResponseDto {
  changed: boolean;
}

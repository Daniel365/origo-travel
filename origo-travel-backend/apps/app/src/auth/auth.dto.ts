import { Group, Level, Pace } from '@travel/core';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, TransformFnParams } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsEnum,
  IsOptional,
  IsString,
  Length,
  MaxLength,
  MinLength,
} from 'class-validator';

function trimIfString({ value }: TransformFnParams): unknown {
  if (typeof value === 'string') {
    return value.trim();
  }
  return value;
}

function trimLowerIfString({ value }: TransformFnParams): unknown {
  if (typeof value === 'string') {
    return value.trim().toLowerCase();
  }
  return value;
}

function trimEmptyToUndefined({ value }: TransformFnParams): unknown {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed ? trimmed : undefined;
  }
  return value;
}

export class RegisterDto {
  @ApiProperty({ format: 'email' })
  @IsEmail()
  @MaxLength(255)
  email: string;

  @ApiProperty({ type: String, minLength: 8, maxLength: 72 })
  @IsString()
  @MinLength(8)
  @MaxLength(72)
  password: string;

  @ApiPropertyOptional({ description: '昵称（选填，非空时全局唯一）', maxLength: 32 })
  @Transform(trimEmptyToUndefined)
  @IsOptional()
  @IsString()
  @Length(1, 32)
  nickname?: string;

  @ApiPropertyOptional({ description: '是否已阅读并同意《用户协议》《隐私政策》，必须为 true' })
  @IsOptional()
  @IsBoolean()
  privacy_accepted?: boolean;

  @ApiPropertyOptional({ minLength: 6, maxLength: 6, description: 'Required when email_verification.register is on' })
  @IsOptional()
  @IsString()
  @Length(6, 6)
  code?: string;

  @ApiPropertyOptional({ description: '访客 token，注册成功后合并访客期间生成的行程' })
  @IsOptional()
  @IsString()
  @MaxLength(2048)
  guest_token?: string;

  @ApiPropertyOptional({ description: '客户端设备指纹（防批量注册小号，落库存加盐前哈希）', maxLength: 128 })
  @IsOptional()
  @IsString()
  @MaxLength(128)
  device_fingerprint?: string;

  @ApiPropertyOptional({ description: '人机验证 token（配置 CAPTCHA_SECRET_KEY 后启用）', maxLength: 4096 })
  @IsOptional()
  @IsString()
  @MaxLength(4096)
  captcha_token?: string;
}

export class LoginDto {
  @ApiPropertyOptional({ description: '登录账号：邮箱或昵称（与 email 二选一，优先 identifier）', maxLength: 255 })
  @Transform(trimIfString)
  @IsOptional()
  @IsString()
  @MaxLength(255)
  identifier?: string;

  @ApiPropertyOptional({ description: '兼容字段：邮箱或昵称', maxLength: 255 })
  @Transform(trimIfString)
  @IsOptional()
  @IsString()
  @MaxLength(255)
  email?: string;

  @IsString()
  @ApiProperty({ type: String, minLength: 1, maxLength: 72 })
  @MinLength(1)
  @MaxLength(72)
  password: string;

  @ApiPropertyOptional({ description: '访客 token，登录成功后合并访客期间生成的行程' })
  @IsOptional()
  @IsString()
  @MaxLength(2048)
  guest_token?: string;
}

export class EmailLoginDto {
  @ApiProperty({ format: 'email' })
  @Transform(trimLowerIfString)
  @IsEmail()
  @MaxLength(255)
  email: string;

  @ApiProperty({ type: String, minLength: 6, maxLength: 6 })
  @IsString()
  @Length(6, 6)
  code: string;

  @ApiPropertyOptional({ description: '访客 token，登录成功后合并访客期间生成的行程' })
  @IsOptional()
  @IsString()
  @MaxLength(2048)
  guest_token?: string;
}

export class UpdateProfileDto {
  @ApiProperty({ type: String, minLength: 1, maxLength: 32 })
  @Transform(trimIfString)
  @IsString()
  @Length(1, 32)
  nickname: string;
}

export class UpdateEmailDto {
  @ApiProperty({ format: 'email' })
  @Transform(trimLowerIfString)
  @IsEmail()
  @MaxLength(255)
  email: string;

  @ApiProperty({ type: String, minLength: 1, maxLength: 72 })
  @IsString()
  @Length(1, 72)
  current_password: string;

  @ApiPropertyOptional({ minLength: 6, maxLength: 6 })
  @IsOptional()
  @IsString()
  @Length(6, 6)
  code?: string;
}

export class ForgotPasswordDto {
  @ApiProperty({ format: 'email' })
  @Transform(trimLowerIfString)
  @IsEmail()
  @MaxLength(255)
  email: string;

  @ApiProperty({ minLength: 6, maxLength: 6 })
  @IsString()
  @Length(6, 6)
  code: string;

  @ApiProperty({ minLength: 8, maxLength: 72 })
  @IsString()
  @Length(8, 72)
  new_password: string;
}

export class UpdatePasswordDto {
  @ApiProperty({ type: String, minLength: 1, maxLength: 72 })
  @IsString()
  @Length(1, 72)
  current_password: string;

  @ApiProperty({ type: String, minLength: 8, maxLength: 72 })
  @IsString()
  @Length(8, 72)
  new_password: string;
}

export class UpdatePreferencesDto {
  @ApiProperty({ enum: Group })
  @IsEnum(Group)
  group: Group;

  @ApiProperty({ enum: Pace })
  @IsEnum(Pace)
  pace: Pace;

  @ApiProperty({ enum: Level })
  @IsEnum(Level)
  level: Level;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @Length(1, 32, { each: true })
  interests?: string[];
}

export class WechatBindDto {
  @ApiProperty({ type: String, minLength: 1, maxLength: 128 })
  @IsString()
  @Length(1, 128)
  code: string;

  @ApiProperty({ description: '当前账号登录密码（绑定前安全校验）', minLength: 1, maxLength: 72 })
  @IsString()
  @Length(1, 72)
  password: string;
}

export class WechatUnbindDto {
  @ApiProperty({ description: '当前账号登录密码（解绑前安全校验）', minLength: 1, maxLength: 72 })
  @IsString()
  @Length(1, 72)
  password: string;
}

export class WechatLoginDto {
  @ApiProperty({ description: '微信小程序 wx.login 临时 code', minLength: 1, maxLength: 128 })
  @IsString()
  @Length(1, 128)
  code: string;

  @ApiPropertyOptional({ description: '访客 token，登录成功后合并访客期间生成的行程' })
  @IsOptional()
  @IsString()
  @MaxLength(2048)
  guest_token?: string;
}

export class WechatResetPasswordDto {
  @ApiProperty({ description: '微信小程序 wx.login 临时 code（仅用于已绑定微信的账号）' })
  @IsString()
  @Length(1, 128)
  code: string;

  @ApiProperty({ minLength: 8, maxLength: 72 })
  @IsString()
  @Length(8, 72)
  new_password: string;
}

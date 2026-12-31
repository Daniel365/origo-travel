import { Group, Level, Pace } from '@travel/core';
import { Transform, TransformFnParams } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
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

export class RegisterDto {
  @IsEmail()
  @MaxLength(255)
  email: string;

  @IsString()
  @MinLength(8)
  @MaxLength(72)
  password: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  nickname?: string;
}

export class LoginDto {
  @IsEmail()
  @MaxLength(255)
  email: string;

  @IsString()
  @MinLength(1)
  @MaxLength(72)
  password: string;
}

export class UpdateProfileDto {
  @Transform(trimIfString)
  @IsString()
  @Length(1, 32)
  nickname: string;
}

export class UpdateEmailDto {
  @Transform(trimLowerIfString)
  @IsEmail()
  @MaxLength(255)
  email: string;

  @IsString()
  @Length(1, 72)
  currentPassword: string;
}

export class UpdatePasswordDto {
  @IsString()
  @Length(1, 72)
  currentPassword: string;

  @IsString()
  @Length(8, 72)
  newPassword: string;
}

export class UpdatePreferencesDto {
  @IsEnum(Group)
  group: Group;

  @IsEnum(Pace)
  pace: Pace;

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
  @IsString()
  @Length(1, 128)
  code: string;
}

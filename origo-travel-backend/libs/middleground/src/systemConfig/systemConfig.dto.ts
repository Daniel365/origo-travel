import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { SystemConfigStatus, SystemConfigType } from '../entities/systemConfig.entity';
import {
  IsEmail,
  IsEnum,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';

const CONFIG_KEY_PATTERN = /^[a-z][a-z0-9_]{1,63}$/;

export class CreateSystemConfigDto {
  @ApiProperty({ pattern: CONFIG_KEY_PATTERN })
  @IsString()
  @Matches(CONFIG_KEY_PATTERN)
  key: string;

  @ApiPropertyOptional({ maxLength: 100 })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  name?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string | null;

  @ApiProperty({ enum: SystemConfigType })
  @IsEnum(SystemConfigType)
  type: SystemConfigType;

  /** Plaintext value; encrypted at rest by the entity transformer. */
  @ApiProperty()
  @IsString()
  value: string;

  @ApiPropertyOptional({ enum: SystemConfigStatus })
  @IsOptional()
  @IsInt()
  @Min(0)
  status?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  extra?: Record<string, unknown> | null;
}

export class UpdateSystemConfigDto {
  @ApiPropertyOptional({ maxLength: 100 })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  name?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string | null;

  @ApiPropertyOptional({ enum: SystemConfigType })
  @IsOptional()
  @IsEnum(SystemConfigType)
  type?: SystemConfigType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  value?: string;

  @ApiPropertyOptional({ enum: SystemConfigStatus })
  @IsOptional()
  @IsInt()
  @Min(0)
  status?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  extra?: Record<string, unknown> | null;
}

export class RevealSecretDto {
  @ApiProperty()
  @IsString()
  @MaxLength(100)
  path: string;
}

export class TestEmailDto {
  @ApiProperty({ format: 'email' })
  @IsEmail()
  @MaxLength(255)
  email: string;

  /** Optional unsaved email_config draft; masked smtp_pass falls back to stored secret. */
  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  config?: Record<string, unknown>;
}

export class TestAiDto {
  /** Optional unsaved ai_config draft; masked api_key falls back to stored secret. */
  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  config?: Record<string, unknown>;
}

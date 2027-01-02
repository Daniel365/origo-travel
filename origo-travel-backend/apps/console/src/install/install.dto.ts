import { Transform } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEmail,
  IsOptional,
  IsString,
  Length,
  Matches,
  MinLength,
} from 'class-validator';
import { INSTALL_TOKEN_MIN_LENGTH } from './install-token';

export class InstallStatusResponseDto {
  @ApiProperty() db_connected: boolean;
  @ApiProperty() db_label: string;
  @ApiProperty() schema_ready: boolean;
  @ApiProperty() baseline_ready: boolean;
  @ApiProperty() site_config_count: number;
  @ApiProperty() admin_count: number;
  @ApiProperty() install_token_configured: boolean;
  @ApiProperty() channel_open: boolean;
}

export class InstallSchemaDto {
  @ApiProperty({ minLength: INSTALL_TOKEN_MIN_LENGTH })
  @IsString()
  @MinLength(INSTALL_TOKEN_MIN_LENGTH)
  install_token: string;
}

export class InstallSchemaResponseDto {
  @ApiProperty() schema_ready: boolean;
  @ApiProperty() baseline_ready: boolean;
  @ApiProperty() site_config_count: number;
  @ApiProperty() admin_count: number;
  @ApiProperty({ type: 'object', additionalProperties: { type: 'number' } }) seeded: Record<string, number>;
}

export class InstallCreateAdminDto {
  @ApiProperty({ minLength: INSTALL_TOKEN_MIN_LENGTH })
  @IsString()
  @MinLength(INSTALL_TOKEN_MIN_LENGTH)
  install_token: string;

  @ApiProperty({ minLength: 3, maxLength: 64 })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Matches(/^[a-zA-Z0-9_.-]+$/)
  @Length(3, 64)
  username: string;

  @ApiProperty({ minLength: 8, maxLength: 72 })
  @IsString()
  @Length(8, 72)
  password: string;

  @ApiProperty({ minLength: 8, maxLength: 72 })
  @IsString()
  @Length(8, 72)
  confirm_password: string;

  @ApiPropertyOptional({ format: 'email' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' && value.trim() ? value.trim().toLowerCase() : undefined))
  @IsEmail()
  email?: string;
}

export class InstallCreateAdminResponseDto {
  @ApiProperty() username: string;
  @ApiProperty() admin_count: number;
  @ApiProperty() channel_open: boolean;
}

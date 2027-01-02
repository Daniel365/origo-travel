import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsEnum, IsString, Length, MaxLength } from 'class-validator';
import { EmailVerificationType } from '../entities/emailCaptcha.entity';

function trimLower({ value }: { value: unknown }): unknown {
  return typeof value === 'string' ? value.trim().toLowerCase() : value;
}

export class SendCodeDto {
  @ApiProperty({ format: 'email' })
  @Transform(trimLower)
  @IsEmail()
  @MaxLength(255)
  email: string;

  @ApiProperty({ enum: EmailVerificationType })
  @IsEnum(EmailVerificationType)
  type: EmailVerificationType;
}

export class VerifyCodeDto {
  @ApiProperty({ format: 'email' })
  @Transform(trimLower)
  @IsEmail()
  @MaxLength(255)
  email: string;

  @ApiProperty({ minLength: 4, maxLength: 8 })
  @IsString()
  @Length(4, 8)
  code: string;

  @ApiProperty({ enum: EmailVerificationType })
  @IsEnum(EmailVerificationType)
  type: EmailVerificationType;
}

export class SendCodeResponseDto {
  @ApiProperty()
  sent: boolean;

  @ApiProperty()
  expires_in: number;

  @ApiProperty()
  local_mode: boolean;

  @ApiPropertyOptional({ description: 'Non-production only, for E2E verification' })
  dev_code?: string;
}

export class VerifyCodeResponseDto {
  @ApiProperty()
  verified: true;
}

export class EmailStatusResponseDto {
  @ApiProperty()
  register: boolean;

  @ApiProperty()
  reset_password: boolean;

  @ApiProperty()
  bind_email: boolean;

  @ApiProperty()
  login: boolean;

  @ApiProperty()
  local_mode: boolean;
}

import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ConsoleRole } from '@travel/core';
import { Transform } from 'class-transformer';
import { IsEmail, IsString, Length, MaxLength } from 'class-validator';

function trimLower({ value }: { value: unknown }): unknown {
  return typeof value === 'string' ? value.trim().toLowerCase() : value;
}

export class ConsoleEmailLoginDto {
  @ApiProperty({ format: 'email' })
  @Transform(trimLower)
  @IsEmail()
  @MaxLength(255)
  email: string;

  @ApiProperty({ minLength: 6, maxLength: 6 })
  @IsString()
  @Length(6, 6)
  code: string;
}

export class ConsoleAuthUserResponseDto {
  id: string;
  username: string;
  @ApiProperty({ enum: ConsoleRole })
  role: string;
  @ApiPropertyOptional({ format: 'email' })
  email: string | null;
  @ApiProperty()
  email_bound: boolean;
  @ApiPropertyOptional()
  email_verified_at: string | null;
}

export class ConsoleAuthChangedResponseDto {
  @ApiProperty()
  changed: true;
}

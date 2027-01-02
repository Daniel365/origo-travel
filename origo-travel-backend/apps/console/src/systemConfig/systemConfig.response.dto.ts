import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { SystemConfigType } from '@travel/middleground';
import { IsString, Matches, MaxLength } from 'class-validator';

export class RevealSecretRequestDto {
  @ApiProperty()
  @IsString()
  @Matches(/^[0-9a-f-]{36}$/i)
  id: string;

  @ApiProperty()
  @IsString()
  @MaxLength(100)
  path: string;
}

export class SystemConfigViewResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  key: string;

  @ApiPropertyOptional()
  name: string | null;

  @ApiPropertyOptional()
  description: string | null;

  @ApiProperty({ enum: SystemConfigType })
  type: SystemConfigType;

  @ApiProperty({ description: 'Masked value' })
  value: string;

  @ApiProperty({ description: 'Masked value (alias)' })
  masked_value: string;

  @ApiProperty()
  status: number;

  @ApiPropertyOptional()
  extra: Record<string, unknown> | null;

  @ApiProperty()
  created_at: string;

  @ApiProperty()
  updated_at: string;
}

export class SystemConfigPageResponseDto {
  @ApiProperty({ type: [SystemConfigViewResponseDto] })
  list: SystemConfigViewResponseDto[];

  @ApiProperty()
  page_info: { total: number; page: number; page_size: number };
}

export class RevealSecretResponseDto {
  @ApiProperty()
  path: string;

  @ApiProperty()
  value: string;
}

export class TestEmailResponseDto {
  @ApiProperty()
  ok: boolean;

  @ApiProperty()
  local_mode: boolean;

  @ApiProperty()
  message: string;

  @ApiProperty()
  email: string;
}

export class TestAiResponseDto {
  @ApiProperty()
  ok: boolean;

  @ApiProperty()
  mock: boolean;

  @ApiProperty()
  message: string;

  @ApiPropertyOptional()
  model?: string;

  @ApiPropertyOptional()
  latency_ms?: number;

  @ApiPropertyOptional()
  reply?: string;
}

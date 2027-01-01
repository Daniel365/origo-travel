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
  maskedValue: string;

  @ApiProperty()
  status: number;

  @ApiPropertyOptional()
  extra: Record<string, unknown> | null;

  @ApiProperty()
  createdAt: string;

  @ApiProperty()
  updatedAt: string;
}

export class SystemConfigPageResponseDto {
  @ApiProperty({ type: [SystemConfigViewResponseDto] })
  list: SystemConfigViewResponseDto[];

  @ApiProperty()
  pageInfo: { total: number; page: number; pageSize: number };
}

export class RevealSecretResponseDto {
  @ApiProperty()
  path: string;

  @ApiProperty()
  value: string;
}

import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsInt, IsObject, IsOptional, IsString, Matches, MaxLength } from 'class-validator';

const GROUP_CODE_RE = /^[a-z][a-z0-9_]{1,62}$/;
const ITEM_CODE_RE = /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,62}$/;

export class DictGroupDto {
  @ApiProperty({ example: 'poi_category' })
  @IsString()
  @Matches(GROUP_CODE_RE)
  code: string;

  @ApiProperty({ example: '景点类别' })
  @IsString()
  @MaxLength(120)
  name: string;

  @ApiPropertyOptional({ default: '' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @ApiPropertyOptional({ default: 'string' })
  @IsOptional()
  @IsString()
  value_type?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  sort_order?: number;
}

export class DictItemDto {
  @ApiProperty({ example: 'poi_category' })
  @IsString()
  @Matches(GROUP_CODE_RE)
  group_code: string;

  @ApiProperty({ example: 'nature' })
  @IsString()
  @Matches(ITEM_CODE_RE)
  code: string;

  @ApiProperty({ example: '自然风光' })
  @IsString()
  @MaxLength(120)
  name_zh: string;

  @ApiPropertyOptional({ example: '自然風光' })
  @IsOptional()
  @IsString()
  name_zh_hant?: string;

  @ApiPropertyOptional({ example: 'Nature & Landscape' })
  @IsOptional()
  @IsString()
  name_en?: string;

  @ApiPropertyOptional({ default: '' })
  @IsOptional()
  @IsString()
  value?: string;

  @ApiPropertyOptional({ type: [String], example: ['自然', '风光'] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  aliases?: string[];

  @ApiPropertyOptional({ type: 'object', additionalProperties: true })
  @IsOptional()
  @IsObject()
  extra?: Record<string, unknown>;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @ApiPropertyOptional({ default: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  sort_order?: number;
}

export class DictOptionsQueryDto {
  @ApiPropertyOptional({ description: '逗号分隔的分组 code，不传则返回全部内置常用分组' })
  @IsOptional()
  @IsString()
  groups?: string;
}

export class DictPageInfoDto {
  total: number;
  page: number;
  page_size: number;
  page_count: number;
}

export class DictGroupEntityDto {
  id: string;
  code: string;
  name: string;
  value_type: string;
  description: string;
  builtin: boolean;
  enabled: boolean;
  sort_order: number;
  item_count?: number;
}

export class DictItemEntityDto {
  id: string;
  group_code: string;
  code: string;
  value: string;
  name_zh: string;
  name_zh_hant: string;
  name_en: string;
  aliases: string[];
  extra: Record<string, unknown>;
  enabled: boolean;
  sort_order: number;
}

import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
export class ConsoleRouteResponseDto {
  id: string;
  created_at: string;
  updated_at: string;
  code: string;
  destination_code: string;
  title: string;
  subtitle: string;
  theme: string;
  theme_label?: string;
  city_codes?: string[];
  city_labels?: string[];
  cover_url: string;
  days: number;
  cities: string[];
  highlights: string[];
  prompt_code: string | null;
  enabled: boolean;
  sort_order: number;
}

export class ConsolePromptResponseDto {
  id: string;
  created_at: string;
  updated_at: string;
  code: string;
  title: string;
  content: string;
  tag: string;
  destination_code: string | null;
  route_code: string | null;
  enabled: boolean;
  sort_order: number;
}

export class AttractionOtaLinksDto {
  ctrip: string;
  trip: string;
}

export class ConsoleAttractionResponseDto {
  @ApiPropertyOptional({ type: Number, nullable: true })
  lat?: number | null;

  @ApiPropertyOptional({ type: Number, nullable: true })
  lng?: number | null;

  opening_hours?: string;
  source_url?: string;

  @ApiProperty({ type: 'object', additionalProperties: true })
  source_meta?: Record<string, { source: string; sourceUrl?: string; fetchedAt: string; note?: string }>;

  @ApiProperty({ type: AttractionOtaLinksDto, description: '携程 / Trip.com 官方搜索跳转链接（实时票价与预订跳转，不落库）' })
  ota_links: AttractionOtaLinksDto;

  id: string;
  created_at: string;
  updated_at: string;
  code: string;
  destination_code: string;
  region_code: string;
  name: string;
  category: string;
  category_label?: string;
  city_code?: string;
  city_name?: string;
  country_name?: string;
  summary: string;
  recommended_min: number;
  tags: string[];
  enabled: boolean;
  sort_order: number;
}

export class ConsoleDeleteResultResponseDto {
  raw: Record<string, unknown>;
  affected: number;
}

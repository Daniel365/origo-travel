import { IsArray, IsBoolean, IsInt, IsNumber, IsOptional, IsString, Length, Max, MaxLength, Min } from 'class-validator';

export class RouteDto {
  @IsString()
  @Length(1, 64)
  code: string;

  @IsString()
  @Length(1, 64)
  destination_code: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  city_codes?: string[];

  @IsString()
  @Length(1, 160)
  title: string;

  @IsOptional()
  @IsString()
  @Length(0, 300)
  subtitle?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(60)
  days?: number;

  @IsOptional()
  @IsString()
  @Length(0, 64)
  theme?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  cities?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  highlights?: string[];

  @IsOptional()
  @IsString()
  @Length(0, 64)
  prompt_code?: string | null;

  @IsOptional()
  @IsString()
  @Length(0, 500)
  cover_url?: string;

  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @IsOptional()
  @IsInt()
  sort_order?: number;
}

export class PromptDto {
  @IsString()
  @Length(1, 64)
  code: string;

  @IsString()
  @Length(1, 160)
  title: string;

  @IsString()
  @Length(1, 1000)
  content: string;

  @IsOptional()
  @IsString()
  @Length(0, 64)
  destination_code?: string | null;

  @IsOptional()
  @IsString()
  @Length(0, 64)
  route_code?: string | null;

  @IsOptional()
  @IsString()
  @Length(0, 64)
  tag?: string;

  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @IsOptional()
  @IsInt()
  sort_order?: number;
}

export class AttractionDto {
  @IsString()
  @Length(1, 64)
  code: string;

  @IsString()
  @Length(1, 64)
  destination_code: string;

  @IsOptional()
  @IsString()
  @Length(0, 64)
  region_code?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  city_code?: string;

  @IsString()
  @Length(1, 160)
  name: string;

  @IsOptional()
  @IsString()
  @Length(0, 64)
  category?: string;

  @IsOptional()
  @IsString()
  @Length(0, 600)
  summary?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1440)
  recommended_min?: number;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @IsOptional()
  @IsInt()
  sort_order?: number;

  @IsOptional()
  @IsNumber()
  lat?: number;

  @IsOptional()
  @IsNumber()
  lng?: number;

  @IsOptional()
  @IsString()
  @Length(0, 255)
  opening_hours?: string;

  @IsOptional()
  @IsString()
  @Length(0, 512)
  source_url?: string;
}

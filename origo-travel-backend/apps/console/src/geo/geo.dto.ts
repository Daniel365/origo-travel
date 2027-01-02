import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsInt, IsNumber, IsObject, IsOptional, IsString, Length, Matches, MaxLength } from 'class-validator';

export class CountryUpsertDto {
  @IsString()
  @Length(1, 64)
  code: string;

  @IsString()
  @Matches(/^[A-Za-z]{2}$/)
  iso2: string;

  @IsOptional()
  @IsString()
  @Length(0, 3)
  iso3?: string;

  @IsOptional()
  @IsString()
  name_zh?: string;

  @IsOptional()
  @IsString()
  name_en?: string;

  @IsOptional()
  @IsString()
  continent_code?: string;

  @IsOptional()
  @IsString()
  subregion_code?: string;

  @IsOptional()
  @IsString()
  subregion_name?: string;

  @IsOptional()
  @IsString()
  capital_name?: string;

  @IsOptional()
  @IsString()
  currency_code?: string;

  @IsOptional()
  @IsString()
  currency_name?: string;

  @IsOptional()
  @IsString()
  phone_code?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  languages?: string[];

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  population?: number;

  @IsOptional()
  @IsBoolean()
  enabled?: boolean;
}

export class CityUpsertDto {
  @IsOptional()
  @IsString()
  code?: string;

  @IsString()
  country_code: string;

  @IsString()
  @MaxLength(160)
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  name_zh?: string;

  @IsOptional()
  @IsString()
  ascii_name?: string;

  @IsOptional()
  @IsString()
  adm1_code?: string;

  @IsOptional()
  @IsString()
  adm1_name?: string;

  @IsOptional()
  @IsString()
  geoname_id?: string;

  @IsOptional()
  @IsNumber()
  lat?: number;

  @IsOptional()
  @IsNumber()
  lng?: number;

  @IsOptional()
  @IsNumber()
  @IsInt()
  population?: number;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  aliases?: string[];

  @IsOptional()
  @IsBoolean()
  enabled?: boolean;
}

export class RegionMappingUpsertDto {
  @IsString()
  @MaxLength(160)
  source_key: string;

  @IsOptional()
  @IsString()
  source_type?: string;

  @IsIn(['country', 'city'])
  target_kind: string;

  @IsString()
  @MaxLength(96)
  target_code: string;

  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @IsOptional()
  @IsString()
  remark?: string;
}

export class GeoSyncDto {
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(300)
  @IsString({ each: true })
  iso2_list?: string[];

  @IsOptional()
  @IsBoolean()
  all?: boolean;

  @IsOptional()
  @IsBoolean()
  include_cities?: boolean;

  @IsOptional()
  @IsBoolean()
  include_countries?: boolean;
}

export class RescanDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  limit?: number;
}

export class ResolveUnresolvedDto {
  @IsString()
  target_code: string;

  @IsOptional()
  @IsBoolean()
  create_mapping?: boolean;

  @IsOptional()
  @IsBoolean()
  apply_to_rows?: boolean;

  @IsOptional()
  @IsString()
  remark?: string;
}

export class GeoListQuery {
  [key: string]: string | number | undefined;
  keyword?: string;
  page?: number;
  page_size?: number;
}

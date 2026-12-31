import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDefined,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

const CODE_PATTERN = /^[a-z][a-z0-9-]*$/;

export class RegionGroupDto {
  @Matches(CODE_PATTERN)
  @MaxLength(32)
  code: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @IsString({ each: true })
  @IsNotEmpty({ each: true })
  cities: string[];
}

export class LabelValueDto {
  @IsString()
  @IsNotEmpty()
  label: string;

  @IsString()
  @IsNotEmpty()
  value: string;
}

export class BudgetBaseDto {
  @IsInt()
  @Min(0)
  flightCny: number;

  @IsInt()
  @Min(0)
  spareCny: number;
}

export class HotelDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsInt()
  @Min(0)
  priceCny: number;

  @IsString()
  dist: string;

  @IsString()
  pros: string;

  @IsString()
  cons: string;

  @IsString()
  breakfast: string;

  @IsString()
  checkin: string;

  @IsString()
  deposit: string;
}

export class HotelGroupDto {
  @IsString()
  @IsNotEmpty()
  city: string;

  @IsArray()
  @ArrayMaxSize(31)
  @IsInt({ each: true })
  @Min(1, { each: true })
  nights: number[];

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => HotelDto)
  list: HotelDto[];
}

export class PackingGroupDto {
  @Matches(CODE_PATTERN)
  @MaxLength(32)
  code: string;

  @IsString()
  @IsNotEmpty()
  label: string;

  @IsArray()
  @ArrayMaxSize(100)
  @IsString({ each: true })
  @IsNotEmpty({ each: true })
  items: string[];

  @IsOptional()
  @IsString()
  warn?: string;

  @IsOptional()
  @IsBoolean()
  weddingOnly?: boolean;
}

export class CountdownItemDto {
  @IsString()
  @IsNotEmpty()
  text: string;

  @IsOptional()
  @IsBoolean()
  weddingOnly?: boolean;
}

export class CountdownGroupDto {
  @IsInt()
  @Min(0)
  before: number;

  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => CountdownItemDto)
  items: CountdownItemDto[];
}

export class DestinationDto {
  @Matches(CODE_PATTERN)
  @MaxLength(64)
  code: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  name: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @IsString({ each: true })
  @IsNotEmpty({ each: true })
  keywords: string[];

  // The agent requires at least one region to plan a route.
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => RegionGroupDto)
  regionGroups: RegionGroupDto[];

  @IsString()
  @MaxLength(500)
  geoRule: string;

  @IsArray()
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Max(12, { each: true })
  rainyMonths: number[];

  @IsDefined()
  @ValidateNested()
  @Type(() => BudgetBaseDto)
  budgetBase: BudgetBaseDto;

  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => LabelValueDto)
  visa: LabelValueDto[];

  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  @IsNotEmpty({ each: true })
  landing: string[];

  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => LabelValueDto)
  tips: LabelValueDto[];

  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => HotelGroupDto)
  hotels: HotelGroupDto[];

  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => PackingGroupDto)
  packing: PackingGroupDto[];

  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => CountdownGroupDto)
  countdown: CountdownGroupDto[];

  @IsBoolean()
  enabled: boolean;
}

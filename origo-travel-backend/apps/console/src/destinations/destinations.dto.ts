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
  flight_cny: number;

  @IsInt()
  @Min(0)
  spare_cny: number;
}

export class HotelDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsInt()
  @Min(0)
  price_cny: number;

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
  wedding_only?: boolean;
}

export class CountdownItemDto {
  @IsString()
  @IsNotEmpty()
  text: string;

  @IsOptional()
  @IsBoolean()
  wedding_only?: boolean;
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

  @IsOptional()
  @IsString()
  @Matches(/^[A-Z]{2}$/)
  iso2?: string;

  @IsString()
  @MaxLength(500)
  geo_rule: string;

  @IsArray()
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Max(12, { each: true })
  rainy_months: number[];

  @IsDefined()
  @ValidateNested()
  @Type(() => BudgetBaseDto)
  budget_base: BudgetBaseDto;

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

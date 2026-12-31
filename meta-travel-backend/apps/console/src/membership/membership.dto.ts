import { Transform, TransformFnParams, Type } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsArray,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { MEMBERSHIP_PLAN_CODE_PATTERN } from '@travel/middleground';

function trimIfString({ value }: TransformFnParams): unknown {
  if (typeof value === 'string') {
    return value.trim();
  }
  return value;
}

export class SavePlanDto {
  @Transform(trimIfString)
  @IsString()
  @Length(1, 64)
  name: string;

  @IsOptional()
  @Transform(trimIfString)
  @IsString()
  @MaxLength(160)
  tagline?: string;

  @IsOptional()
  @Transform(trimIfString)
  @IsString()
  @MaxLength(500)
  description?: string;

  @IsInt()
  @Min(0)
  @Max(1000000)
  priceCny: number;

  @IsInt()
  @Min(0)
  @Max(3650)
  periodDays: number;

  @IsInt()
  @Min(1)
  @Max(10000)
  dailyGenerateLimit: number;

  @IsBoolean()
  enabled: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1000000)
  originalPriceCny?: number;

  @IsOptional()
  @IsInt()
  @Min(-99999)
  @Max(99999)
  sortOrder?: number;

  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;
}

/** One specification row in the shen-quan style full-catalog save. */
export class PlanSpecDto {
  @Transform(trimIfString)
  @IsString()
  @Matches(MEMBERSHIP_PLAN_CODE_PATTERN)
  code: string;

  @Transform(trimIfString)
  @IsString()
  @Length(1, 64)
  name: string;

  @IsOptional()
  @Transform(trimIfString)
  @IsString()
  @MaxLength(160)
  tagline?: string;

  @IsOptional()
  @Transform(trimIfString)
  @IsString()
  @MaxLength(500)
  description?: string;

  @IsInt()
  @Min(0)
  @Max(1000000)
  priceCny: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1000000)
  originalPriceCny?: number;

  @IsInt()
  @Min(0)
  @Max(3650)
  periodDays: number;

  @IsInt()
  @Min(1)
  @Max(10000)
  dailyGenerateLimit: number;

  @IsOptional()
  @IsInt()
  @Min(-99999)
  @Max(99999)
  sortOrder?: number;

  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;

  @IsBoolean()
  enabled: boolean;
}

export class SavePlansDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PlanSpecDto)
  plans: PlanSpecDto[];
}

export class CreatePlanDto extends PlanSpecDto {}

export class CreateBenefitDto {
  @Transform(trimIfString)
  @IsString()
  @Matches(/^[a-z0-9_]{2,32}$/)
  code: string;

  @Transform(trimIfString)
  @IsString()
  @Length(1, 80)
  title: string;

  @IsOptional()
  @Transform(trimIfString)
  @IsString()
  @MaxLength(300)
  description?: string;

  @IsOptional()
  @Transform(trimIfString)
  @IsString()
  @Length(1, 32)
  icon?: string;

  @IsOptional()
  @IsBoolean()
  customizable?: boolean;

  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @IsOptional()
  @IsInt()
  @Min(-99999)
  @Max(99999)
  sortOrder?: number;
}

export class UpdateBenefitDto {
  @IsOptional()
  @Transform(trimIfString)
  @IsString()
  @Length(1, 80)
  title?: string;

  @IsOptional()
  @Transform(trimIfString)
  @IsString()
  @MaxLength(300)
  description?: string;

  @IsOptional()
  @Transform(trimIfString)
  @IsString()
  @Length(1, 32)
  icon?: string;

  @IsOptional()
  @IsBoolean()
  customizable?: boolean;

  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @IsOptional()
  @IsInt()
  @Min(-99999)
  @Max(99999)
  sortOrder?: number;
}

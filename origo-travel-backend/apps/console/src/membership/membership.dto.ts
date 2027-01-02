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
  price_cny: number;

  @IsInt()
  @Min(0)
  @Max(3650)
  period_days: number;

  @IsInt()
  @Min(1)
  @Max(10000)
  daily_generate_limit: number;

  @IsBoolean()
  enabled: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1000000)
  original_price_cny?: number;

  @IsOptional()
  @IsInt()
  @Min(-99999)
  @Max(99999)
  sort_order?: number;

  @IsOptional()
  @IsBoolean()
  is_default?: boolean;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() || null : value))
  @IsString()
  @MaxLength(64)
  grant_role_code?: string | null;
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
  price_cny: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1000000)
  original_price_cny?: number;

  @IsInt()
  @Min(0)
  @Max(3650)
  period_days: number;

  @IsInt()
  @Min(1)
  @Max(10000)
  daily_generate_limit: number;

  @IsOptional()
  @IsInt()
  @Min(-99999)
  @Max(99999)
  sort_order?: number;

  @IsOptional()
  @IsBoolean()
  is_default?: boolean;

  @IsBoolean()
  enabled: boolean;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() || null : value))
  @IsString()
  @MaxLength(64)
  grant_role_code?: string | null;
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
  sort_order?: number;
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
  sort_order?: number;
}

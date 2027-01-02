import { Group, Level, OptimizeAction, Pace } from '@travel/core';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDefined,
  IsEnum,
  IsISO8601,
  IsIn,
  IsObject,
  IsOptional,
  IsString,
  Length,
  Matches,
  ValidateNested,
} from 'class-validator';

export class PrefsDto {
  @IsEnum(Group)
  group: Group;

  @IsEnum(Pace)
  pace: Pace;

  @IsEnum(Level)
  level: Level;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @Length(1, 32, { each: true })
  interests?: string[];
}

export class UpdateVisibilityDto {
  @IsIn(['private', 'public'])
  visibility: 'private' | 'public';
}

export class GenerateDto {
  @IsString()
  @Length(1, 200)
  query: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsISO8601({ strict: true })
  start_date?: string;

  @IsDefined()
  @ValidateNested()
  @Type(() => PrefsDto)
  prefs: PrefsDto;
}

/** 流式生成：在 GenerateDto 基础上允许客户端指定 taskId（uuid 或 ≤64 位 [A-Za-z0-9_-]） */
export class GenerateStreamDto extends GenerateDto {
  @IsOptional()
  @IsString()
  @Matches(/^[A-Za-z0-9_-]{1,64}$/)
  task_id?: string;
}

export class DayOrderingDto {
  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  item_ids: string[];
}

export class ItineraryDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(31)
  @ValidateNested({ each: true })
  @Type(() => DayOrderingDto)
  days: DayOrderingDto[];
}

export class HotelsDto {
  @IsObject()
  pick: Record<string, number>;
}

export class ChecklistDto {
  @IsString()
  @Length(1, 200)
  key: string;

  @IsBoolean()
  checked: boolean;
}

export class OptimizeDto {
  @IsEnum(OptimizeAction)
  action: OptimizeAction;
}

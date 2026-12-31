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

export class GenerateDto {
  @IsString()
  @Length(1, 200)
  query: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsISO8601({ strict: true })
  startDate?: string;

  @IsDefined()
  @ValidateNested()
  @Type(() => PrefsDto)
  prefs: PrefsDto;
}

export class DayOrderingDto {
  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  itemIds: string[];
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

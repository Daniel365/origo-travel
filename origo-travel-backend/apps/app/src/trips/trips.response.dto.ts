import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Group, ItemType, Level, Pace, RiskCode, RiskLevel, TransitMode } from '@travel/core';
import { TripStatus } from '@travel/middleground';

export class TripTransitResponseDto {
  @ApiProperty({ enum: TransitMode })
  mode: string;
  minutes: number;
}

export class TripItemResponseDto {
  id: string;
  @ApiProperty({ enum: ItemType })
  type: string;
  title: string;
  start_time: string;
  duration_min: number;
  transit: TripTransitResponseDto;
  cost_cny: number;
  note: string;
  closed_weekday: number | null;
}

export class TripDayResponseDto {
  index: number;
  city: string;
  title: string;
  day_start: string;
  remind: string;
  plan_b: string;
  ceremony: boolean;
  items: TripItemResponseDto[];
}

export class TripParsedResponseDto {
  days: number;
  raw_days: number;
  wedding: boolean;
  cities: string[];
}

export class TripPrefsResponseDto {
  @ApiProperty({ enum: Group })
  group: string;
  @ApiProperty({ enum: Pace })
  pace: string;
  @ApiProperty({ enum: Level })
  level: string;
  @ApiPropertyOptional({ type: [String] })
  interests?: string[];
}

export class TripRiskResponseDto {
  @ApiProperty({ enum: RiskLevel })
  level: string;
  @ApiProperty({ enum: RiskCode })
  code: string;
  day_index?: number;
  item_id?: string;
  params?: Record<string, string | number | string[]>;
}

export class TripBudgetRowResponseDto {
  @ApiProperty({ enum: ['flight', 'lodging', 'tickets', 'food', 'transport', 'spare'] })
  key: string;
  amount_cny: number;
}

export class TripBudgetResponseDto {
  rows: TripBudgetRowResponseDto[];
  total_cny: number;
}

export class TripLabelValueResponseDto {
  label: string;
  value: string;
}

export class TripHotelResponseDto {
  name: string;
  price_cny: number;
  dist: string;
  pros: string;
  cons: string;
  breakfast: string;
  checkin: string;
  deposit: string;
}

export class TripHotelGroupResponseDto {
  city: string;
  nights: number[];
  list: TripHotelResponseDto[];
}

export class TripHotelGroupUsedResponseDto extends TripHotelGroupResponseDto {
  nights_used: number;
}

export class TripPackingGroupResponseDto {
  code: string;
  label: string;
  items: string[];
  warn?: string;
  wedding_only?: boolean;
}

export class TripCountdownItemResponseDto {
  text: string;
  wedding_only?: boolean;
}

export class TripCountdownGroupResponseDto {
  before: number;
  items: TripCountdownItemResponseDto[];
}

export class TripKbResponseDto {
  geo_rule: string;
  visa: TripLabelValueResponseDto[];
  landing: string[];
  tips: TripLabelValueResponseDto[];
  hotels: TripHotelGroupUsedResponseDto[];
  packing: TripPackingGroupResponseDto[];
  countdown: TripCountdownGroupResponseDto[];
}

export class TripDestinationResponseDto {
  code: string;
  name: string;
}

export class TripViewResponseDto {
  id: string;
  title: string;
  query: string;
  start_date: string;
  destination: TripDestinationResponseDto;
  parsed: TripParsedResponseDto;
  prefs: TripPrefsResponseDto;
  days: TripDayResponseDto[];
  hotel_pick: Record<string, number>;
  checklist: Record<string, boolean>;
  risks: TripRiskResponseDto[];
  budget: TripBudgetResponseDto;
  kb: TripKbResponseDto;
  @ApiPropertyOptional({ enum: TripStatus })
  status?: string;
  created_at: string;
  updated_at: string;
}

export class TripSummaryResponseDto {
  id: string;
  title: string;
  destination_code: string;
  @ApiProperty({ enum: ['private', 'public'] })
  visibility: string;
  days: number;
  start_date: string;
  wedding: boolean;
  total_cny: number;
  created_at: string;
}

export class PageInfoResponseDto {
  total: number;
  page: number;
  page_size: number;
}

export class TripListResponseDto {
  list: TripSummaryResponseDto[];
  page_info: PageInfoResponseDto;
}

export class TripDeletedResponseDto {
  id: string;
}


export class GenerateTaskViewResponseDto {
  task_id: string;
  status: string;
  stage?: string;
  progress?: number;
  ai_assist?: boolean;
  destination?: { code: string; name: string };
  trip_id?: string;
  code?: string;
  message?: string;
  updated_at?: number;
}

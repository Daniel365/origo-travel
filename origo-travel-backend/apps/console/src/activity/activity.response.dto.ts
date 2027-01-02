import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  GenerationStatus,
  Group,
  ItemType,
  Level,
  Pace,
  RiskCode,
  RiskLevel,
  TransitMode,
} from '@travel/core';
import { TripStatus } from '@travel/middleground';
import { PageInfoResponseDto } from '../common/response.dto';

export class DashboardStatsResponseDto {
  users: number;
  trips: number;
  generations_today: number;
  failed_today: number;
  destinations: number;
}

export class ConsoleTripSummaryResponseDto {
  id: string;
  title: string;
  destination_code: string;
  days: number;
  start_date: string;
  wedding: boolean;
  total_cny: number;
  created_at: string;
  user_email: string;
}

export class ConsoleTripListResponseDto {
  list: ConsoleTripSummaryResponseDto[];
  page_info: PageInfoResponseDto;
}

export class ConsoleTripTransitResponseDto {
  @ApiProperty({ enum: TransitMode })
  mode: string;
  minutes: number;
}

export class ConsoleTripItemResponseDto {
  id: string;
  @ApiProperty({ enum: ItemType })
  type: string;
  title: string;
  start_time: string;
  duration_min: number;
  transit: ConsoleTripTransitResponseDto;
  cost_cny: number;
  note: string;
  closed_weekday: number | null;
}

export class ConsoleTripDayResponseDto {
  index: number;
  city: string;
  title: string;
  day_start: string;
  remind: string;
  plan_b: string;
  ceremony: boolean;
  items: ConsoleTripItemResponseDto[];
}

export class ConsoleTripParsedResponseDto {
  days: number;
  raw_days: number;
  wedding: boolean;
  cities: string[];
}

export class ConsoleTripPrefsResponseDto {
  @ApiProperty({ enum: Group })
  group: string;
  @ApiProperty({ enum: Pace })
  pace: string;
  @ApiProperty({ enum: Level })
  level: string;
  @ApiPropertyOptional({ type: [String] })
  interests?: string[];
}

export class ConsoleTripRiskResponseDto {
  @ApiProperty({ enum: RiskLevel })
  level: string;
  @ApiProperty({ enum: RiskCode })
  code: string;
  day_index?: number;
  item_id?: string;
  params?: Record<string, string | number | string[]>;
}

export class ConsoleTripBudgetRowResponseDto {
  @ApiProperty({ enum: ['flight', 'lodging', 'tickets', 'food', 'transport', 'spare'] })
  key: string;
  amount_cny: number;
}

export class ConsoleTripBudgetResponseDto {
  rows: ConsoleTripBudgetRowResponseDto[];
  total_cny: number;
}

export class ConsoleTripLabelValueResponseDto {
  label: string;
  value: string;
}

export class ConsoleTripHotelResponseDto {
  name: string;
  price_cny: number;
  dist: string;
  pros: string;
  cons: string;
  breakfast: string;
  checkin: string;
  deposit: string;
}

export class ConsoleTripHotelGroupResponseDto {
  city: string;
  nights: number[];
  list: ConsoleTripHotelResponseDto[];
}

export class ConsoleTripPackingGroupResponseDto {
  code: string;
  label: string;
  items: string[];
  warn?: string;
  wedding_only?: boolean;
}

export class ConsoleTripCountdownItemResponseDto {
  text: string;
  wedding_only?: boolean;
}

export class ConsoleTripCountdownGroupResponseDto {
  before: number;
  items: ConsoleTripCountdownItemResponseDto[];
}

export class ConsoleTripKbResponseDto {
  geo_rule: string;
  visa: ConsoleTripLabelValueResponseDto[];
  landing: string[];
  tips: ConsoleTripLabelValueResponseDto[];
  hotels: ConsoleTripHotelGroupResponseDto[];
  packing: ConsoleTripPackingGroupResponseDto[];
  countdown: ConsoleTripCountdownGroupResponseDto[];
}

export class ConsoleTripOwnerResponseDto {
  id: string;
  email: string;
  nickname: string;
}

export class ConsoleGenerationLogResponseDto {
  id: string;
  user_id: string;
  @ApiProperty({ type: String, nullable: true })
  trip_id: string | null;
  query: string;
  provider: string;
  model: string;
  @ApiProperty({ enum: GenerationStatus })
  status: string;
  duration_ms: number;
  @ApiProperty({ type: String, nullable: true })
  error_code: string | null;
  created_at: string;
}

export class ConsoleGenerationLogListResponseDto {
  list: ConsoleGenerationLogResponseDto[];
  page_info: PageInfoResponseDto;
}

export class ConsoleTripReportResponseDto {
  id: string;
  title: string;
  query: string;
  start_date: string;
  destination_code: string;
  destination_name: string;
  wedding: boolean;
  prefs: ConsoleTripPrefsResponseDto;
  parsed: ConsoleTripParsedResponseDto;
  days: ConsoleTripDayResponseDto[];
  hotel_pick: Record<string, number>;
  checklist: Record<string, boolean>;
  risks: ConsoleTripRiskResponseDto[];
  budget: ConsoleTripBudgetResponseDto;
  @ApiProperty({ enum: TripStatus })
  status: string;
  created_at: string;
  updated_at: string;
  user: ConsoleTripOwnerResponseDto;
  generation_logs: ConsoleGenerationLogResponseDto[];
  kb: ConsoleTripKbResponseDto | null;
}

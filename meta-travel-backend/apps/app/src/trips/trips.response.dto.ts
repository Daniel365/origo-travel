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
  startTime: string;
  durationMin: number;
  transit: TripTransitResponseDto;
  costCny: number;
  note: string;
  closedWeekday: number | null;
}

export class TripDayResponseDto {
  index: number;
  city: string;
  title: string;
  dayStart: string;
  remind: string;
  planB: string;
  ceremony: boolean;
  items: TripItemResponseDto[];
}

export class TripParsedResponseDto {
  days: number;
  rawDays: number;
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
  dayIndex?: number;
  itemId?: string;
  params?: Record<string, string | number | string[]>;
}

export class TripBudgetRowResponseDto {
  @ApiProperty({ enum: ['flight', 'lodging', 'tickets', 'food', 'transport', 'spare'] })
  key: string;
  amountCny: number;
}

export class TripBudgetResponseDto {
  rows: TripBudgetRowResponseDto[];
  totalCny: number;
}

export class TripLabelValueResponseDto {
  label: string;
  value: string;
}

export class TripHotelResponseDto {
  name: string;
  priceCny: number;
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
  nightsUsed: number;
}

export class TripPackingGroupResponseDto {
  code: string;
  label: string;
  items: string[];
  warn?: string;
  weddingOnly?: boolean;
}

export class TripCountdownItemResponseDto {
  text: string;
  weddingOnly?: boolean;
}

export class TripCountdownGroupResponseDto {
  before: number;
  items: TripCountdownItemResponseDto[];
}

export class TripKbResponseDto {
  geoRule: string;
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
  startDate: string;
  destination: TripDestinationResponseDto;
  parsed: TripParsedResponseDto;
  prefs: TripPrefsResponseDto;
  days: TripDayResponseDto[];
  hotelPick: Record<string, number>;
  checklist: Record<string, boolean>;
  risks: TripRiskResponseDto[];
  budget: TripBudgetResponseDto;
  kb: TripKbResponseDto;
  @ApiPropertyOptional({ enum: TripStatus })
  status?: string;
  createdAt: string;
  updatedAt: string;
}

export class TripSummaryResponseDto {
  id: string;
  title: string;
  destinationCode: string;
  @ApiProperty({ enum: ['private', 'public'] })
  visibility: string;
  days: number;
  startDate: string;
  wedding: boolean;
  totalCny: number;
  createdAt: string;
}

export class PageInfoResponseDto {
  total: number;
  page: number;
  pageSize: number;
}

export class TripListResponseDto {
  list: TripSummaryResponseDto[];
  pageInfo: PageInfoResponseDto;
}

export class TripDeletedResponseDto {
  id: string;
}

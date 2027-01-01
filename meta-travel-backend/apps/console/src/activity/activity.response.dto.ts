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
  generationsToday: number;
  failedToday: number;
  destinations: number;
}

export class ConsoleTripSummaryResponseDto {
  id: string;
  title: string;
  destinationCode: string;
  days: number;
  startDate: string;
  wedding: boolean;
  totalCny: number;
  createdAt: string;
  userEmail: string;
}

export class ConsoleTripListResponseDto {
  list: ConsoleTripSummaryResponseDto[];
  pageInfo: PageInfoResponseDto;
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
  startTime: string;
  durationMin: number;
  transit: ConsoleTripTransitResponseDto;
  costCny: number;
  note: string;
  closedWeekday: number | null;
}

export class ConsoleTripDayResponseDto {
  index: number;
  city: string;
  title: string;
  dayStart: string;
  remind: string;
  planB: string;
  ceremony: boolean;
  items: ConsoleTripItemResponseDto[];
}

export class ConsoleTripParsedResponseDto {
  days: number;
  rawDays: number;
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
  dayIndex?: number;
  itemId?: string;
  params?: Record<string, string | number | string[]>;
}

export class ConsoleTripBudgetRowResponseDto {
  @ApiProperty({ enum: ['flight', 'lodging', 'tickets', 'food', 'transport', 'spare'] })
  key: string;
  amountCny: number;
}

export class ConsoleTripBudgetResponseDto {
  rows: ConsoleTripBudgetRowResponseDto[];
  totalCny: number;
}

export class ConsoleTripLabelValueResponseDto {
  label: string;
  value: string;
}

export class ConsoleTripHotelResponseDto {
  name: string;
  priceCny: number;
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
  weddingOnly?: boolean;
}

export class ConsoleTripCountdownItemResponseDto {
  text: string;
  weddingOnly?: boolean;
}

export class ConsoleTripCountdownGroupResponseDto {
  before: number;
  items: ConsoleTripCountdownItemResponseDto[];
}

export class ConsoleTripKbResponseDto {
  geoRule: string;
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
  userId: string;
  @ApiProperty({ type: String, nullable: true })
  tripId: string | null;
  query: string;
  provider: string;
  model: string;
  @ApiProperty({ enum: GenerationStatus })
  status: string;
  durationMs: number;
  @ApiProperty({ type: String, nullable: true })
  errorCode: string | null;
  createdAt: string;
}

export class ConsoleGenerationLogListResponseDto {
  list: ConsoleGenerationLogResponseDto[];
  pageInfo: PageInfoResponseDto;
}

export class ConsoleTripReportResponseDto {
  id: string;
  title: string;
  query: string;
  startDate: string;
  destinationCode: string;
  destinationName: string;
  wedding: boolean;
  prefs: ConsoleTripPrefsResponseDto;
  parsed: ConsoleTripParsedResponseDto;
  days: ConsoleTripDayResponseDto[];
  hotelPick: Record<string, number>;
  checklist: Record<string, boolean>;
  risks: ConsoleTripRiskResponseDto[];
  budget: ConsoleTripBudgetResponseDto;
  @ApiProperty({ enum: TripStatus })
  status: string;
  createdAt: string;
  updatedAt: string;
  user: ConsoleTripOwnerResponseDto;
  generationLogs: ConsoleGenerationLogResponseDto[];
  kb: ConsoleTripKbResponseDto | null;
}

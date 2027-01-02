import { ApiProperty } from '@nestjs/swagger';
import { IdDeletedResponseDto, PageInfoResponseDto } from '../common/response.dto';

export { IdDeletedResponseDto, PageInfoResponseDto };

export class DestinationBudgetBaseResponseDto {
  flight_cny: number;
  spare_cny: number;
}

export class DestinationLabelValueResponseDto {
  label: string;
  value: string;
}

export class DestinationHotelResponseDto {
  name: string;
  price_cny: number;
  dist: string;
  pros: string;
  cons: string;
  breakfast: string;
  checkin: string;
  deposit: string;
}

export class DestinationHotelGroupResponseDto {
  city: string;
  nights: number[];
  list: DestinationHotelResponseDto[];
}

export class DestinationPackingGroupResponseDto {
  code: string;
  label: string;
  items: string[];
  warn?: string;
  wedding_only?: boolean;
}

export class DestinationCountdownItemResponseDto {
  text: string;
  wedding_only?: boolean;
}

export class DestinationCountdownGroupResponseDto {
  before: number;
  items: DestinationCountdownItemResponseDto[];
}

export class DestinationEntityResponseDto {
  id: string;
  code: string;
  name: string;
  keywords: string[];
  iso2: string;
  continent_code: string;
  subregion_code: string;
  continent_name?: string;
  country_name?: string;
  geo_rule: string;
  rainy_months: number[];
  budget_base: DestinationBudgetBaseResponseDto;
  visa: DestinationLabelValueResponseDto[];
  landing: string[];
  tips: DestinationLabelValueResponseDto[];
  hotels: DestinationHotelGroupResponseDto[];
  packing: DestinationPackingGroupResponseDto[];
  countdown: DestinationCountdownGroupResponseDto[];
  @ApiProperty({ type: 'object', additionalProperties: true })
  source_meta: Record<string, { source: string; sourceUrl?: string; fetchedAt: string; note?: string }>;

  enabled: boolean;
  created_at: string;
  updated_at: string;
}

export class DestinationPageResponseDto {
  list: DestinationEntityResponseDto[];
  page_info: PageInfoResponseDto;
}

import { IdDeletedResponseDto, PageInfoResponseDto } from '../common/response.dto';

export { IdDeletedResponseDto, PageInfoResponseDto };

export class DestinationRegionGroupResponseDto {
  code: string;
  cities: string[];
}

export class DestinationBudgetBaseResponseDto {
  flightCny: number;
  spareCny: number;
}

export class DestinationLabelValueResponseDto {
  label: string;
  value: string;
}

export class DestinationHotelResponseDto {
  name: string;
  priceCny: number;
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
  weddingOnly?: boolean;
}

export class DestinationCountdownItemResponseDto {
  text: string;
  weddingOnly?: boolean;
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
  regionGroups: DestinationRegionGroupResponseDto[];
  geoRule: string;
  rainyMonths: number[];
  budgetBase: DestinationBudgetBaseResponseDto;
  visa: DestinationLabelValueResponseDto[];
  landing: string[];
  tips: DestinationLabelValueResponseDto[];
  hotels: DestinationHotelGroupResponseDto[];
  packing: DestinationPackingGroupResponseDto[];
  countdown: DestinationCountdownGroupResponseDto[];
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export class DestinationPageResponseDto {
  list: DestinationEntityResponseDto[];
  pageInfo: PageInfoResponseDto;
}

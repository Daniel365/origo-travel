export interface RegionGroup {
  code: string;
  cities: string[];
}

export interface LabelValue {
  label: string;
  value: string;
}

export interface BudgetBase {
  flightCny: number;
  spareCny: number;
}

export interface Hotel {
  name: string;
  priceCny: number;
  dist: string;
  pros: string;
  cons: string;
  breakfast: string;
  checkin: string;
  deposit: string;
}

export interface HotelGroup {
  city: string;
  nights: number[];
  list: Hotel[];
}

export interface PackingGroup {
  code: string;
  label: string;
  items: string[];
  warn?: string;
  weddingOnly?: boolean;
}

export interface CountdownItem {
  text: string;
  weddingOnly?: boolean;
}

export interface CountdownGroup {
  before: number;
  items: CountdownItem[];
}

export interface DestinationInput {
  code: string;
  name: string;
  keywords: string[];
  regionGroups: RegionGroup[];
  geoRule: string;
  rainyMonths: number[];
  budgetBase: BudgetBase;
  visa: LabelValue[];
  landing: string[];
  tips: LabelValue[];
  hotels: HotelGroup[];
  packing: PackingGroup[];
  countdown: CountdownGroup[];
  enabled: boolean;
}

export interface Destination extends DestinationInput {
  id: string;
  createdAt: string;
  updatedAt: string;
}

export interface LabelValue {
  label: string;
  value: string;
}

export interface BudgetBase {
  flight_cny: number;
  spare_cny: number;
}

export interface Hotel {
  name: string;
  price_cny: number;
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
  wedding_only?: boolean;
}

export interface CountdownItem {
  text: string;
  wedding_only?: boolean;
}

export interface CountdownGroup {
  before: number;
  items: CountdownItem[];
}

export interface DestinationInput {
  code: string;
  name: string;
  keywords: string[];
  iso2?: string;
  continent_code?: string;
  subregion_code?: string;
  geo_rule: string;
  rainy_months: number[];
  budget_base: BudgetBase;
  visa: LabelValue[];
  landing: string[];
  tips: LabelValue[];
  hotels: HotelGroup[];
  packing: PackingGroup[];
  countdown: CountdownGroup[];
  enabled: boolean;
}

export interface SourceMetaEntry {
  source: string;
  source_url?: string;
  fetchedAt: string;
  note?: string;
}

export interface Destination extends DestinationInput {
  id: string;
  created_at: string;
  updated_at: string;
  source_meta?: Record<string, SourceMetaEntry>;
  continent_name?: string;
}

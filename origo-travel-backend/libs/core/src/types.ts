import { Group, ItemType, Level, Pace, RiskCode, RiskLevel, TransitMode } from './enums';

export interface Transit {
  mode: TransitMode;
  minutes: number;
}

export interface TripItem {
  id: string;
  type: ItemType;
  title: string;
  startTime: string;
  durationMin: number;
  transit: Transit;
  costCny: number;
  note: string;
  closedWeekday: number | null;
}

export interface TripDay {
  index: number;
  city: string;
  title: string;
  dayStart: string;
  remind: string;
  planB: string;
  ceremony: boolean;
  items: TripItem[];
}

export interface Parsed {
  days: number;
  rawDays: number;
  wedding: boolean;
  cities: string[];
}

export interface Prefs {
  group: Group;
  pace: Pace;
  level: Level;
  /** 后台可配置的出行兴趣 code 多选；空数组表示不限 */
  interests?: string[];
}

export type RiskParams = Record<string, string | number | string[]>;

export interface Risk {
  level: RiskLevel;
  code: RiskCode;
  dayIndex?: number;
  itemId?: string;
  params?: RiskParams;
}

export type BudgetKey = 'flight' | 'lodging' | 'tickets' | 'food' | 'transport' | 'spare';

export interface BudgetRow {
  key: BudgetKey;
  amountCny: number;
}

export interface Budget {
  rows: BudgetRow[];
  totalCny: number;
}

export interface RegionGroup {
  code: string;
  cities: string[];
}

export interface BudgetBase {
  flightCny: number;
  spareCny: number;
}

export interface LabelValue {
  label: string;
  value: string;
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

export interface DestinationKb {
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

export type HotelPick = Record<string, number>;

export interface DayOrdering {
  item_ids: string[];
}

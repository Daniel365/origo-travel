import { Group, ItemType, Level, OptimizeAction, TransitMode } from '../enums';
import {
  Budget,
  BudgetRow,
  DayOrdering,
  DestinationKb,
  HotelGroup,
  HotelPick,
  Parsed,
  Prefs,
  Risk,
  TripDay,
  TripItem,
} from '../types';

export const DAY_MINUTES = 24 * 60;
export const OVERTIME_LIMIT_MIN = 23 * 60;
export const FOOD_DAILY_CNY = 80;
export const TRANSIT_CNY_PER_MIN = 1.2;

export const ROOM_SHARE: Record<Group, number> = {
  [Group.solo]: 1,
  [Group.couple]: 2,
  [Group.family]: 3,
};

export const PAID_TRANSIT_MODES: TransitMode[] = [
  TransitMode.grab,
  TransitMode.taxi,
  TransitMode.car,
];
export const TICKET_TYPES: ItemType[] = [ItemType.sight, ItemType.lodging, ItemType.ceremony];

export type BudgetKb = Pick<DestinationKb, 'budgetBase' | 'hotels'>;
export type RiskKb = Pick<DestinationKb, 'regionGroups' | 'rainyMonths'>;

export interface OptimizeResult {
  days: TripDay[];
  prefs: Prefs;
  hotelPick: HotelPick;
}

export abstract class BaseItineraryEngine {
  abstract recalcDay({ day }: { day: TripDay }): TripDay;

  abstract computeRisks({
    parsed,
    startDate,
    days,
    kb,
  }: {
    parsed: Parsed;
    startDate: string;
    days: TripDay[];
    kb: RiskKb;
  }): Risk[];

  abstract computeBudget({
    days,
    prefs,
    kb,
    hotelPick,
  }: {
    days: TripDay[];
    prefs: Prefs;
    kb: BudgetKb;
    hotelPick: HotelPick;
  }): Budget;

  abstract defaultHotelPick({ hotels, level }: { hotels: HotelGroup[]; level: Level }): HotelPick;

  abstract optimize({
    action,
    days,
    prefs,
    hotels,
    hotelPick,
  }: {
    action: OptimizeAction;
    days: TripDay[];
    prefs: Prefs;
    hotels: HotelGroup[];
    hotelPick: HotelPick;
  }): OptimizeResult;

  abstract applyOrdering({
    days,
    ordering,
  }: {
    days: TripDay[];
    ordering: DayOrdering[];
  }): TripDay[];

  parseTime({ time }: { time: string }): number {
    const [h, m] = time.split(':');
    return Number(h) * 60 + Number(m);
  }

  formatTime({ minutes }: { minutes: number }): string {
    const wrapped = ((minutes % DAY_MINUTES) + DAY_MINUTES) % DAY_MINUTES;
    const h = Math.floor(wrapped / 60);
    const m = wrapped % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  /** Unwrapped start minutes of every item (may exceed 1440). */
  computeStarts({ day }: { day: TripDay }): number[] {
    const starts: number[] = [];
    let cursor = this.parseTime({ time: day.dayStart });
    day.items.forEach((item) => {
      starts.push(cursor);
      cursor = cursor + item.durationMin + item.transit.minutes;
    });
    return starts;
  }

  /** UTC weekday (0=Sunday) of startDate + offset days. */
  weekdayOf({ startDate, offset }: { startDate: string; offset: number }): number {
    const [y, m, d] = startDate.split('-').map((part) => Number(part));
    return new Date(Date.UTC(y, m - 1, d + offset)).getUTCDay();
  }

  monthOf({ startDate }: { startDate: string }): number {
    return Number(startDate.split('-')[1]);
  }

  nightsUsed({ group, dayCount }: { group: HotelGroup; dayCount: number }): number {
    return group.nights.filter((n) => n <= dayCount - 1).length;
  }

  cloneItem({ item }: { item: TripItem }): TripItem {
    return {
      id: item.id,
      type: item.type,
      title: item.title,
      startTime: item.startTime,
      durationMin: item.durationMin,
      transit: { mode: item.transit.mode, minutes: item.transit.minutes },
      costCny: item.costCny,
      note: item.note,
      closedWeekday: item.closedWeekday,
    };
  }

  cloneDay({ day, items }: { day: TripDay; items?: TripItem[] }): TripDay {
    let nextItems = items;
    if (!nextItems) {
      nextItems = day.items.map((item) => this.cloneItem({ item }));
    }
    return {
      index: day.index,
      city: day.city,
      title: day.title,
      dayStart: day.dayStart,
      remind: day.remind,
      planB: day.planB,
      ceremony: day.ceremony,
      items: nextItems,
    };
  }

  buildRows({ rows }: { rows: BudgetRow[] }): Budget {
    const totalCny = rows.reduce((sum, row) => sum + row.amountCny, 0);
    return { rows, totalCny };
  }
}

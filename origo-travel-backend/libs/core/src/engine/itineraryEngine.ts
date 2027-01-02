import { ItemType, Level, OptimizeAction, Pace, RiskCode, RiskLevel } from '../enums';
import { CodedError, ErrorCode } from '../errorCodes';
import {
  Budget,
  DayOrdering,
  HotelGroup,
  HotelPick,
  Parsed,
  Prefs,
  Risk,
  TripDay,
  TripItem,
} from '../types';
import {
  BaseItineraryEngine,
  BudgetKb,
  FOOD_DAILY_CNY,
  OVERTIME_LIMIT_MIN,
  OptimizeResult,
  PAID_TRANSIT_MODES,
  ROOM_SHARE,
  RiskKb,
  TICKET_TYPES,
  TRANSIT_CNY_PER_MIN,
} from './baseItineraryEngine';

export class ItineraryEngine extends BaseItineraryEngine {
  recalcDay({ day }: { day: TripDay }): TripDay {
    const starts = this.computeStarts({ day });
    const items = day.items.map((item, i) => {
      const next = this.cloneItem({ item });
      next.startTime = this.formatTime({ minutes: starts[i] });
      return next;
    });
    return this.cloneDay({ day, items });
  }

  recalcDays({ days }: { days: TripDay[] }): TripDay[] {
    return days.map((day) => this.recalcDay({ day }));
  }

  computeRisks({
    parsed,
    startDate,
    days,
    kb,
  }: {
    parsed: Parsed;
    startDate: string;
    days: TripDay[];
    kb: RiskKb;
  }): Risk[] {
    const risks: Risk[] = [];
    const hitGroups = kb.regionGroups
      .filter((group) => group.cities.some((city) => parsed.cities.includes(city)))
      .map((group) => group.code);
    if (hitGroups.length >= 2) {
      risks.push({
        level: RiskLevel.error,
        code: RiskCode.GEO_MIXED_REGIONS,
        params: { groups: hitGroups },
      });
    }
    if (parsed.rawDays !== parsed.days) {
      risks.push({
        level: RiskLevel.warn,
        code: RiskCode.DAYS_CLAMPED,
        params: { rawDays: parsed.rawDays, days: parsed.days },
      });
    }
    const month = this.monthOf({ startDate });
    if (kb.rainyMonths.includes(month)) {
      risks.push({ level: RiskLevel.warn, code: RiskCode.RAINY_SEASON, params: { month } });
    }
    days.forEach((day) => {
      const weekday = this.weekdayOf({ startDate, offset: day.index });
      const starts = this.computeStarts({ day });
      day.items.forEach((item, i) => {
        if (item.closedWeekday !== null && item.closedWeekday === weekday) {
          risks.push({
            level: RiskLevel.error,
            code: RiskCode.CLOSED_ON_WEEKDAY,
            dayIndex: day.index,
            itemId: item.id,
            params: { weekday },
          });
        }
        if (starts[i] + item.durationMin > OVERTIME_LIMIT_MIN) {
          risks.push({
            level: RiskLevel.error,
            code: RiskCode.OVERTIME,
            dayIndex: day.index,
            itemId: item.id,
          });
        }
      });
    });
    return risks;
  }

  computeBudget({
    days,
    prefs,
    kb,
    hotelPick,
  }: {
    days: TripDay[];
    prefs: Prefs;
    kb: BudgetKb;
    hotelPick: HotelPick;
  }): Budget {
    const dayCount = days.length;
    const share = ROOM_SHARE[prefs.group];
    let lodging = 0;
    kb.hotels.forEach((group) => {
      const nights = this.nightsUsed({ group, dayCount });
      const hotel = this.pickedHotel({ group, hotelPick });
      if (nights > 0 && hotel) {
        lodging += Math.round((hotel.priceCny * nights) / share);
      }
    });
    const items: TripItem[] = [];
    const legs: TripItem[] = [];
    days.forEach((day) => {
      items.push(...day.items);
      // transit leads to the next item, so the last item of a day has none to bill
      legs.push(...day.items.slice(0, -1));
    });
    let tickets = 0;
    let food = dayCount * FOOD_DAILY_CNY;
    let transport = 0;
    items.forEach((item) => {
      if (TICKET_TYPES.includes(item.type)) {
        tickets += item.costCny;
      }
      if (item.type === ItemType.food) {
        food += item.costCny;
      }
      if (item.type === ItemType.transport) {
        transport += item.costCny;
      }
    });
    legs.forEach((item) => {
      if (PAID_TRANSIT_MODES.includes(item.transit.mode)) {
        transport += Math.round(item.transit.minutes * TRANSIT_CNY_PER_MIN);
      }
    });
    return this.buildRows({
      rows: [
        { key: 'flight', amountCny: kb.budgetBase.flightCny },
        { key: 'lodging', amountCny: lodging },
        { key: 'tickets', amountCny: tickets },
        { key: 'food', amountCny: food },
        { key: 'transport', amountCny: transport },
        { key: 'spare', amountCny: kb.budgetBase.spareCny },
      ],
    });
  }

  pickedHotel({ group, hotelPick }: { group: HotelGroup; hotelPick: HotelPick }) {
    let index = hotelPick[group.city];
    if (index === undefined || index === null || !group.list[index]) {
      index = 0;
    }
    return group.list[index];
  }

  defaultHotelPick({ hotels, level }: { hotels: HotelGroup[]; level: Level }): HotelPick {
    const pick: HotelPick = {};
    hotels.forEach((group) => {
      pick[group.city] = this.indexForLevel({ group, level });
    });
    return pick;
  }

  indexForLevel({ group, level }: { group: HotelGroup; level: Level }): number {
    if (level === Level.mid || group.list.length === 0) {
      return 0;
    }
    let best = 0;
    group.list.forEach((hotel, i) => {
      const bestPrice = group.list[best].priceCny;
      if (level === Level.low && hotel.priceCny < bestPrice) {
        best = i;
      }
      if (level === Level.high && hotel.priceCny > bestPrice) {
        best = i;
      }
    });
    return best;
  }

  optimize({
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
  }): OptimizeResult {
    const nextPrefs: Prefs = {
      group: prefs.group,
      pace: prefs.pace,
      level: prefs.level,
      interests: prefs.interests,
    };
    switch (action) {
      case OptimizeAction.slowDown:
        nextPrefs.pace = Pace.slow;
        return {
          days: days.map((day) => this.slowDownDay({ day })),
          prefs: nextPrefs,
          hotelPick: this.copyPick({ hotelPick }),
        };
      case OptimizeAction.saveMoney:
        nextPrefs.level = Level.low;
        return {
          days: this.recalcDays({ days }),
          prefs: nextPrefs,
          hotelPick: this.defaultHotelPick({ hotels, level: Level.low }),
        };
      case OptimizeAction.comfort:
        nextPrefs.level = Level.high;
        return {
          days: this.recalcDays({ days }),
          prefs: nextPrefs,
          hotelPick: this.defaultHotelPick({ hotels, level: Level.high }),
        };
      default:
        throw new CodedError({ code: ErrorCode.COMMON_VALIDATION_FAILED });
    }
  }

  slowDownDay({ day }: { day: TripDay }): TripDay {
    const sights = day.items.filter((item) => item.type === ItemType.sight);
    if (day.items.length < 4 || sights.length < 2) {
      return this.recalcDay({ day });
    }
    const lastSightId = sights[sights.length - 1].id;
    const items = day.items
      .filter((item) => item.id !== lastSightId)
      .map((item) => this.cloneItem({ item }));
    return this.recalcDay({ day: this.cloneDay({ day, items }) });
  }

  copyPick({ hotelPick }: { hotelPick: HotelPick }): HotelPick {
    const copy: HotelPick = {};
    Object.keys(hotelPick).forEach((city) => {
      copy[city] = hotelPick[city];
    });
    return copy;
  }

  applyOrdering({ days, ordering }: { days: TripDay[]; ordering: DayOrdering[] }): TripDay[] {
    if (ordering.length !== days.length) {
      throw new CodedError({
        code: ErrorCode.COMMON_VALIDATION_FAILED,
        data: { errors: [{ field: 'days', rule: 'arrayLength' }] },
      });
    }
    const byId = new Map<string, TripItem>();
    days.forEach((day) => day.items.forEach((item) => byId.set(item.id, item)));
    const used = new Set<string>();
    return days.map((day, dayIndex) => {
      const ids = ordering[dayIndex].item_ids;
      if (ids.length === 0) {
        throw new CodedError({ code: ErrorCode.TRIP_DAY_EMPTY, data: { dayIndex } });
      }
      const items = ids.map((id) => {
        const item = byId.get(id);
        if (!item || used.has(id)) {
          throw new CodedError({ code: ErrorCode.TRIP_ITEM_NOT_FOUND, data: { itemId: id } });
        }
        used.add(id);
        return this.cloneItem({ item });
      });
      return this.recalcDay({ day: this.cloneDay({ day, items }) });
    });
  }
}

import { ItemType, Parsed, TransitMode, TripDay, TripItem } from '@travel/core';

export interface AgentPlan {
  title: string;
  parsed: Parsed;
  days: TripDay[];
  provider: string;
  model: string;
}

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const ITEM_TYPES = Object.values(ItemType) as string[];
const TRANSIT_MODES = Object.values(TransitMode) as string[];

type Bag = Record<string, unknown>;

/** Strict shape check of the agent /plan/generate data payload. Returns null when invalid. */
export class AgentPlanValidator {
  isBag(value: unknown): value is Bag {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
  }

  isInt(value: unknown, min?: number): value is number {
    if (typeof value !== 'number' || !Number.isInteger(value)) {
      return false;
    }
    return min === undefined || value >= min;
  }

  isString(value: unknown): value is string {
    return typeof value === 'string';
  }

  validate({ data }: { data: unknown }): AgentPlan | null {
    if (!this.isBag(data)) {
      return null;
    }
    const parsed = this.parsed({ value: data.parsed });
    if (!parsed || !this.isString(data.title) || !Array.isArray(data.days)) {
      return null;
    }
    if (data.days.length === 0) {
      return null;
    }
    const days: TripDay[] = [];
    for (const raw of data.days as unknown[]) {
      const day = this.day({ value: raw });
      if (!day) {
        return null;
      }
      days.push(day);
    }
    let provider = '';
    if (this.isString(data.provider)) {
      provider = data.provider;
    }
    let model = '';
    if (this.isString(data.model)) {
      model = data.model;
    }
    return { title: data.title, parsed, days, provider, model };
  }

  parsed({ value }: { value: unknown }): Parsed | null {
    if (!this.isBag(value)) {
      return null;
    }
    if (!this.isInt(value.days, 1) || !this.isInt(value.rawDays, 0)) {
      return null;
    }
    if (typeof value.wedding !== 'boolean' || !Array.isArray(value.cities)) {
      return null;
    }
    const cities = value.cities as unknown[];
    if (!cities.every((c) => this.isString(c))) {
      return null;
    }
    return {
      days: value.days,
      rawDays: value.rawDays,
      wedding: value.wedding,
      cities,
    };
  }

  day({ value }: { value: unknown }): TripDay | null {
    if (!this.isBag(value)) {
      return null;
    }
    const strings = ['city', 'title', 'dayStart', 'remind', 'planB'];
    if (!strings.every((key) => this.isString(value[key]))) {
      return null;
    }
    if (!HHMM.test(value.dayStart as string) || !this.isInt(value.index, 0)) {
      return null;
    }
    if (typeof value.ceremony !== 'boolean' || !Array.isArray(value.items)) {
      return null;
    }
    const items: TripItem[] = [];
    for (const raw of value.items as unknown[]) {
      const item = this.item({ value: raw });
      if (!item) {
        return null;
      }
      items.push(item);
    }
    if (items.length === 0) {
      return null;
    }
    return {
      index: value.index,
      city: value.city as string,
      title: value.title as string,
      dayStart: value.dayStart as string,
      remind: value.remind as string,
      planB: value.planB as string,
      ceremony: value.ceremony,
      items,
    };
  }

  item({ value }: { value: unknown }): TripItem | null {
    if (!this.isBag(value) || !this.isBag(value.transit)) {
      return null;
    }
    const transit = value.transit;
    const strings = ['id', 'title', 'startTime', 'note'];
    if (!strings.every((key) => this.isString(value[key]))) {
      return null;
    }
    if (
      !ITEM_TYPES.includes(value.type as string) ||
      !TRANSIT_MODES.includes(transit.mode as string)
    ) {
      return null;
    }
    if (!HHMM.test(value.startTime as string)) {
      return null;
    }
    const ints = [value.durationMin, value.costCny, transit.minutes];
    if (!ints.every((n) => this.isInt(n, 0))) {
      return null;
    }
    let closedWeekday: number | null = null;
    if (value.closedWeekday !== null && value.closedWeekday !== undefined) {
      if (!this.isInt(value.closedWeekday, 0) || value.closedWeekday > 6) {
        return null;
      }
      closedWeekday = value.closedWeekday;
    }
    return {
      id: value.id as string,
      type: value.type as ItemType,
      title: value.title as string,
      startTime: value.startTime as string,
      durationMin: value.durationMin as number,
      transit: { mode: transit.mode as TransitMode, minutes: transit.minutes as number },
      costCny: value.costCny as number,
      note: value.note as string,
      closedWeekday,
    };
  }
}

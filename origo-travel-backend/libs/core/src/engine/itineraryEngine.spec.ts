import {
  Group,
  ItemType,
  Level,
  OptimizeAction,
  Pace,
  RiskCode,
  RiskLevel,
  TransitMode,
} from '../enums';
import { CodedError, ErrorCode } from '../errorCodes';
import { BudgetKb, RiskKb } from './baseItineraryEngine';
import { ItineraryEngine } from './itineraryEngine';
import { HotelGroup, Parsed, Prefs, TripDay, TripItem } from '../types';

const engine = new ItineraryEngine();

function item({
  id,
  type,
  durationMin,
  mode,
  minutes,
  costCny,
  closedWeekday = null,
}: {
  id: string;
  type: ItemType;
  durationMin: number;
  mode: TransitMode;
  minutes: number;
  costCny: number;
  closedWeekday?: number | null;
}): TripItem {
  return {
    id,
    type,
    title: id,
    startTime: '00:00',
    durationMin,
    transit: { mode, minutes },
    costCny,
    note: '',
    closedWeekday,
  };
}

function day({
  index,
  city,
  dayStart,
  items,
}: {
  index: number;
  city: string;
  dayStart: string;
  items: TripItem[];
}): TripDay {
  return {
    index,
    city,
    title: `day${index}`,
    dayStart,
    remind: '',
    planB: '',
    ceremony: false,
    items,
  };
}

/** Small Malaysia-like fixture: 3 days, couple, mid level. */
function buildDays(): TripDay[] {
  return [
    day({
      index: 0,
      city: 'KL',
      dayStart: '08:00',
      items: [
        item({
          id: 'a1',
          type: ItemType.transport,
          durationMin: 60,
          mode: TransitMode.grab,
          minutes: 30,
          costCny: 50,
        }),
        item({
          id: 'a2',
          type: ItemType.sight,
          durationMin: 120,
          mode: TransitMode.walk,
          minutes: 10,
          costCny: 100,
          closedWeekday: 1,
        }),
        item({
          id: 'a3',
          type: ItemType.food,
          durationMin: 60,
          mode: TransitMode.taxi,
          minutes: 15,
          costCny: 70,
        }),
        item({
          id: 'a4',
          type: ItemType.sight,
          durationMin: 90,
          mode: TransitMode.none,
          minutes: 0,
          costCny: 40,
        }),
      ],
    }),
    day({
      index: 1,
      city: 'KL',
      dayStart: '09:00',
      items: [
        item({
          id: 'b1',
          type: ItemType.sight,
          durationMin: 180,
          mode: TransitMode.car,
          minutes: 20,
          costCny: 200,
          closedWeekday: 0,
        }),
        item({
          id: 'b2',
          type: ItemType.food,
          durationMin: 60,
          mode: TransitMode.none,
          minutes: 0,
          costCny: 90,
        }),
      ],
    }),
    day({
      index: 2,
      city: 'KL',
      dayStart: '10:00',
      items: [
        item({
          id: 'c1',
          type: ItemType.lodging,
          durationMin: 30,
          mode: TransitMode.walk,
          minutes: 5,
          costCny: 0,
        }),
        item({
          id: 'c2',
          type: ItemType.ceremony,
          durationMin: 60,
          mode: TransitMode.none,
          minutes: 0,
          costCny: 300,
        }),
      ],
    }),
  ];
}

function hotel({ name, priceCny }: { name: string; priceCny: number }) {
  return { name, priceCny, dist: '', pros: '', cons: '', breakfast: '', checkin: '', deposit: '' };
}

const hotels: HotelGroup[] = [
  {
    city: 'KL',
    nights: [1, 2],
    list: [
      hotel({ name: 'A', priceCny: 600 }),
      hotel({ name: 'B', priceCny: 400 }),
      hotel({ name: 'C', priceCny: 900 }),
    ],
  },
  {
    city: 'Semporna',
    nights: [3, 4, 5],
    list: [hotel({ name: 'D', priceCny: 1200 }), hotel({ name: 'E', priceCny: 800 })],
  },
];

const budgetKb: BudgetKb = { budgetBase: { flightCny: 3200, spareCny: 1000 }, hotels };
const riskKb: RiskKb = {
  regionGroups: [
    { code: 'west', cities: ['KL', 'Malacca'] },
    { code: 'east', cities: ['Semporna', 'Kota Kinabalu'] },
  ],
  rainyMonths: [4, 5, 10, 11],
};
const prefs: Prefs = { group: Group.couple, pace: Pace.normal, level: Level.mid };
const parsed: Parsed = { days: 3, rawDays: 3, wedding: true, cities: ['KL'] };

function times({ d }: { d: TripDay }): string[] {
  return d.items.map((i) => i.startTime);
}

function codes({ fn }: { fn: () => unknown }): string {
  try {
    fn();
  } catch (err) {
    if (err instanceof CodedError) {
      return err.code;
    }
    throw err;
  }
  return 'NO_ERROR';
}

describe('ItineraryEngine', () => {
  it('recalculates start times from dayStart, duration and transit', () => {
    const d = engine.recalcDay({ day: buildDays()[0] });
    expect(times({ d })).toEqual(['08:00', '09:30', '11:40', '12:55']);
  });

  it('flags mixed regions, clamped days, rainy month, closed weekday and overtime', () => {
    const days = buildDays();
    days[1].dayStart = '22:00';
    // 2026-11-02 is a Monday, so item a2 (closedWeekday 1) is closed on day 1
    const risks = engine.computeRisks({
      parsed: { ...parsed, rawDays: 9, cities: ['KL', 'Semporna'] },
      startDate: '2026-11-02',
      days,
      kb: riskKb,
    });
    expect(risks.map((r) => r.code)).toEqual([
      RiskCode.GEO_MIXED_REGIONS,
      RiskCode.DAYS_CLAMPED,
      RiskCode.RAINY_SEASON,
      RiskCode.CLOSED_ON_WEEKDAY,
      RiskCode.OVERTIME,
      RiskCode.OVERTIME,
    ]);
    expect(risks[3]).toMatchObject({ level: RiskLevel.error, dayIndex: 0, itemId: 'a2' });
  });

  it('computes a per-person budget and ignores the last leg of each day', () => {
    const days = buildDays();
    const budget = engine.computeBudget({ days, prefs, kb: budgetKb, hotelPick: { KL: 0 } });
    const amount = Object.fromEntries(budget.rows.map((r) => [r.key, r.amountCny]));
    // lodging: 600 * 2 nights / 2 people; transport: a1 ticket 50 + grab 36 + taxi 18 + car 24
    expect(amount).toEqual({
      flight: 3200,
      lodging: 600,
      tickets: 640,
      food: 400,
      transport: 128,
      spare: 1000,
    });
    expect(budget.totalCny).toBe(5968);

    days[1].items[1].transit = { mode: TransitMode.taxi, minutes: 60 };
    const after = engine.computeBudget({ days, prefs, kb: budgetKb, hotelPick: { KL: 0 } });
    expect(after.totalCny).toBe(budget.totalCny);
  });

  it('picks hotels by budget level', () => {
    expect(engine.defaultHotelPick({ hotels, level: Level.mid })).toEqual({ KL: 0, Semporna: 0 });
    expect(engine.defaultHotelPick({ hotels, level: Level.low })).toEqual({ KL: 1, Semporna: 1 });
    expect(engine.defaultHotelPick({ hotels, level: Level.high })).toEqual({ KL: 2, Semporna: 0 });
  });

  it('slows down by dropping the last sight of busy days and records the pace', () => {
    const result = engine.optimize({
      action: OptimizeAction.slowDown,
      days: buildDays(),
      prefs,
      hotels,
      hotelPick: {},
    });
    expect(result.days[0].items.map((i) => i.id)).toEqual(['a1', 'a2', 'a3']);
    expect(result.days[1].items).toHaveLength(2);
    expect(result.prefs.pace).toBe(Pace.slow);
  });

  it('applies a new ordering across days, including deletions', () => {
    const next = engine.applyOrdering({
      days: buildDays(),
      ordering: [{ item_ids: ['a2', 'b2'] }, { item_ids: ['b1', 'a1'] }, { item_ids: ['c1'] }],
    });
    expect(next[0].items.map((i) => i.id)).toEqual(['a2', 'b2']);
    expect(times({ d: next[0] })).toEqual(['08:00', '10:10']);
    expect(next[2].items).toHaveLength(1);
  });

  it('rejects empty days, duplicated or unknown items', () => {
    const run = (ordering: string[][]) => () =>
      engine.applyOrdering({
        days: buildDays(),
        ordering: ordering.map((itemIds) => ({ item_ids: itemIds })),
      });
    expect(codes({ fn: run([['a1'], [], ['c1']]) })).toBe(ErrorCode.TRIP_DAY_EMPTY);
    expect(codes({ fn: run([['a1'], ['a1'], ['c1']]) })).toBe(ErrorCode.TRIP_ITEM_NOT_FOUND);
    expect(codes({ fn: run([['zz'], ['b1'], ['c1']]) })).toBe(ErrorCode.TRIP_ITEM_NOT_FOUND);
    expect(codes({ fn: run([['a1'], ['b1']]) })).toBe(ErrorCode.COMMON_VALIDATION_FAILED);
  });
});

import {
  BaseItineraryEngine,
  Budget,
  CountdownGroup,
  HotelGroup,
  HotelPick,
  LabelValue,
  PackingGroup,
  Parsed,
  Prefs,
  Risk,
  TripDay,
  camelToSnakeDeep,
  SnakeKeys,
} from '@travel/core';
import { Destination, Trip } from '@travel/middleground';

export interface TripKbView {
  geo_rule: string;
  visa: LabelValue[];
  landing: string[];
  tips: LabelValue[];
  hotels: SnakeKeys<HotelGroup & { nightsUsed: number }>[];
  packing: SnakeKeys<PackingGroup>[];
  countdown: SnakeKeys<CountdownGroup>[];
}

export interface TripView {
  id: string;
  title: string;
  query: string;
  /** private 仅本人；public 圈友可只读查看 */
  visibility: 'private' | 'public';
  /** 当前查看者是否本人；非本人（仅公开行程）时为 false，前端据此进入只读态 */
  mine: boolean;
  start_date: string;
  destination: { code: string; name: string };
  parsed: SnakeKeys<Parsed>;
  prefs: Prefs;
  days: SnakeKeys<TripDay>[];
  hotel_pick: HotelPick;
  checklist: Record<string, boolean>;
  risks: SnakeKeys<Risk>[];
  budget: SnakeKeys<Budget>;
  kb: TripKbView;
  created_at: string;
  updated_at: string;
}

export interface TripSummaryView {
  id: string;
  title: string;
  destination_code: string;
  visibility: 'private' | 'public';
  days: number;
  start_date: string;
  wedding: boolean;
  total_cny: number;
  created_at: string;
}

export class TripViews {
  /** `destination` may be null when the console deleted it after the trip was generated. */
  static detail({
    trip,
    destination,
    engine,
    viewerId,
  }: {
    trip: Trip;
    destination: Destination | null;
    engine: BaseItineraryEngine;
    viewerId?: string;
  }): TripView {
    const mine = !viewerId || viewerId === trip.user_id;
    return camelToSnakeDeep({
      id: trip.id,
      title: trip.title,
      query: trip.query,
      visibility: trip.visibility ?? 'private',
      mine,
      start_date: trip.start_date,
      destination: { code: trip.destination_code, name: destination?.name || trip.destination_code },
      parsed: trip.parsed,
      prefs: trip.prefs,
      days: trip.days,
      hotel_pick: trip.hotel_pick,
      // 圈友只读查看时不暴露作者的出行清单勾选状态
      checklist: mine ? trip.checklist : {},
      risks: trip.risks,
      budget: trip.budget,
      kb: TripViews.kb({ trip, destination, engine }),
      created_at: trip.created_at.toISOString(),
      updated_at: trip.updated_at.toISOString(),
    });
  }

  static summary({ trip }: { trip: Trip }): TripSummaryView {
    return {
      id: trip.id,
      title: trip.title,
      destination_code: trip.destination_code,
      visibility: trip.visibility ?? 'private',
      days: trip.days.length,
      start_date: trip.start_date,
      wedding: trip.wedding,
      total_cny: trip.budget.totalCny,
      created_at: trip.created_at.toISOString(),
    };
  }

  /** Destination knowledge filtered to what this trip needs (nights used, wedding-only items). */
  private static kb({
    trip,
    destination,
    engine,
  }: {
    trip: Trip;
    destination: Destination | null;
    engine: BaseItineraryEngine;
  }): TripKbView {
    if (!destination) {
      return {
        geo_rule: '',
        visa: [],
        landing: [],
        tips: [],
        hotels: [],
        packing: [],
        countdown: [],
      };
    }
    const dayCount = trip.days.length;
    const forTrip = (item: { weddingOnly?: boolean }) => trip.wedding || !item.weddingOnly;
    return camelToSnakeDeep({
      geo_rule: destination.geo_rule,
      visa: destination.visa,
      landing: destination.landing,
      tips: destination.tips,
      hotels: destination.hotels
        .map((group) => ({ ...group, nightsUsed: engine.nightsUsed({ group, dayCount }) }))
        .filter((group) => group.nightsUsed > 0),
      packing: destination.packing.filter(forTrip),
      countdown: destination.countdown
        .map((group) => ({ before: group.before, items: group.items.filter(forTrip) }))
        .filter((group) => group.items.length > 0),
    });
  }
}

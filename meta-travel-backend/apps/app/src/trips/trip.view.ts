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
} from '@travel/core';
import { Destination, Trip } from '@travel/middleground';

export interface TripKbView {
  geoRule: string;
  visa: LabelValue[];
  landing: string[];
  tips: LabelValue[];
  hotels: (HotelGroup & { nightsUsed: number })[];
  packing: PackingGroup[];
  countdown: CountdownGroup[];
}

export interface TripView {
  id: string;
  title: string;
  query: string;
  /** private 仅本人；public 圈友可只读查看 */
  visibility: 'private' | 'public';
  /** 当前查看者是否本人；非本人（仅公开行程）时为 false，前端据此进入只读态 */
  mine: boolean;
  startDate: string;
  destination: { code: string; name: string };
  parsed: Parsed;
  prefs: Prefs;
  days: TripDay[];
  hotelPick: HotelPick;
  checklist: Record<string, boolean>;
  risks: Risk[];
  budget: Budget;
  kb: TripKbView;
  createdAt: string;
  updatedAt: string;
}

export interface TripSummaryView {
  id: string;
  title: string;
  destinationCode: string;
  visibility: 'private' | 'public';
  days: number;
  startDate: string;
  wedding: boolean;
  totalCny: number;
  createdAt: string;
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
    const mine = !viewerId || viewerId === trip.userId;
    return {
      id: trip.id,
      title: trip.title,
      query: trip.query,
      visibility: trip.visibility ?? 'private',
      mine,
      startDate: trip.startDate,
      destination: { code: trip.destinationCode, name: destination?.name || trip.destinationCode },
      parsed: trip.parsed,
      prefs: trip.prefs,
      days: trip.days,
      hotelPick: trip.hotelPick,
      // 圈友只读查看时不暴露作者的出行清单勾选状态
      checklist: mine ? trip.checklist : {},
      risks: trip.risks,
      budget: trip.budget,
      kb: TripViews.kb({ trip, destination, engine }),
      createdAt: trip.createdAt.toISOString(),
      updatedAt: trip.updatedAt.toISOString(),
    };
  }

  static summary({ trip }: { trip: Trip }): TripSummaryView {
    return {
      id: trip.id,
      title: trip.title,
      destinationCode: trip.destinationCode,
      visibility: trip.visibility ?? 'private',
      days: trip.days.length,
      startDate: trip.startDate,
      wedding: trip.wedding,
      totalCny: trip.budget.totalCny,
      createdAt: trip.createdAt.toISOString(),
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
        geoRule: '',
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
    return {
      geoRule: destination.geoRule,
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
    };
  }
}

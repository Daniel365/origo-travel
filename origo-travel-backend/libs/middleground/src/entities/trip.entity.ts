import { Budget, HotelPick, Parsed, Prefs, Risk, TripDay } from '@travel/core';
import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from './baseEntity';
import { DbNameEnum } from './dbName';

export enum TripStatus {
  active = 'active',
}

/** 行程可见性：private 仅本人；public 圈友可从公开帖子进入只读查看 */
export enum TripVisibility {
  private = 'private',
  public = 'public',
}

@Entity({ name: DbNameEnum.tripItinerary })
export class Trip extends BaseEntity {
  @Index()
  @Column({ type: 'uuid', nullable: true })
  user_id: string | null;

  @Index()
  @Column({ type: 'uuid', nullable: true })
  guest_id: string | null;

  @Column({ type: 'varchar', length: 64 })
  destination_code: string;

  @Column({ type: 'varchar', length: 255 })
  title: string;

  @Column({ type: 'varchar', length: 255 })
  query: string;

  @Column({ type: 'varchar', length: 10 })
  start_date: string;

  @Column({ type: 'boolean', default: false })
  wedding: boolean;

  @Column({ type: 'jsonb' })
  prefs: Prefs;

  @Column({ type: 'jsonb' })
  parsed: Parsed;

  @Column({ type: 'jsonb' })
  days: TripDay[];

  @Column({ type: 'jsonb', default: () => "'{}'" })
  hotel_pick: HotelPick;

  @Column({ type: 'jsonb', default: () => "'{}'" })
  checklist: Record<string, boolean>;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  risks: Risk[];

  @Column({ type: 'jsonb' })
  budget: Budget;

  @Column({ type: 'varchar', length: 16, default: TripStatus.active })
  status: TripStatus;

  @Column({ type: 'varchar', length: 16, default: TripVisibility.private })
  visibility: TripVisibility;
}

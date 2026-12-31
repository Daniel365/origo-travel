import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from './baseEntity';

export enum CirclePostType {
  plan = 'plan',
  photo = 'photo',
}

export enum CirclePostStatus {
  active = 'active',
  hidden = 'hidden',
}

export interface CirclePlanSnapshot {
  title: string;
  destinationCode: string;
  days: number;
  startDate: string;
  totalCny?: number;
}

@Entity({ name: 'circle_post' })
export class CirclePost extends BaseEntity {
  @Index()
  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @Column({ type: 'varchar', length: 16, default: CirclePostType.photo })
  type: CirclePostType;

  @Column({ type: 'varchar', length: 160, default: '' })
  title: string;

  @Column({ type: 'text', default: '' })
  content: string;

  @Column({ name: 'trip_id', type: 'uuid', nullable: true })
  tripId: string | null;

  @Column({ name: 'destination_code', type: 'varchar', length: 64, nullable: true })
  destinationCode: string | null;

  @Column({ name: 'plan_snapshot', type: 'jsonb', nullable: true })
  planSnapshot: CirclePlanSnapshot | null;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  images: string[];

  @Column({ type: 'jsonb', default: () => "'[]'" })
  tags: string[];

  @Column({ type: 'varchar', length: 16, default: CirclePostStatus.active })
  status: CirclePostStatus;

  @Column({ name: 'like_count', type: 'int', default: 0 })
  likeCount: number;

  @Column({ name: 'comment_count', type: 'int', default: 0 })
  commentCount: number;

  @Column({ name: 'favorite_count', type: 'int', default: 0 })
  favoriteCount: number;
}

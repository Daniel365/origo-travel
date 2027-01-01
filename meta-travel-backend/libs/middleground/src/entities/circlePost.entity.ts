import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from './baseEntity';

export enum CirclePostType {
  plan = 'plan',
  photo = 'photo',
  /** 自由发布：不选类型，内容随心写，靠 #话题 归类 */
  general = 'general',
}

export enum CirclePostStatus {
  active = 'active',
  /** 机审拿不准 / 审核引擎不可用，等待人工审核，不对外展示 */
  pending = 'pending',
  /** 机审或人工拒绝，不对外展示 */
  rejected = 'rejected',
  /** 运营下架 */
  hidden = 'hidden',
}

export enum CircleReviewMethod {
  auto = 'auto',
  manual = 'manual',
}

export enum CircleRiskLevel {
  none = 'none',
  low = 'low',
  medium = 'medium',
  high = 'high',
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
  type: string;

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

  @Column({ name: 'review_method', type: 'varchar', length: 16, default: CircleReviewMethod.auto })
  reviewMethod: CircleReviewMethod;

  @Column({ name: 'risk_level', type: 'varchar', length: 16, default: CircleRiskLevel.none })
  riskLevel: CircleRiskLevel;

  @Column({ name: 'risk_type', type: 'varchar', length: 32, nullable: true })
  riskType: string | null;

  @Column({ name: 'matched_words', type: 'jsonb', default: () => "'[]'" })
  matchedWords: string[];

  @Column({ name: 'matched_rules', type: 'jsonb', default: () => "'[]'" })
  matchedRules: string[];

  /** 机器可读原因：riskType、manual_rejected、audit_unavailable */
  @Column({ name: 'audit_reason', type: 'varchar', length: 64, nullable: true })
  auditReason: string | null;

  @Column({ name: 'audited_at', type: 'timestamptz', nullable: true })
  auditedAt: Date | null;
}

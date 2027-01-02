import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from './baseEntity';
import { DbNameEnum } from './dbName';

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

@Entity({ name: DbNameEnum.circlePost })
export class CirclePost extends BaseEntity {
  @Index()
  @Column({ type: 'uuid' })
  user_id: string;

  @Column({ type: 'varchar', length: 16, default: CirclePostType.photo })
  type: string;

  @Column({ type: 'varchar', length: 160, default: '' })
  title: string;

  @Column({ type: 'text', default: '' })
  content: string;

  @Column({ type: 'uuid', nullable: true })
  trip_id: string | null;

  @Column({ type: 'varchar', length: 64, nullable: true })
  destination_code: string | null;

  @Column({ type: 'jsonb', nullable: true })
  plan_snapshot: CirclePlanSnapshot | null;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  images: string[];

  @Column({ type: 'jsonb', default: () => "'[]'" })
  tags: string[];

  @Column({ type: 'varchar', length: 16, default: CirclePostStatus.active })
  status: CirclePostStatus;

  @Column({ type: 'int', default: 0 })
  like_count: number;

  @Column({ type: 'int', default: 0 })
  comment_count: number;

  @Column({ type: 'int', default: 0 })
  favorite_count: number;

  @Column({ type: 'varchar', length: 16, default: CircleReviewMethod.auto })
  review_method: CircleReviewMethod;

  @Column({ type: 'varchar', length: 16, default: CircleRiskLevel.none })
  risk_level: CircleRiskLevel;

  @Column({ type: 'varchar', length: 32, nullable: true })
  risk_type: string | null;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  matched_words: string[];

  @Column({ type: 'jsonb', default: () => "'[]'" })
  matched_rules: string[];

  /** 机器可读原因：riskType、manual_rejected、audit_unavailable */
  @Column({ type: 'varchar', length: 64, nullable: true })
  audit_reason: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  audited_at: Date | null;
}

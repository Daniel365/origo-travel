import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from './baseEntity';
import { DbNameEnum } from './dbName';

export enum CircleCommentStatus {
  active = 'active',
  pending = 'pending',
  rejected = 'rejected',
  hidden = 'hidden',
}

export enum CircleCommentReviewMethod {
  auto = 'auto',
  manual = 'manual',
}

export enum CircleCommentRiskLevel {
  none = 'none',
  low = 'low',
  medium = 'medium',
  high = 'high',
}

@Entity({ name: DbNameEnum.circleComment })
export class CircleComment extends BaseEntity {
  @Index()
  @Column({ type: 'uuid' })
  post_id: string;

  @Column({ type: 'uuid' })
  user_id: string;

  @Column({ type: 'varchar', length: 1000 })
  content: string;

  @Column({ type: 'varchar', length: 16, default: CircleCommentStatus.active })
  status: CircleCommentStatus;

  @Column({
     type: 'varchar',
    length: 16,
    default: CircleCommentReviewMethod.auto,
  })
  review_method: CircleCommentReviewMethod;

  @Column({ type: 'varchar', length: 16, default: CircleCommentRiskLevel.none })
  risk_level: CircleCommentRiskLevel;

  @Column({ type: 'varchar', length: 32, nullable: true })
  risk_type: string | null;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  matched_words: string[];

  @Column({ type: 'jsonb', default: () => "'[]'" })
  matched_rules: string[];

  @Column({ type: 'varchar', length: 64, nullable: true })
  audit_reason: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  audited_at: Date | null;
}

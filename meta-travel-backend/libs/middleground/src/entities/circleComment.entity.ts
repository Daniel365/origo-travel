import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from './baseEntity';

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

@Entity({ name: 'circle_comment' })
export class CircleComment extends BaseEntity {
  @Index()
  @Column({ name: 'post_id', type: 'uuid' })
  postId: string;

  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @Column({ type: 'varchar', length: 1000 })
  content: string;

  @Column({ type: 'varchar', length: 16, default: CircleCommentStatus.active })
  status: CircleCommentStatus;

  @Column({
    name: 'review_method',
    type: 'varchar',
    length: 16,
    default: CircleCommentReviewMethod.auto,
  })
  reviewMethod: CircleCommentReviewMethod;

  @Column({ name: 'risk_level', type: 'varchar', length: 16, default: CircleCommentRiskLevel.none })
  riskLevel: CircleCommentRiskLevel;

  @Column({ name: 'risk_type', type: 'varchar', length: 32, nullable: true })
  riskType: string | null;

  @Column({ name: 'matched_words', type: 'jsonb', default: () => "'[]'" })
  matchedWords: string[];

  @Column({ name: 'matched_rules', type: 'jsonb', default: () => "'[]'" })
  matchedRules: string[];

  @Column({ name: 'audit_reason', type: 'varchar', length: 64, nullable: true })
  auditReason: string | null;

  @Column({ name: 'audited_at', type: 'timestamptz', nullable: true })
  auditedAt: Date | null;
}

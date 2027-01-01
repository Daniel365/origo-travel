import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from './baseEntity';

export enum NotificationOutboxStatus {
  pending = 'pending',
  processing = 'processing',
  done = 'done',
  dead = 'dead',
}

/**
 * 通知事务性 outbox：业务事务内只写事件，由 relay 异步认领并投递（创建通知 + 实时推送 + 微信）。
 * 认领采用 FOR UPDATE SKIP LOCKED + 租约，失败指数退避，超过 maxAttempts 进入 dead（死信）。
 */
@Index('IDX_notification_outbox_status_available', ['status', 'availableAt'])
@Entity({ name: 'notification_outbox' })
export class NotificationOutboxRow extends BaseEntity {
  /** circle / system */
  @Column({ type: 'varchar', length: 32 })
  topic: string;

  @Column({ type: 'jsonb', default: () => "'{}'" })
  payload: Record<string, unknown>;

  @Column({ name: 'dedupe_key', type: 'varchar', length: 160, nullable: true, unique: true })
  dedupeKey: string | null;

  @Column({ type: 'varchar', length: 16, default: NotificationOutboxStatus.pending })
  status: NotificationOutboxStatus;

  @Column({ type: 'int', default: 0 })
  attempts: number;

  @Column({ name: 'max_attempts', type: 'int', default: 5 })
  maxAttempts: number;

  @Column({ name: 'available_at', type: 'timestamptz', default: () => 'now()' })
  availableAt: Date;

  @Column({ name: 'locked_at', type: 'timestamptz', nullable: true })
  lockedAt: Date | null;

  @Column({ name: 'locked_by', type: 'varchar', length: 64, nullable: true })
  lockedBy: string | null;

  @Column({ name: 'last_error', type: 'varchar', length: 500, nullable: true })
  lastError: string | null;

  @Column({ name: 'completed_at', type: 'timestamptz', nullable: true })
  completedAt: Date | null;
}

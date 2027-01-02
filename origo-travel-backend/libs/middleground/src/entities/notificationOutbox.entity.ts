import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from './baseEntity';
import { DbNameEnum } from './dbName';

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
@Index('IDX_notification_outbox_status_available', ['status', 'available_at'])
@Entity({ name: DbNameEnum.notificationOutbox })
export class NotificationOutboxRow extends BaseEntity {
  /** circle / system */
  @Column({ type: 'varchar', length: 32 })
  topic: string;

  @Column({ type: 'jsonb', default: () => "'{}'" })
  payload: Record<string, unknown>;

  @Column({ type: 'varchar', length: 160, nullable: true, unique: true })
  dedupe_key: string | null;

  @Column({ type: 'varchar', length: 16, default: NotificationOutboxStatus.pending })
  status: NotificationOutboxStatus;

  @Column({ type: 'int', default: 0 })
  attempts: number;

  @Column({ type: 'int', default: 5 })
  max_attempts: number;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  available_at: Date;

  @Column({ type: 'timestamptz', nullable: true })
  locked_at: Date | null;

  @Column({ type: 'varchar', length: 64, nullable: true })
  locked_by: string | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  last_error: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  completed_at: Date | null;
}

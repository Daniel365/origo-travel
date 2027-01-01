import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from './baseEntity';

export enum NotificationType {
  like = 'like',
  favorite = 'favorite',
  comment = 'comment',
  system = 'system',
}

export enum WechatDeliveryStatus {
  skipped = 'skipped',
  sent = 'sent',
  failed = 'failed',
}

/** 渲染时写入的扩展快照，便于列表直接展示触发者与动态摘要 */
export interface NotificationExtra {
  postTitle?: string;
  commentExcerpt?: string;
  actorName?: string;
  actorAvatar?: string;
  postCover?: string;
}

@Entity({ name: 'notification' })
@Index('IDX_notification_user_created_at', ['userId', 'createdAt'])
@Index('IDX_notification_user_read_at', ['userId', 'readAt'])
export class Notification extends BaseEntity {
  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @Column({ name: 'actor_id', type: 'uuid', nullable: true })
  actorId: string | null;

  @Column({ type: 'varchar', length: 32 })
  type: string;

  @Column({ type: 'varchar', length: 160 })
  title: string;

  @Column({ type: 'varchar', length: 1000 })
  content: string;

  @Column({ name: 'post_id', type: 'uuid', nullable: true })
  postId: string | null;

  @Column({ name: 'comment_id', type: 'uuid', nullable: true })
  commentId: string | null;

  @Column({ type: 'jsonb', default: () => "'{}'" })
  extra: NotificationExtra;

  @Column({ name: 'read_at', type: 'timestamptz', nullable: true })
  readAt: Date | null;

  /** 产生本通知的 outbox 事件 id；幂等重投时按它识别同一条通知 */
  @Column({ name: 'outbox_id', type: 'uuid', nullable: true, unique: true })
  outboxId: string | null;

  @Column({ name: 'dedupe_key', type: 'varchar', length: 160, nullable: true, unique: true })
  dedupeKey: string | null;

  @Column({
    name: 'wechat_status',
    type: 'varchar',
    length: 16,
    default: WechatDeliveryStatus.skipped,
  })
  wechatStatus: WechatDeliveryStatus;

  @Column({ name: 'wechat_error', type: 'varchar', length: 255, nullable: true })
  wechatError: string | null;
}

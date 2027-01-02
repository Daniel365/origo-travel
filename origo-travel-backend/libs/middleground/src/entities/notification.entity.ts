import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from './baseEntity';
import { DbNameEnum } from './dbName';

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

@Entity({ name: DbNameEnum.notificationMessage })
@Index('IDX_notification_user_created_at', ['user_id', 'created_at'])
@Index('IDX_notification_user_read_at', ['user_id', 'read_at'])
export class Notification extends BaseEntity {
  @Column({ type: 'uuid' })
  user_id: string;

  @Column({ type: 'uuid', nullable: true })
  actor_id: string | null;

  @Column({ type: 'varchar', length: 32 })
  type: string;

  @Column({ type: 'varchar', length: 160 })
  title: string;

  @Column({ type: 'varchar', length: 1000 })
  content: string;

  @Column({ type: 'uuid', nullable: true })
  post_id: string | null;

  @Column({ type: 'uuid', nullable: true })
  comment_id: string | null;

  @Column({ type: 'jsonb', default: () => "'{}'" })
  extra: NotificationExtra;

  @Column({ type: 'timestamptz', nullable: true })
  read_at: Date | null;

  /** 产生本通知的 outbox 事件 id；幂等重投时按它识别同一条通知 */
  @Column({ type: 'uuid', nullable: true, unique: true })
  outbox_id: string | null;

  @Column({ type: 'varchar', length: 160, nullable: true, unique: true })
  dedupe_key: string | null;

  @Column({
     type: 'varchar',
    length: 16,
    default: WechatDeliveryStatus.skipped,
  })
  wechat_status: WechatDeliveryStatus;

  @Column({ type: 'varchar', length: 255, nullable: true })
  wechat_error: string | null;
}

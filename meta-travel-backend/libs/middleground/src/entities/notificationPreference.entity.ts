import { Column, CreateDateColumn, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';

/** 用户通知偏好：无记录时按全量 true 处理，首次更新时插入 */
@Entity({ name: 'notification_preference' })
export class NotificationPreference {
  @PrimaryColumn({ name: 'user_id', type: 'uuid' })
  userId: string;

  @Column({ name: 'like_enabled', type: 'boolean', default: true })
  likeEnabled: boolean = true;

  @Column({ name: 'favorite_enabled', type: 'boolean', default: true })
  favoriteEnabled: boolean = true;

  @Column({ name: 'comment_enabled', type: 'boolean', default: true })
  commentEnabled: boolean = true;

  @Column({ name: 'system_enabled', type: 'boolean', default: true })
  systemEnabled: boolean = true;

  @Column({ name: 'wechat_enabled', type: 'boolean', default: true })
  wechatEnabled: boolean = true;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}

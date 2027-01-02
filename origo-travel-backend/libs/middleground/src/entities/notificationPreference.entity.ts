import { DbNameEnum } from './dbName';
import { Column, CreateDateColumn, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';

/** 用户通知偏好：无记录时按全量 true 处理，首次更新时插入 */
@Entity({ name: DbNameEnum.notificationPreference })
export class NotificationPreference {
  @PrimaryColumn({ type: 'uuid' })
  user_id: string;

  @Column({ type: 'boolean', default: true })
  like_enabled: boolean = true;

  @Column({ type: 'boolean', default: true })
  favorite_enabled: boolean = true;

  @Column({ type: 'boolean', default: true })
  comment_enabled: boolean = true;

  @Column({ type: 'boolean', default: true })
  system_enabled: boolean = true;

  @Column({ type: 'boolean', default: true })
  wechat_enabled: boolean = true;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updated_at: Date;
}

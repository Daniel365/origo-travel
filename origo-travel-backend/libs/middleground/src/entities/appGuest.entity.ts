import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from './baseEntity';
import { DbNameEnum } from './dbName';

export enum AppGuestStatus {
  active = 'active',
  disabled = 'disabled',
  converted = 'converted',
}

/** 临时访客（独立表，绝不与正式 app_user 混存；设备号只存 sha256 哈希）。 */
@Entity({ name: DbNameEnum.appGuest })
export class AppGuest extends BaseEntity {
  @Column({ type: 'varchar', length: 64 })
  nickname: string;

  @Index()
  @Column({ type: 'varchar', length: 16, default: AppGuestStatus.active })
  status: AppGuestStatus;

  @Column({ type: 'uuid', nullable: true })
  role_id: string | null;

  @Column({ type: 'varchar', length: 64, default: 'GUEST' })
  role_code: string;

  @Index()
  @Column({ type: 'varchar', length: 64 })
  device_id_hash: string;

  @Index()
  @Column({ type: 'varchar', length: 64, nullable: true })
  fingerprint_hash: string | null;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  device_id_hashes: string[];

  @Column({ type: 'varchar', length: 16, nullable: true })
  language: string | null;

  @Column({ type: 'varchar', length: 64, nullable: true })
  source: string | null;

  @Column({ type: 'varchar', length: 64, nullable: true })
  first_ip: string | null;

  @Column({ type: 'varchar', length: 64, nullable: true })
  last_ip: string | null;

  @Column({ type: 'varchar', length: 512, nullable: true })
  user_agent: string | null;

  @Column({ type: 'timestamptz' })
  last_active_at: Date;

  @Index()
  @Column({ type: 'timestamptz' })
  expires_at: Date;

  /** 终身试用已用生成次数（区别于正式用户的每日额度）。 */
  @Column({ type: 'int', default: 0 })
  trial_used_count: number;

  @Index()
  @Column({ type: 'uuid', nullable: true })
  bound_user_id: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  bound_at: Date | null;
}

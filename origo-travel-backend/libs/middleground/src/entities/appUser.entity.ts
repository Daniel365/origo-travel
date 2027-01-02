import { AccountStatus, Group, Level, Pace, UserPlan } from '@travel/core';
import { Column, Entity } from 'typeorm';
import { BaseEntity } from './baseEntity';
import { DbNameEnum } from './dbName';

@Entity({ name: DbNameEnum.appUser })
export class AppUser extends BaseEntity {
  @Column({ type: 'varchar', length: 255, unique: true })
  email: string;

  @Column({ type: 'varchar', length: 255 })
  password_hash: string;

  @Column({ type: 'varchar', length: 64, default: '' })
  nickname: string;

  @Column({ type: 'varchar', length: 16, default: UserPlan.free })
  plan: UserPlan;

  /** Active membership specification code (null when on the free baseline). */
  @Column({ type: 'varchar', length: 50, nullable: true })
  plan_code: string | null;

  @Column({ type: 'varchar', length: 16, default: AccountStatus.active })
  status: AccountStatus;

  @Column({ type: 'varchar', length: 16, nullable: true })
  pref_group: Group | null;

  @Column({ type: 'varchar', length: 16, nullable: true })
  pref_pace: Pace | null;

  @Column({ type: 'varchar', length: 16, nullable: true })
  pref_level: Level | null;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  pref_interests: string[];

  @Column({ type: 'varchar', length: 64, nullable: true })
  register_ip: string | null;

  @Column({ type: 'varchar', length: 64, nullable: true })
  register_device_hash: string | null;

  @Column({ type: 'varchar', length: 16, default: 'normal' })
  risk_flag: 'normal' | 'restricted';

  /** C 端业务角色 id 列表（app_role.id），与会员套餐 plan 解耦。 */
  @Column({ type: 'jsonb', default: () => "'[]'" })
  role_ids: string[];

  @Column({ type: 'varchar', length: 64, nullable: true, unique: true })
  wechat_open_id: string | null;

  @Column({ type: 'varchar', length: 64, nullable: true })
  wechat_union_id: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  wechat_bound_at: Date | null;

  @Column({ type: 'varchar', length: 32, nullable: true, unique: true })
  phone: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  member_until: Date | null;

  /** Incremented on password reset to invalidate all previously issued JWTs. */
  @Column({ type: 'int', default: 0 })
  token_version: number;
}

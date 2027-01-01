import { AccountStatus, Group, Level, Pace, UserPlan } from '@travel/core';
import { Column, Entity } from 'typeorm';
import { BaseEntity } from './baseEntity';

@Entity({ name: 'app_user' })
export class AppUser extends BaseEntity {
  @Column({ type: 'varchar', length: 255, unique: true })
  email: string;

  @Column({ name: 'password_hash', type: 'varchar', length: 255 })
  passwordHash: string;

  @Column({ type: 'varchar', length: 64, default: '' })
  nickname: string;

  @Column({ type: 'varchar', length: 16, default: UserPlan.free })
  plan: UserPlan;

  /** Active membership specification code (null when on the free baseline). */
  @Column({ name: 'plan_code', type: 'varchar', length: 50, nullable: true })
  planCode: string | null;

  @Column({ type: 'varchar', length: 16, default: AccountStatus.active })
  status: AccountStatus;

  @Column({ name: 'pref_group', type: 'varchar', length: 16, nullable: true })
  prefGroup: Group | null;

  @Column({ name: 'pref_pace', type: 'varchar', length: 16, nullable: true })
  prefPace: Pace | null;

  @Column({ name: 'pref_level', type: 'varchar', length: 16, nullable: true })
  prefLevel: Level | null;

  @Column({ name: 'pref_interests', type: 'jsonb', default: () => "'[]'" })
  prefInterests: string[];

  @Column({ name: 'wechat_open_id', type: 'varchar', length: 64, nullable: true, unique: true })
  wechatOpenId: string | null;

  @Column({ name: 'wechat_union_id', type: 'varchar', length: 64, nullable: true })
  wechatUnionId: string | null;

  @Column({ name: 'wechat_bound_at', type: 'timestamptz', nullable: true })
  wechatBoundAt: Date | null;

  @Column({ type: 'varchar', length: 32, nullable: true, unique: true })
  phone: string | null;

  @Column({ name: 'member_until', type: 'timestamptz', nullable: true })
  memberUntil: Date | null;

  /** Incremented on password reset to invalidate all previously issued JWTs. */
  @Column({ name: 'token_version', type: 'int', default: 0 })
  tokenVersion: number;
}

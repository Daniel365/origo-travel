import { DbNameEnum } from './dbName';
import { Column, CreateDateColumn, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';

/**
 * Configurable membership specification catalog (1:N under the membership product,
 * mirroring the card/spec split in shen-quan). Primary key is the stable spec code:
 * `free` is the immutable baseline, while paid specs can be added/edited/removed freely.
 */
@Entity({ name: DbNameEnum.membershipPlan })
export class MembershipPlan {
  @PrimaryColumn({ type: 'varchar', length: 50 })
  code: string;

  @Column({ type: 'varchar', length: 64 })
  name: string;

  @Column({ type: 'varchar', length: 160, default: '' })
  tagline: string;

  @Column({ type: 'varchar', length: 500, default: '' })
  description: string;

  @Column({ type: 'int', default: 0 })
  price_cny: number;

  @Column({ type: 'int', default: 0 })
  original_price_cny: number;

  @Column({ type: 'int', default: 30 })
  period_days: number;

  @Column({ type: 'int', default: 3 })
  daily_generate_limit: number;

  @Column({ type: 'int', default: 0 })
  sort_order: number;

  @Column({ type: 'boolean', default: false })
  is_default: boolean;

  @Column({ type: 'boolean', default: true })
  enabled: boolean;

  /** 可选附赠角色编码（app_role.code）：仅当该付费规格生效期间额外并入权限，默认 NULL 不绑定。 */
  @Column({ type: 'varchar', length: 64, nullable: true })
  grant_role_code: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updated_at: Date;
}

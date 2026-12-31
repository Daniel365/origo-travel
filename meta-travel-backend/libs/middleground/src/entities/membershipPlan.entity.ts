import { Column, CreateDateColumn, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';

/**
 * Configurable membership specification catalog (1:N under the membership product,
 * mirroring the card/spec split in shen-quan). Primary key is the stable spec code:
 * `free` is the immutable baseline, while paid specs can be added/edited/removed freely.
 */
@Entity({ name: 'membership_plan' })
export class MembershipPlan {
  @PrimaryColumn({ type: 'varchar', length: 50 })
  code: string;

  @Column({ type: 'varchar', length: 64 })
  name: string;

  @Column({ type: 'varchar', length: 160, default: '' })
  tagline: string;

  @Column({ type: 'varchar', length: 500, default: '' })
  description: string;

  @Column({ name: 'price_cny', type: 'int', default: 0 })
  priceCny: number;

  @Column({ name: 'original_price_cny', type: 'int', default: 0 })
  originalPriceCny: number;

  @Column({ name: 'period_days', type: 'int', default: 30 })
  periodDays: number;

  @Column({ name: 'daily_generate_limit', type: 'int', default: 3 })
  dailyGenerateLimit: number;

  @Column({ name: 'sort_order', type: 'int', default: 0 })
  sortOrder: number;

  @Column({ name: 'is_default', type: 'boolean', default: false })
  isDefault: boolean;

  @Column({ type: 'boolean', default: true })
  enabled: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}

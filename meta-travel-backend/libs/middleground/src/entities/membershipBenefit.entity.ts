import { Column, Entity } from 'typeorm';
import { BaseEntity } from './baseEntity';

@Entity({ name: 'membership_benefit' })
export class MembershipBenefit extends BaseEntity {
  @Column({ type: 'varchar', length: 32, unique: true })
  code: string;

  @Column({ type: 'varchar', length: 80 })
  title: string;

  @Column({ type: 'varchar', length: 300, default: '' })
  description: string;

  @Column({ type: 'varchar', length: 32, default: 'star' })
  icon: string;

  @Column({ type: 'boolean', default: false })
  customizable: boolean;

  @Column({ type: 'boolean', default: true })
  enabled: boolean;

  @Column({ name: 'sort_order', type: 'int', default: 0 })
  sortOrder: number;
}

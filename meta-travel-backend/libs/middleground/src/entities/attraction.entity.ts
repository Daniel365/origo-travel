import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from './baseEntity';

/** Operator-maintained sight/experience under a destination and its region group. */
@Entity({ name: 'attraction' })
export class Attraction extends BaseEntity {
  @Column({ type: 'varchar', length: 64, unique: true })
  code: string;

  @Index()
  @Column({ name: 'destination_code', type: 'varchar', length: 64 })
  destinationCode: string;

  @Column({ name: 'region_code', type: 'varchar', length: 64, default: '' })
  regionCode: string;

  @Column({ type: 'varchar', length: 160 })
  name: string;

  @Column({ type: 'varchar', length: 64, default: '' })
  category: string;

  @Column({ type: 'varchar', length: 600, default: '' })
  summary: string;

  @Column({ name: 'recommended_min', type: 'int', default: 60 })
  recommendedMin: number;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  tags: string[];

  @Column({ type: 'boolean', default: true })
  enabled: boolean;

  @Column({ name: 'sort_order', type: 'int', default: 0 })
  sortOrder: number;
}

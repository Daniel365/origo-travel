import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from './baseEntity';
import { DbNameEnum } from './dbName';

/** Operator-maintained sight/experience under a destination, city_code and standard category code. */
@Entity({ name: DbNameEnum.destinationAttraction })
export class Attraction extends BaseEntity {
  @Column({ type: 'varchar', length: 64, unique: true })
  code: string;

  @Index()
  @Column({ type: 'varchar', length: 64 })
  destination_code: string;

  @Column({ type: 'varchar', length: 64, default: '' })
  region_code: string;

  @Index()
  @Column({ type: 'varchar', length: 96, default: '' })
  city_code: string;

  @Column({ type: 'varchar', length: 160 })
  name: string;

  @Column({ type: 'varchar', length: 64, default: '' })
  category: string;

  @Column({ type: 'varchar', length: 600, default: '' })
  summary: string;

  @Column({ type: 'int', default: 60 })
  recommended_min: number;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  tags: string[];

  @Column({ type: 'float', nullable: true })
  lat: number | null;

  @Column({ type: 'float', nullable: true })
  lng: number | null;

  @Column({ type: 'varchar', length: 255, default: '' })
  opening_hours: string;

  @Column({ type: 'varchar', length: 512, default: '' })
  source_url: string;

  @Column({ type: 'jsonb', default: () => "'{}'" })
  source_meta: Record<string, { source: string; sourceUrl?: string; fetchedAt: string; note?: string }>;

  @Column({ type: 'boolean', default: true })
  enabled: boolean;

  @Column({ type: 'int', default: 0 })
  sort_order: number;
}

import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from './baseEntity';
import { DbNameEnum } from './dbName';

/** Operator-maintained recommended route under a destination (country/region). */
@Entity({ name: DbNameEnum.destinationRoute })
export class RecommendedRoute extends BaseEntity {
  @Column({ type: 'varchar', length: 64, unique: true })
  code: string;

  @Index()
  @Column({ type: 'varchar', length: 64 })
  destination_code: string;

  @Column({ type: 'varchar', length: 160 })
  title: string;

  @Column({ type: 'varchar', length: 300, default: '' })
  subtitle: string;

  @Column({ type: 'int', default: 5 })
  days: number;

  @Column({ type: 'varchar', length: 64, default: '' })
  theme: string;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  cities: string[];

  @Column({ type: 'jsonb', default: () => "'[]'" })
  city_codes: string[];

  @Column({ type: 'jsonb', default: () => "'[]'" })
  highlights: string[];

  @Column({ type: 'varchar', length: 64, nullable: true })
  prompt_code: string | null;

  @Column({ type: 'varchar', length: 500, default: '' })
  cover_url: string;

  @Column({ type: 'boolean', default: true })
  enabled: boolean;

  @Column({ type: 'int', default: 0 })
  sort_order: number;
}

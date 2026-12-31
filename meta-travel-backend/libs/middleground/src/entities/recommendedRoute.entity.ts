import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from './baseEntity';

/** Operator-maintained recommended route under a destination (country/region). */
@Entity({ name: 'recommended_route' })
export class RecommendedRoute extends BaseEntity {
  @Column({ type: 'varchar', length: 64, unique: true })
  code: string;

  @Index()
  @Column({ name: 'destination_code', type: 'varchar', length: 64 })
  destinationCode: string;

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
  highlights: string[];

  @Column({ name: 'prompt_code', type: 'varchar', length: 64, nullable: true })
  promptCode: string | null;

  @Column({ name: 'cover_url', type: 'varchar', length: 500, default: '' })
  coverUrl: string;

  @Column({ type: 'boolean', default: true })
  enabled: boolean;

  @Column({ name: 'sort_order', type: 'int', default: 0 })
  sortOrder: number;
}

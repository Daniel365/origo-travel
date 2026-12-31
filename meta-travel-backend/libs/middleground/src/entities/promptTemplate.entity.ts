import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from './baseEntity';

/** Operator-maintained prompt inspiration shown on the discover screen. */
@Entity({ name: 'prompt_template' })
export class PromptTemplate extends BaseEntity {
  @Column({ type: 'varchar', length: 64, unique: true })
  code: string;

  @Column({ type: 'varchar', length: 160 })
  title: string;

  @Column({ type: 'varchar', length: 1000 })
  content: string;

  @Index()
  @Column({ name: 'destination_code', type: 'varchar', length: 64, nullable: true })
  destinationCode: string | null;

  @Column({ name: 'route_code', type: 'varchar', length: 64, nullable: true })
  routeCode: string | null;

  @Column({ type: 'varchar', length: 64, default: '' })
  tag: string;

  @Column({ type: 'boolean', default: true })
  enabled: boolean;

  @Column({ name: 'sort_order', type: 'int', default: 0 })
  sortOrder: number;
}

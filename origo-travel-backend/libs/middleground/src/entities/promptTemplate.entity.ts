import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from './baseEntity';
import { DbNameEnum } from './dbName';

/** Operator-maintained prompt inspiration shown on the discover screen. */
@Entity({ name: DbNameEnum.aiPromptTemplate })
export class PromptTemplate extends BaseEntity {
  @Column({ type: 'varchar', length: 64, unique: true })
  code: string;

  @Column({ type: 'varchar', length: 160 })
  title: string;

  @Column({ type: 'varchar', length: 1000 })
  content: string;

  @Index()
  @Column({ type: 'varchar', length: 64, nullable: true })
  destination_code: string | null;

  @Column({ type: 'varchar', length: 64, nullable: true })
  route_code: string | null;

  @Column({ type: 'varchar', length: 64, default: '' })
  tag: string;

  @Column({ type: 'boolean', default: true })
  enabled: boolean;

  @Column({ type: 'int', default: 0 })
  sort_order: number;
}

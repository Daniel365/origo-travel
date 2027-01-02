import {
  BudgetBase,
  CountdownGroup,
  HotelGroup,
  LabelValue,
  PackingGroup,
} from '@travel/core';
import { Column, Entity } from 'typeorm';
import { BaseEntity } from './baseEntity';
import { DbNameEnum } from './dbName';

@Entity({ name: DbNameEnum.destinationCountry })
export class Destination extends BaseEntity {
  @Column({ type: 'varchar', length: 64, unique: true })
  code: string;

  @Column({ type: 'varchar', length: 2, default: '' })
  iso2: string;

  @Column({ type: 'varchar', length: 8, default: '' })
  continent_code: string;

  @Column({ type: 'varchar', length: 64, default: '' })
  subregion_code: string;

  @Column({ type: 'varchar', length: 128 })
  name: string;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  keywords: string[];

  @Column({ type: 'text', default: '' })
  geo_rule: string;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  rainy_months: number[];

  @Column({ type: 'jsonb' })
  budget_base: BudgetBase;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  visa: LabelValue[];

  @Column({ type: 'jsonb', default: () => "'[]'" })
  landing: string[];

  @Column({ type: 'jsonb', default: () => "'[]'" })
  tips: LabelValue[];

  @Column({ type: 'jsonb', default: () => "'[]'" })
  hotels: HotelGroup[];

  @Column({ type: 'jsonb', default: () => "'[]'" })
  packing: PackingGroup[];

  @Column({ type: 'jsonb', default: () => "'[]'" })
  countdown: CountdownGroup[];

  /** 各字段数据来源与核验时间溯源：{ [field]: { source, sourceUrl?, fetchedAt, note? } } */
  @Column({ type: 'jsonb', default: () => "'{}'" })
  source_meta: Record<string, { source: string; sourceUrl?: string; fetchedAt: string; note?: string }>;

  @Column({ type: 'boolean', default: true })
  enabled: boolean;
}

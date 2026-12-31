import {
  BudgetBase,
  CountdownGroup,
  HotelGroup,
  LabelValue,
  PackingGroup,
  RegionGroup,
} from '@travel/core';
import { Column, Entity } from 'typeorm';
import { BaseEntity } from './baseEntity';

@Entity({ name: 'destination' })
export class Destination extends BaseEntity {
  @Column({ type: 'varchar', length: 64, unique: true })
  code: string;

  @Column({ type: 'varchar', length: 128 })
  name: string;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  keywords: string[];

  @Column({ name: 'region_groups', type: 'jsonb', default: () => "'[]'" })
  regionGroups: RegionGroup[];

  @Column({ name: 'geo_rule', type: 'text', default: '' })
  geoRule: string;

  @Column({ name: 'rainy_months', type: 'jsonb', default: () => "'[]'" })
  rainyMonths: number[];

  @Column({ name: 'budget_base', type: 'jsonb' })
  budgetBase: BudgetBase;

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

  @Column({ type: 'boolean', default: true })
  enabled: boolean;
}

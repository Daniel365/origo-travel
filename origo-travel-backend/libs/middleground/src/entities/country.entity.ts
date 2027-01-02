import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from './baseEntity';
import { DbNameEnum } from './dbName';

/** 全球国家/地区标准库：code 使用与 destination_country.code 一致的英文 slug（如 malaysia）。 */
@Entity({ name: DbNameEnum.geoCountry })
export class Country extends BaseEntity {
  @Column({ type: 'varchar', length: 64, unique: true })
  code: string;

  @Index()
  @Column({ type: 'varchar', length: 2, unique: true })
  iso2: string;

  @Column({ type: 'varchar', length: 3, default: '' })
  iso3: string;

  @Column({ type: 'varchar', length: 120, default: '' })
  name_zh: string;

  @Column({ type: 'varchar', length: 120, default: '' })
  name_en: string;

  @Column({ type: 'varchar', length: 8, default: '' })
  continent_code: string;

  @Column({ type: 'varchar', length: 64, default: '' })
  subregion_code: string;

  @Column({ type: 'varchar', length: 64, default: '' })
  subregion_name: string;

  @Column({ type: 'varchar', length: 160, default: '' })
  capital_name: string;

  @Column({ type: 'varchar', length: 8, default: '' })
  currency_code: string;

  @Column({ type: 'varchar', length: 64, default: '' })
  currency_name: string;

  @Column({ type: 'varchar', length: 16, default: '' })
  phone_code: string;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  languages: string[];

  @Column({ type: 'int', nullable: true })
  population: number | null;

  @Column({ type: 'varchar', length: 32, default: 'geonames' })
  source: string;

  @Column({ type: 'boolean', default: true })
  enabled: boolean;
}

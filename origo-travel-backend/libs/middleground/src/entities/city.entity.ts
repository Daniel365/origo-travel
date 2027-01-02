import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from './baseEntity';
import { DbNameEnum } from './dbName';

/** 全球标准城市库（GeoNames P 类聚落 + 少量 curated 度假岛屿）。 */
@Entity({ name: DbNameEnum.geoCity })
export class City extends BaseEntity {
  @Index()
  @Column({ type: 'varchar', length: 96, unique: true })
  code: string;

  @Column({ type: 'varchar', length: 24, unique: true, nullable: true })
  geoname_id: string | null;

  @Index()
  @Column({ type: 'varchar', length: 64 })
  country_code: string;

  @Index()
  @Column({ type: 'varchar', length: 2 })
  iso2: string;

  @Column({ type: 'varchar', length: 16, default: '' })
  adm1_code: string;

  @Column({ type: 'varchar', length: 128, default: '' })
  adm1_name: string;

  @Index()
  @Column({ type: 'varchar', length: 160 })
  name: string;

  @Index()
  @Column({ type: 'varchar', length: 160, default: '' })
  name_zh: string;

  @Column({ type: 'varchar', length: 160, default: '' })
  ascii_name: string;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  aliases: string[];

  @Column({ type: 'varchar', length: 16, default: 'PPL' })
  feature_code: string;

  @Column({ type: 'int', default: 0 })
  population: number;

  @Column({ type: 'float', nullable: true })
  lat: number | null;

  @Column({ type: 'float', nullable: true })
  lng: number | null;

  @Column({ type: 'varchar', length: 32, default: 'geonames' })
  source: string;

  @Column({ type: 'boolean', default: true })
  enabled: boolean;
}

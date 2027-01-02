import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from './baseEntity';
import { DbNameEnum } from './dbName';

@Entity({ name: DbNameEnum.dictItem })
@Index(['group_code', 'code'], { unique: true })
export class DictItem extends BaseEntity {
  @Column({ type: 'varchar', length: 64 })
  group_code: string;

  @Column({ type: 'varchar', length: 64 })
  code: string;

  @Column({ type: 'varchar', length: 128, default: '' })
  value: string;

  @Column({ type: 'varchar', length: 120, default: '' })
  name_zh: string;

  @Column({ type: 'varchar', length: 120, default: '' })
  name_zh_hant: string;

  @Column({ type: 'varchar', length: 120, default: '' })
  name_en: string;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  aliases: string[];

  @Column({ type: 'jsonb', default: () => "'{}'" })
  extra: Record<string, unknown>;

  @Column({ type: 'boolean', default: true })
  enabled: boolean;

  @Column({ type: 'int', default: 0 })
  sort_order: number;
}

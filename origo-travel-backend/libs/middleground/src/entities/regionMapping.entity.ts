import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from './baseEntity';
import { DbNameEnum } from './dbName';

/** 参考 origo-trek region_mapping：外部编码/别名（MY、MYS、大马、沙巴…）映射到内部标准 code。 */
@Entity({ name: DbNameEnum.regionMapping })
export class RegionMapping extends BaseEntity {
  @Index()
  @Column({ type: 'varchar', length: 160 })
  source_key: string;

  @Column({ type: 'varchar', length: 32, default: 'alias' })
  source_type: string;

  @Column({ type: 'varchar', length: 16, default: 'country' })
  target_kind: string;

  @Column({ type: 'varchar', length: 96 })
  target_code: string;

  @Column({ type: 'boolean', default: true })
  enabled: boolean;

  @Column({ type: 'varchar', length: 255, default: '' })
  remark: string;
}

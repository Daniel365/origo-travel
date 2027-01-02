import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from './baseEntity';
import { DbNameEnum } from './dbName';

/** 业务写入/采集/扫描遇到的未识别文本值，等待映射中心确认后回填业务行。 */
@Entity({ name: DbNameEnum.unresolvedCode })
@Index(['biz_type', 'raw_value'], { unique: true })
export class UnresolvedCode extends BaseEntity {
  @Column({ type: 'varchar', length: 32 })
  biz_type: string;

  @Column({ type: 'varchar', length: 160 })
  raw_value: string;

  @Column({ type: 'varchar', length: 16, default: 'pending' })
  status: string;

  @Column({ type: 'int', default: 1 })
  hit_count: number;

  @Column({ type: 'varchar', length: 96, default: '' })
  target_code: string;

  @Column({ type: 'jsonb', default: () => "'{}'" })
  context: Record<string, unknown>;

  @Column({ type: 'varchar', length: 255, default: '' })
  remark: string;

  @Column({ type: 'timestamptz', nullable: true })
  last_seen_at: Date | null;
}

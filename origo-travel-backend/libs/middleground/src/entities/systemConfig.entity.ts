import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from './baseEntity';
import { DbNameEnum } from './dbName';
import { createFieldCryptoTransformer } from '../systemConfig/fieldCrypto';

export enum SystemConfigType {
  string = 'string',
  number = 'number',
  boolean = 'boolean',
  json = 'json',
}

export enum SystemConfigStatus {
  disabled = 0,
  enabled = 1,
}

@Entity({ name: DbNameEnum.commonSystemConfig })
@Index('IDX_SYSTEM_CONFIG_KEY', ['key'], { unique: true })
export class SystemConfig extends BaseEntity {
  @Column({ type: 'varchar', length: 100 })
  key: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  name: string | null;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ type: 'varchar', length: 20, default: SystemConfigType.json })
  type: SystemConfigType;

  /** AES-256-GCM ciphertext with a single v1: envelope; parsed by getValue(). */
  @Column({ type: 'text', transformer: createFieldCryptoTransformer() })
  value: string;

  @Column({ type: 'smallint', default: SystemConfigStatus.enabled })
  status: number;

  @Column({ type: 'jsonb', nullable: true })
  extra: Record<string, unknown> | null;

  getValue(): unknown {
    try {
      if (this.type === SystemConfigType.json) {
        return JSON.parse(this.value);
      }
      if (this.type === SystemConfigType.number) {
        return Number(this.value);
      }
      if (this.type === SystemConfigType.boolean) {
        return this.value === 'true' || this.value === '1';
      }
      return this.value;
    } catch {
      return this.value;
    }
  }
}

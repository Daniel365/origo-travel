import { GenerationStatus } from '@travel/core';
import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from './baseEntity';
import { DbNameEnum } from './dbName';

@Entity({ name: DbNameEnum.aiGenerationLog })
export class AiGenerationLog extends BaseEntity {
  @Index()
  @Column({ type: 'uuid', nullable: true })
  user_id: string | null;

  @Column({ type: 'uuid', nullable: true })
  trip_id: string | null;

  @Index()
  @Column({ type: 'varchar', length: 64, default: '' })
  destination_code: string;

  @Column({ type: 'varchar', length: 255 })
  query: string;

  @Column({ type: 'varchar', length: 64, default: '' })
  provider: string;

  @Column({ type: 'varchar', length: 128, default: '' })
  model: string;

  @Column({ type: 'varchar', length: 16 })
  status: GenerationStatus;

  @Column({ type: 'int', default: 0 })
  duration_ms: number;

  @Column({ type: 'varchar', length: 64, nullable: true })
  error_code: string | null;
}

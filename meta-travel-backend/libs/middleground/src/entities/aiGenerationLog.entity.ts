import { GenerationStatus } from '@travel/core';
import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from './baseEntity';

@Entity({ name: 'ai_generation_log' })
export class AiGenerationLog extends BaseEntity {
  @Index()
  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @Column({ name: 'trip_id', type: 'uuid', nullable: true })
  tripId: string | null;

  @Column({ type: 'varchar', length: 255 })
  query: string;

  @Column({ type: 'varchar', length: 64, default: '' })
  provider: string;

  @Column({ type: 'varchar', length: 128, default: '' })
  model: string;

  @Column({ type: 'varchar', length: 16 })
  status: GenerationStatus;

  @Column({ name: 'duration_ms', type: 'int', default: 0 })
  durationMs: number;

  @Column({ name: 'error_code', type: 'varchar', length: 64, nullable: true })
  errorCode: string | null;
}

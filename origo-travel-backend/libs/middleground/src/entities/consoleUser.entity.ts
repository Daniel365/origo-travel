import { AccountStatus, ConsoleRole } from '@travel/core';
import { Column, Entity } from 'typeorm';
import { BaseEntity } from './baseEntity';
import { DbNameEnum } from './dbName';

@Entity({ name: DbNameEnum.consoleUser })
export class ConsoleUser extends BaseEntity {
  @Column({ type: 'varchar', length: 64, unique: true })
  username: string;

  @Column({ type: 'varchar', length: 255 })
  password_hash: string;

  @Column({ type: 'varchar', length: 16, default: ConsoleRole.admin })
  role: ConsoleRole;

  @Column({ type: 'varchar', length: 16, default: AccountStatus.active })
  status: AccountStatus;

  /** Optional bound email: enables email lookup at login and password recovery. */
  @Column({ type: 'varchar', length: 255, nullable: true, unique: true })
  email: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  email_verified_at: Date | null;

  @Column({ type: 'int', default: 0 })
  token_version: number;
}

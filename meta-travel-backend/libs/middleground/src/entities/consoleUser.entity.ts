import { AccountStatus, ConsoleRole } from '@travel/core';
import { Column, Entity } from 'typeorm';
import { BaseEntity } from './baseEntity';

@Entity({ name: 'console_user' })
export class ConsoleUser extends BaseEntity {
  @Column({ type: 'varchar', length: 64, unique: true })
  username: string;

  @Column({ name: 'password_hash', type: 'varchar', length: 255 })
  passwordHash: string;

  @Column({ type: 'varchar', length: 16, default: ConsoleRole.admin })
  role: ConsoleRole;

  @Column({ type: 'varchar', length: 16, default: AccountStatus.active })
  status: AccountStatus;

  /** Optional bound email: enables email lookup at login and password recovery. */
  @Column({ type: 'varchar', length: 255, nullable: true, unique: true })
  email: string | null;

  @Column({ name: 'email_verified_at', type: 'timestamptz', nullable: true })
  emailVerifiedAt: Date | null;

  @Column({ name: 'token_version', type: 'int', default: 0 })
  tokenVersion: number;
}

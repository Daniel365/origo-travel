import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from './baseEntity';

export enum EmailVerificationType {
  register = 'register',
  reset_password = 'reset_password',
  bind_email = 'bind_email',
  login = 'login',
}

@Entity({ name: 'email_captcha' })
@Index('IDX_EMAIL_CAPTCHA_EMAIL', ['email'])
@Index('IDX_EMAIL_CAPTCHA_TYPE', ['type'])
export class EmailCaptcha extends BaseEntity {
  @Column({ type: 'varchar', length: 255 })
  email: string;

  @Column({ type: 'varchar', length: 6 })
  code: string;

  @Column({ type: 'varchar', length: 32 })
  type: EmailVerificationType;

  @Column({ name: 'is_used', type: 'boolean', default: false })
  isUsed: boolean;

  @Column({ name: 'expires_at', type: 'timestamptz' })
  expiresAt: Date;

  @Column({ name: 'expires_timestamp', type: 'bigint' })
  expiresTimestamp: string;
}

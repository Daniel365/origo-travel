import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from './baseEntity';
import { DbNameEnum } from './dbName';

export enum EmailVerificationType {
  register = 'register',
  reset_password = 'reset_password',
  bind_email = 'bind_email',
  login = 'login',
}

@Entity({ name: DbNameEnum.commonEmailCaptcha })
@Index('IDX_EMAIL_CAPTCHA_EMAIL', ['email'])
@Index('IDX_EMAIL_CAPTCHA_TYPE', ['type'])
export class EmailCaptcha extends BaseEntity {
  @Column({ type: 'varchar', length: 255 })
  email: string;

  @Column({ type: 'varchar', length: 6 })
  code: string;

  @Column({ type: 'varchar', length: 32 })
  type: EmailVerificationType;

  @Column({ type: 'boolean', default: false })
  is_used: boolean;

  @Column({ type: 'timestamptz' })
  expires_at: Date;

  @Column({ type: 'bigint' })
  expires_timestamp: string;
}

import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from './baseEntity';
import { DbNameEnum } from './dbName';

/**
 * 外部第三方登录身份关联表（微信 openid 等）。
 * 主表 app_user 存档案与自有凭证（email/password/phone），第三方渠道身份统一挂在这里。
 */
@Entity({ name: DbNameEnum.appUserIdentity })
@Index('UQ_APP_USER_IDENTITY_PROVIDER_IDENTIFIER', ['provider', 'identifier'], { unique: true })
@Index('UQ_APP_USER_IDENTITY_USER_PROVIDER', ['user_id', 'provider'], { unique: true })
export class AppUserIdentity extends BaseEntity {
  @Column({ type: 'uuid' })
  user_id: string;

  @Column({ type: 'varchar', length: 32, default: 'wechat' })
  provider: string;

  /** 微信存 openid；其他外部渠道存渠道侧用户唯一标识 */
  @Column({ type: 'varchar', length: 128 })
  identifier: string;

  @Column({ type: 'varchar', length: 64, nullable: true })
  union_id: string | null;

  @Column({ type: 'varchar', length: 64, nullable: true })
  nickname: string | null;

  @Column({ type: 'timestamptz' })
  bound_at: Date;
}

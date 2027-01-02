import { AccountStatus } from '@travel/core';
import { Column, Entity } from 'typeorm';
import { BaseEntity } from './baseEntity';
import { DbNameEnum } from './dbName';

export enum AppRoleType {
  normal = 'normal',
  guest = 'guest',
}

export const APP_GUEST_ROLE_CODE = 'GUEST';

/** C 端业务角色（与会员套餐 plan 解耦；内置 GUEST 仅供访客身份使用）。 */
@Entity({ name: DbNameEnum.appRole })
export class AppRole extends BaseEntity {
  @Column({ type: 'varchar', length: 64, unique: true })
  code: string;

  @Column({ type: 'varchar', length: 64 })
  name: string;

  @Column({ type: 'varchar', length: 255, default: '' })
  description: string;

  @Column({ type: 'varchar', length: 16, default: AppRoleType.normal })
  type: AppRoleType;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  permissions: string[];

  @Column({ type: 'varchar', length: 16, default: AccountStatus.active })
  status: AccountStatus;

  @Column({ type: 'boolean', default: false })
  built_in: boolean;
}

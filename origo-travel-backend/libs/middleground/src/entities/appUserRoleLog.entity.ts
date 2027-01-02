import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from './baseEntity';
import { DbNameEnum } from './dbName';

/** 后台给用户变更 C 端角色的审计流水。 */
@Entity({ name: DbNameEnum.appUserRoleLog })
export class AppUserRoleLog extends BaseEntity {
  @Index()
  @Column({ type: 'uuid' })
  user_id: string;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  old_role_ids: string[];

  @Column({ type: 'jsonb', default: () => "'[]'" })
  new_role_ids: string[];

  @Column({ type: 'uuid' })
  operator_id: string;
}

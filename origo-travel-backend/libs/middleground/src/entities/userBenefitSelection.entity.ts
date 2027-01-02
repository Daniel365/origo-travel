import { Column, Entity, Index, Unique } from 'typeorm';
import { BaseEntity } from './baseEntity';
import { DbNameEnum } from './dbName';

@Entity({ name: DbNameEnum.appUserBenefitSelection })
@Unique(['user_id', 'benefit_id'])
export class UserBenefitSelection extends BaseEntity {
  @Index()
  @Column({ type: 'uuid' })
  user_id: string;

  @Column({ type: 'uuid' })
  benefit_id: string;
}

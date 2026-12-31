import { Column, Entity, Index, Unique } from 'typeorm';
import { BaseEntity } from './baseEntity';

@Entity({ name: 'user_benefit_selection' })
@Unique(['userId', 'benefitId'])
export class UserBenefitSelection extends BaseEntity {
  @Index()
  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @Column({ name: 'benefit_id', type: 'uuid' })
  benefitId: string;
}

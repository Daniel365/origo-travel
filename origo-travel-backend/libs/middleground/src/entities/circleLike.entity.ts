import { Column, Entity, Index, Unique } from 'typeorm';
import { BaseEntity } from './baseEntity';
import { DbNameEnum } from './dbName';

@Entity({ name: DbNameEnum.circleLike })
@Unique(['post_id', 'user_id'])
export class CircleLike extends BaseEntity {
  @Index()
  @Column({ type: 'uuid' })
  post_id: string;

  @Column({ type: 'uuid' })
  user_id: string;
}

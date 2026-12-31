import { Column, Entity, Index, Unique } from 'typeorm';
import { BaseEntity } from './baseEntity';

@Entity({ name: 'circle_favorite' })
@Unique(['postId', 'userId'])
export class CircleFavorite extends BaseEntity {
  @Index()
  @Column({ name: 'post_id', type: 'uuid' })
  postId: string;

  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;
}

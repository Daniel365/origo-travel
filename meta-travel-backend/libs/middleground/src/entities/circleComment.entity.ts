import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from './baseEntity';

export enum CircleCommentStatus {
  active = 'active',
  hidden = 'hidden',
}

@Entity({ name: 'circle_comment' })
export class CircleComment extends BaseEntity {
  @Index()
  @Column({ name: 'post_id', type: 'uuid' })
  postId: string;

  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @Column({ type: 'varchar', length: 1000 })
  content: string;

  @Column({ type: 'varchar', length: 16, default: CircleCommentStatus.active })
  status: CircleCommentStatus;
}

import { Injectable } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { CodedError, ErrorCode } from '@travel/core';
import {
  AppUser,
  CircleComment,
  CircleCommentReviewMethod,
  CircleCommentStatus,
  CircleFavorite,
  CircleLike,
  CirclePost,
  CirclePostStatus,
  CircleReviewMethod,
  NotificationOutboxRow,
  NotificationOutboxStatus,
} from '@travel/middleground';
import { DataSource, EntityManager, In, Repository } from 'typeorm';

export type CircleAuditDecision = 'approve' | 'reject';

export interface CircleAuditInput {
  decision: CircleAuditDecision;
  reason?: string;
}

function normalizeReason(reason?: string): string {
  const value = (reason ?? '').trim();
  return value ? value.slice(0, 64) : 'manual_rejected';
}

@Injectable()
export class CircleAdminService {
  constructor(
    @InjectRepository(CirclePost) private readonly posts: Repository<CirclePost>,
    @InjectRepository(CircleComment) private readonly comments: Repository<CircleComment>,
    @InjectRepository(CircleLike) private readonly likes: Repository<CircleLike>,
    @InjectRepository(CircleFavorite) private readonly favorites: Repository<CircleFavorite>,
    @InjectRepository(AppUser) private readonly users: Repository<AppUser>,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {}

  private async enqueueCommentNotice(comment: CircleComment, manager: EntityManager): Promise<void> {
    const outbox = manager.getRepository(NotificationOutboxRow);
    await outbox
      .createQueryBuilder()
      .insert()
      .into(NotificationOutboxRow)
      .values({
        topic: 'circle',
        payload: {
          type: 'comment',
          postId: comment.post_id,
          actorId: comment.user_id,
          commentId: comment.id,
          commentContent: comment.content,
        },
        dedupe_key: `comment:${comment.id}`,
        status: NotificationOutboxStatus.pending,
        max_attempts: 5,
      })
      .orIgnore()
      .execute();
  }

  async listPosts(status?: CirclePostStatus, type?: string) {
    const where: Record<string, unknown> = {};
    if (status) where.status = status;
    if (type) where.type = type;
    const posts = await this.posts.find({
      where: where,
      order: { created_at: 'DESC' },
      take: 200,
    });
    const authors = await this.users.find({
      where: { id: In(posts.map((p) => p.user_id)) },
      select: { id: true, nickname: true, email: true },
    });
    const byId = new Map(authors.map((u) => [u.id, u]));
    return posts.map((p) => ({
      ...p,
      author: byId.get(p.user_id) ?? { id: p.user_id, nickname: 'Traveler', email: '' },
    }));
  }

  async setStatus(id: string, status: CirclePostStatus) {
    const post = await this.posts.findOne({ where: { id } });
    if (!post) throw new CodedError({ code: ErrorCode.COMMON_NOT_FOUND });
    post.status = status;
    post.review_method = CircleReviewMethod.manual;
    post.audited_at = new Date();
    return this.posts.save(post);
  }

  /** 人工审核帖子：只允许处理待审核记录；并发重复审核只有一次生效 */
  async auditPost(id: string, input: CircleAuditInput) {
    const post = await this.posts.findOne({ where: { id } });
    if (!post) throw new CodedError({ code: ErrorCode.COMMON_NOT_FOUND });
    if (post.status !== CirclePostStatus.pending) {
      throw new CodedError({ code: ErrorCode.COMMON_VALIDATION_FAILED });
    }
    const patch: Partial<CirclePost> = {
      status: input.decision === 'approve' ? CirclePostStatus.active : CirclePostStatus.rejected,
      review_method: CircleReviewMethod.manual,
      audit_reason: input.decision === 'reject' ? normalizeReason(input.reason) : null,
      audited_at: new Date(),
    };
    const result = await this.posts.update({ id, status: CirclePostStatus.pending }, patch);
    if (!result.affected) throw new CodedError({ code: ErrorCode.COMMON_VALIDATION_FAILED });
    return this.posts.findOneOrFail({ where: { id } });
  }

  /** 人工审核评论：通过时补计数并补发帖子评论通知；拒绝不计数、不通知 */
  async auditComment(id: string, input: CircleAuditInput) {
    const comment = await this.comments.findOne({ where: { id } });
    if (!comment) throw new CodedError({ code: ErrorCode.COMMON_NOT_FOUND });
    if (comment.status !== CircleCommentStatus.pending) {
      throw new CodedError({ code: ErrorCode.COMMON_VALIDATION_FAILED });
    }
    const approved = input.decision === 'approve';
    const patch: Partial<CircleComment> = {
      status: approved ? CircleCommentStatus.active : CircleCommentStatus.rejected,
      review_method: CircleCommentReviewMethod.manual,
      audit_reason: approved ? null : normalizeReason(input.reason),
      audited_at: new Date(),
    };
    await this.dataSource.transaction(async (manager) => {
      const comments = manager.getRepository(CircleComment);
      const result = await comments.update({ id, status: CircleCommentStatus.pending }, patch);
      if (!result.affected) throw new CodedError({ code: ErrorCode.COMMON_VALIDATION_FAILED });
      if (approved) {
        await manager.getRepository(CirclePost).increment({ id: comment.post_id }, 'comment_count', 1);
        await this.enqueueCommentNotice({ ...comment, ...patch }, manager);
      }
    });
    return this.comments.findOneOrFail({ where: { id } });
  }

  async removePost(id: string) {
    const post = await this.posts.findOne({ where: { id } });
    if (!post) throw new CodedError({ code: ErrorCode.COMMON_NOT_FOUND });
    await Promise.all([
      this.likes.delete({ post_id: id }),
      this.favorites.delete({ post_id: id }),
      this.comments.delete({ post_id: id }),
    ]);
    await this.posts.remove(post);
    return { success: true };
  }

  async listComments(postId?: string, status?: CircleCommentStatus) {
    const where: Record<string, unknown> = {};
    if (postId) where.post_id = postId;
    if (status) where.status = status;
    const comments = await this.comments.find({
      where,
      order: { created_at: 'DESC' },
      take: 300,
    });
    const authors = await this.users.find({
      where: { id: In(comments.map((c) => c.user_id)) },
      select: { id: true, nickname: true },
    });
    const byId = new Map(authors.map((u) => [u.id, u]));
    return comments.map((c) => ({
      ...c,
      author: byId.get(c.user_id) ?? { id: c.user_id, nickname: 'Traveler' },
    }));
  }

  async removeComment(id: string) {
    const comment = await this.comments.findOne({ where: { id } });
    if (!comment) throw new CodedError({ code: ErrorCode.COMMON_NOT_FOUND });
    await this.comments.remove(comment);
    await this.posts.decrement({ id: comment.post_id }, 'comment_count', 1);
    return { success: true };
  }
}

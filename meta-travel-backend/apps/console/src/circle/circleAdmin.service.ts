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
          postId: comment.postId,
          actorId: comment.userId,
          commentId: comment.id,
          commentContent: comment.content,
        },
        dedupeKey: `comment:${comment.id}`,
        status: NotificationOutboxStatus.pending,
        maxAttempts: 5,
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
      order: { createdAt: 'DESC' },
      take: 200,
    });
    const authors = await this.users.find({
      where: { id: In(posts.map((p) => p.userId)) },
      select: { id: true, nickname: true, email: true },
    });
    const byId = new Map(authors.map((u) => [u.id, u]));
    return posts.map((p) => ({
      ...p,
      author: byId.get(p.userId) ?? { id: p.userId, nickname: 'Traveler', email: '' },
    }));
  }

  async setStatus(id: string, status: CirclePostStatus) {
    const post = await this.posts.findOne({ where: { id } });
    if (!post) throw new CodedError({ code: ErrorCode.COMMON_NOT_FOUND });
    post.status = status;
    post.reviewMethod = CircleReviewMethod.manual;
    post.auditedAt = new Date();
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
      reviewMethod: CircleReviewMethod.manual,
      auditReason: input.decision === 'reject' ? normalizeReason(input.reason) : null,
      auditedAt: new Date(),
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
      reviewMethod: CircleCommentReviewMethod.manual,
      auditReason: approved ? null : normalizeReason(input.reason),
      auditedAt: new Date(),
    };
    await this.dataSource.transaction(async (manager) => {
      const comments = manager.getRepository(CircleComment);
      const result = await comments.update({ id, status: CircleCommentStatus.pending }, patch);
      if (!result.affected) throw new CodedError({ code: ErrorCode.COMMON_VALIDATION_FAILED });
      if (approved) {
        await manager.getRepository(CirclePost).increment({ id: comment.postId }, 'commentCount', 1);
        await this.enqueueCommentNotice({ ...comment, ...patch }, manager);
      }
    });
    return this.comments.findOneOrFail({ where: { id } });
  }

  async removePost(id: string) {
    const post = await this.posts.findOne({ where: { id } });
    if (!post) throw new CodedError({ code: ErrorCode.COMMON_NOT_FOUND });
    await Promise.all([
      this.likes.delete({ postId: id }),
      this.favorites.delete({ postId: id }),
      this.comments.delete({ postId: id }),
    ]);
    await this.posts.remove(post);
    return { success: true };
  }

  async listComments(postId?: string, status?: CircleCommentStatus) {
    const where: Record<string, unknown> = {};
    if (postId) where.postId = postId;
    if (status) where.status = status;
    const comments = await this.comments.find({
      where,
      order: { createdAt: 'DESC' },
      take: 300,
    });
    const authors = await this.users.find({
      where: { id: In(comments.map((c) => c.userId)) },
      select: { id: true, nickname: true },
    });
    const byId = new Map(authors.map((u) => [u.id, u]));
    return comments.map((c) => ({
      ...c,
      author: byId.get(c.userId) ?? { id: c.userId, nickname: 'Traveler' },
    }));
  }

  async removeComment(id: string) {
    const comment = await this.comments.findOne({ where: { id } });
    if (!comment) throw new CodedError({ code: ErrorCode.COMMON_NOT_FOUND });
    await this.comments.remove(comment);
    await this.posts.decrement({ id: comment.postId }, 'commentCount', 1);
    return { success: true };
  }
}

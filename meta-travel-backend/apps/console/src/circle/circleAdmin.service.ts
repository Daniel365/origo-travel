import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { CodedError, ErrorCode } from '@travel/core';
import {
  AppUser,
  CircleComment,
  CircleFavorite,
  CircleLike,
  CirclePost,
  CirclePostStatus,
} from '@travel/middleground';
import { In, Repository } from 'typeorm';

@Injectable()
export class CircleAdminService {
  constructor(
    @InjectRepository(CirclePost) private readonly posts: Repository<CirclePost>,
    @InjectRepository(CircleComment) private readonly comments: Repository<CircleComment>,
    @InjectRepository(CircleLike) private readonly likes: Repository<CircleLike>,
    @InjectRepository(CircleFavorite) private readonly favorites: Repository<CircleFavorite>,
    @InjectRepository(AppUser) private readonly users: Repository<AppUser>,
  ) {}

  async listPosts(status?: CirclePostStatus, type?: string) {
    const where: Record<string, unknown> = {};
    if (status) where.status = status;
    if (type) where.type = type;
    const posts = await this.posts.find({
      where: where as never,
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
    return this.posts.save(post);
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

  async listComments(postId?: string) {
    const comments = await this.comments.find({
      where: postId ? { postId } : {},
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

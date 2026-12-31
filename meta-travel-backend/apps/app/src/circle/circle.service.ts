import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { CodedError, ErrorCode, visibleOptions } from '@travel/core';
import {
  AppUser,
  CircleComment,
  CircleCommentStatus,
  CircleFavorite,
  CircleLike,
  CirclePlanSnapshot,
  CirclePost,
  CirclePostStatus,
  CirclePostType,
  SiteConfigService,
  Trip,
} from '@travel/middleground';
import { In, Repository } from 'typeorm';
import { CreateCommentDto, CreatePostDto } from './circle.dto';

export interface CircleQuery {
  userId?: string;
  page?: number;
  pageSize?: number;
  type?: string;
  destinationCode?: string;
  keyword?: string;
}

@Injectable()
export class CircleService {
  constructor(
    @InjectRepository(CirclePost) private readonly posts: Repository<CirclePost>,
    @InjectRepository(CircleComment) private readonly comments: Repository<CircleComment>,
    @InjectRepository(CircleLike) private readonly likes: Repository<CircleLike>,
    @InjectRepository(CircleFavorite) private readonly favoriteRows: Repository<CircleFavorite>,
    @InjectRepository(AppUser) private readonly users: Repository<AppUser>,
    @InjectRepository(Trip) private readonly trips: Repository<Trip>,
    private readonly siteConfig: SiteConfigService,
  ) {}

  private async authorMap(userIds: string[]) {
    if (!userIds.length) return new Map<string, { id: string; nickname: string }>();
    const users = await this.users.find({
      where: { id: In([...new Set(userIds)]) },
      select: { id: true, nickname: true },
    });
    return new Map(users.map((u) => [u.id, { id: u.id, nickname: u.nickname || 'Traveler' }]));
  }

  private async decorate(posts: CirclePost[], viewerId?: string) {
    const ids = posts.map((p) => p.id);
    const [authors, likedRows, favRows] = await Promise.all([
      this.authorMap(posts.map((p) => p.userId)),
      viewerId && ids.length
        ? this.likes.find({ where: { userId: viewerId, postId: In(ids) }, select: { postId: true } })
        : Promise.resolve([]),
      viewerId && ids.length
        ? this.favoriteRows.find({ where: { userId: viewerId, postId: In(ids) }, select: { postId: true } })
        : Promise.resolve([]),
    ]);
    const liked = new Set(likedRows.map((r) => r.postId));
    const favorited = new Set(favRows.map((r) => r.postId));
    return posts.map((post) => ({
      ...post,
      author: authors.get(post.userId) ?? { id: post.userId, nickname: 'Traveler' },
      liked: liked.has(post.id),
      favorited: favorited.has(post.id),
      likedByMe: liked.has(post.id),
      favoritedByMe: favorited.has(post.id),
      mine: viewerId === post.userId,
    }));
  }

  async list(query: CircleQuery) {
    const page = Math.max(1, query.page ?? 1);
    const pageSize = Math.min(50, Math.max(1, query.pageSize ?? 12));
    const qb = this.posts
      .createQueryBuilder('p')
      .where('p.status = :status', { status: CirclePostStatus.active });
    if (query.type) qb.andWhere('p.type = :type', { type: query.type });
    if (query.destinationCode) {
      qb.andWhere('p.destination_code = :destinationCode', {
        destinationCode: query.destinationCode,
      });
    }
    if (query.keyword?.trim()) {
      qb.andWhere('(p.title ILIKE :kw OR p.content ILIKE :kw OR p.plan_snapshot::text ILIKE :kw)', {
        kw: `%${query.keyword.trim()}%`,
      });
    }
    const [items, total] = await qb
      .orderBy('p.created_at', 'DESC')
      .skip((page - 1) * pageSize)
      .take(pageSize)
      .getManyAndCount();
    const decorated = await this.decorate(items, query.userId);
    return { items: decorated, total, page, pageSize };
  }

  async favorites(userId: string, page = 1, pageSize = 12) {
    const take = Math.min(50, Math.max(1, pageSize));
    const current = Math.max(1, page);
    const rows = await this.favoriteRows.find({
      where: { userId },
      order: { createdAt: 'DESC' },
      skip: (current - 1) * take,
      take,
    });
    const ids = rows.map((r) => r.postId);
    const posts = ids.length
      ? await this.posts.find({ where: { id: In(ids) } })
      : [];
    const byId = new Map(posts.map((p) => [p.id, p]));
    const ordered = ids.map((id) => byId.get(id)).filter((p): p is CirclePost => Boolean(p));
    const decorated = await this.decorate(ordered, userId);
    return { items: decorated, total: rows.length, page: current, pageSize: take };
  }

  async detail(id: string, viewerId?: string) {
    const post = await this.posts.findOne({ where: { id } });
    if (!post || post.status === CirclePostStatus.hidden) {
      throw new CodedError({ code: ErrorCode.COMMON_NOT_FOUND });
    }
    const [decorated] = await this.decorate([post], viewerId);
    const comments = await this.comments.find({
      where: { postId: id, status: CircleCommentStatus.active },
      order: { createdAt: 'ASC' },
    });
    const authors = await this.authorMap(comments.map((c) => c.userId));
    return {
      ...decorated,
      comments: comments.map((c) => ({
        ...c,
        author: authors.get(c.userId) ?? { id: c.userId, nickname: 'Traveler' },
        mine: viewerId === c.userId,
      })),
    };
  }

  async create(userId: string, dto: CreatePostDto) {
    const catalog = await this.siteConfig.getOptions();
    const allowedTypes = visibleOptions({ options: catalog.circleTypes }).map((item) => item.code);
    if (!allowedTypes.includes(dto.type)) {
      throw new CodedError({ code: ErrorCode.COMMON_VALIDATION_FAILED });
    }
    let planSnapshot: CirclePlanSnapshot | null = null;
    let destinationCode = dto.destinationCode ?? null;
    if (dto.tripId) {
      const trip = await this.trips.findOne({ where: { id: dto.tripId, userId } });
      if (!trip) throw new CodedError({ code: ErrorCode.TRIP_NOT_FOUND });
      planSnapshot = {
        title: trip.title,
        destinationCode: trip.destinationCode,
        days: trip.days?.length ?? 0,
        startDate: trip.startDate,
        totalCny: trip.budget?.totalCny,
      };
      destinationCode = trip.destinationCode;
      if (!dto.title) dto.title = trip.title;
    }
    const post = this.posts.create({
      userId,
      type: dto.type as CirclePostType,
      title: dto.title ?? '',
      content: dto.content ?? '',
      tripId: dto.tripId ?? null,
      destinationCode,
      planSnapshot,
      images: dto.images ?? [],
      tags: dto.tags ?? [],
    });
    const saved = await this.posts.save(post);
    return this.detail(saved.id, userId);
  }

  async remove(userId: string, id: string) {
    const post = await this.posts.findOne({ where: { id } });
    if (!post) throw new CodedError({ code: ErrorCode.COMMON_NOT_FOUND });
    if (post.userId !== userId) throw new CodedError({ code: ErrorCode.COMMON_FORBIDDEN });
    await Promise.all([
      this.likes.delete({ postId: id }),
      this.favoriteRows.delete({ postId: id }),
      this.comments.delete({ postId: id }),
    ]);
    await this.posts.remove(post);
    return { success: true };
  }

  async like(userId: string, postId: string, liked: boolean) {
    await this.assertActivePost(postId);
    const existing = await this.likes.findOne({ where: { userId, postId } });
    if (liked && !existing) {
      await this.likes.save(this.likes.create({ userId, postId }));
      await this.posts.increment({ id: postId }, 'likeCount', 1);
    } else if (!liked && existing) {
      await this.likes.remove(existing);
      await this.posts.decrement({ id: postId }, 'likeCount', 1);
    }
    return this.detail(postId, userId);
  }

  async favorite(userId: string, postId: string, favorited: boolean) {
    await this.assertActivePost(postId);
    const existing = await this.favoriteRows.findOne({ where: { userId, postId } });
    if (favorited && !existing) {
      await this.favoriteRows.save(this.favoriteRows.create({ userId, postId }));
      await this.posts.increment({ id: postId }, 'favoriteCount', 1);
    } else if (!favorited && existing) {
      await this.favoriteRows.remove(existing);
      await this.posts.decrement({ id: postId }, 'favoriteCount', 1);
    }
    return this.detail(postId, userId);
  }

  async addComment(userId: string, postId: string, dto: CreateCommentDto) {
    await this.assertActivePost(postId);
    const comment = await this.comments.save(
      this.comments.create({ postId, userId, content: dto.content.trim() }),
    );
    await this.posts.increment({ id: postId }, 'commentCount', 1);
    return this.detail(postId, userId).then((detail) => ({ comment, detail }));
  }

  async removeComment(userId: string, commentId: string) {
    const comment = await this.comments.findOne({ where: { id: commentId } });
    if (!comment) throw new CodedError({ code: ErrorCode.COMMON_NOT_FOUND });
    if (comment.userId !== userId) throw new CodedError({ code: ErrorCode.COMMON_FORBIDDEN });
    await this.comments.remove(comment);
    await this.posts.decrement({ id: comment.postId }, 'commentCount', 1);
    return { success: true };
  }

  private async assertActivePost(postId: string) {
    const post = await this.posts.findOne({ where: { id: postId } });
    if (!post || post.status === CirclePostStatus.hidden) {
      throw new CodedError({ code: ErrorCode.COMMON_NOT_FOUND });
    }
    return post;
  }
}

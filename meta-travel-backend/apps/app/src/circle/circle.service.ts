import { Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { CodedError, ErrorCode, visibleOptions } from '@travel/core';
import {
  AgentClient,
  AppUser,
  SYSTEM_CONFIG_KEYS,
  SystemConfigService,
  buildCircleAccessConfigFromDb,
  CircleComment,
  CircleCommentReviewMethod,
  CircleCommentRiskLevel,
  CircleCommentStatus,
  CircleFavorite,
  CircleLike,
  CirclePlanSnapshot,
  CirclePost,
  CirclePostStatus,
  CirclePostType,
  CircleReviewMethod,
  CircleRiskLevel,
  SiteConfigService,
  Trip,
} from '@travel/middleground';
import { DataSource, EntityManager, In, Repository } from 'typeorm';
import { NotificationService } from '../notification/notification.service';
import { CreateCommentDto, CreatePostDto } from './circle.dto';

interface AuditOutcome {
  decision: 'approve' | 'reject' | 'manual';
  riskLevel: CircleRiskLevel;
  riskType: string | null;
  matchedWords: string[];
  matchedRules: string[];
  auditReason: string | null;
}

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
  private readonly logger = new Logger(CircleService.name);

  constructor(
    @InjectRepository(CirclePost) private readonly posts: Repository<CirclePost>,
    @InjectRepository(CircleComment) private readonly comments: Repository<CircleComment>,
    @InjectRepository(CircleLike) private readonly likes: Repository<CircleLike>,
    @InjectRepository(CircleFavorite) private readonly favoriteRows: Repository<CircleFavorite>,
    @InjectRepository(AppUser) private readonly users: Repository<AppUser>,
    @InjectRepository(Trip) private readonly trips: Repository<Trip>,
    private readonly siteConfig: SiteConfigService,
    private readonly notifications: NotificationService,
    private readonly agentClient: AgentClient,
    private readonly systemConfig: SystemConfigService,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {}

  /** 未登录访客可见条数上限，来自 system-config / circle_access（默认 3） */
  private async guestPostLimit(): Promise<number> {
    const stored = await this.systemConfig.getConfig({ key: SYSTEM_CONFIG_KEYS.circleAccess });
    return buildCircleAccessConfigFromDb({ stored }).guestPostLimit;
  }

  /** 调 Agent 判定；引擎不可用 / 协议异常一律转人工，绝不自动放行 */
  private async judgeAudit(
    scene: 'circle_post' | 'circle_comment',
    fields: Record<string, string>,
  ): Promise<AuditOutcome> {
    const requestId = randomUUID();
    let result = null;
    try {
      result = await this.agentClient.auditContent({ request: { scene, fields, requestId } });
    } catch (err) {
      this.logger.warn(`audit call failed requestId=${requestId}: ${String(err)}`);
    }
    if (!result) {
      return {
        decision: 'manual',
        riskLevel: CircleRiskLevel.none,
        riskType: null,
        matchedWords: [],
        matchedRules: [],
        auditReason: 'audit_unavailable',
      };
    }
    return {
      decision: result.decision,
      riskLevel: result.riskLevel as CircleRiskLevel,
      riskType: result.riskType,
      matchedWords: result.matchedWords,
      matchedRules: result.matchedRules,
      auditReason: result.decision === 'reject' ? (result.riskType ?? 'other') : null,
    };
  }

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
        ? this.likes.find({
            where: { userId: viewerId, postId: In(ids) },
            select: { postId: true },
          })
        : Promise.resolve([]),
      viewerId && ids.length
        ? this.favoriteRows.find({
            where: { userId: viewerId, postId: In(ids) },
            select: { postId: true },
          })
        : Promise.resolve([]),
    ]);
    const tripIds = [
      ...new Set(posts.map((p) => p.tripId).filter((id): id is string => Boolean(id))),
    ];
    const tripRows = tripIds.length
      ? await this.trips.find({
          where: { id: In(tripIds) },
          select: { id: true, visibility: true },
        })
      : [];
    const tripVis = new Map(tripRows.map((t) => [t.id, t.visibility]));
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
      tripPublic: Boolean(viewerId) && post.tripId ? tripVis.get(post.tripId) === 'public' : false,
    }));
  }

  async list(query: CircleQuery) {
    const isGuest = !query.userId;
    const guestLimit = isGuest ? await this.guestPostLimit() : undefined;
    const page = isGuest ? 1 : Math.max(1, query.page ?? 1);
    const pageSize = isGuest
      ? guestLimit!
      : Math.min(50, Math.max(1, query.pageSize ?? 12));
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
    return {
      items: decorated,
      total: isGuest ? Math.min(total, guestLimit!) : total,
      page,
      pageSize,
      ...(isGuest ? { guestLimit } : {}),
    };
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
      ? await this.posts.find({ where: { id: In(ids), status: CirclePostStatus.active } })
      : [];
    const byId = new Map(posts.map((p) => [p.id, p]));
    const ordered = ids.map((id) => byId.get(id)).filter((p): p is CirclePost => Boolean(p));
    const decorated = await this.decorate(ordered, userId);
    return { items: decorated, total: rows.length, page: current, pageSize: take };
  }

  async detail(id: string, viewerId?: string) {
    // 未登录不可查看圈子详情（含圈友分享的行程快照与评论）
    if (!viewerId) {
      throw new CodedError({ code: ErrorCode.COMMON_UNAUTHORIZED });
    }
    const post = await this.posts.findOne({ where: { id } });
    if (!post || post.status === CirclePostStatus.hidden) {
      throw new CodedError({ code: ErrorCode.COMMON_NOT_FOUND });
    }
    // 待审 / 已拒绝只有作者本人可见，其他人按不存在处理
    if (post.status !== CirclePostStatus.active && viewerId !== post.userId) {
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
    // 不指定类型 = 自由发布；显式指定时仍须是后台启用的圈子类型
    const type = dto.type?.trim() || CirclePostType.general;
    if (type !== CirclePostType.general && !allowedTypes.includes(type)) {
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
      // 随帖选择公开/不公开：只动本人行程，不传时保持行程原状态
      if (dto.tripPublic !== undefined) {
        const next = dto.tripPublic ? 'public' : 'private';
        if (trip.visibility !== next) {
          await this.trips.update(
            { id: trip.id, userId },
            { visibility: next as Trip['visibility'] },
          );
        }
      }
      if (!dto.title) dto.title = trip.title;
    }
    const audit = await this.judgeAudit('circle_post', {
      title: dto.title ?? '',
      content: dto.content ?? '',
      tags: (dto.tags ?? []).join(' '),
    });
    const status =
      audit.decision === 'approve'
        ? CirclePostStatus.active
        : audit.decision === 'reject'
          ? CirclePostStatus.rejected
          : CirclePostStatus.pending;
    const post = this.posts.create({
      userId,
      type,
      title: dto.title ?? '',
      content: dto.content ?? '',
      tripId: dto.tripId ?? null,
      destinationCode,
      planSnapshot,
      images: dto.images ?? [],
      tags: dto.tags ?? [],
      status,
      reviewMethod: CircleReviewMethod.auto,
      riskLevel: audit.riskLevel,
      riskType: audit.riskType,
      matchedWords: audit.matchedWords,
      matchedRules: audit.matchedRules,
      auditReason: audit.auditReason,
      auditedAt: new Date(),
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
    await this.dataSource.transaction(async (manager) => {
      const likes = manager.getRepository(CircleLike);
      const posts = manager.getRepository(CirclePost);
      const existing = await likes.findOne({ where: { userId, postId } });
      if (liked && !existing) {
        await likes.save(likes.create({ userId, postId }));
        await posts.increment({ id: postId }, 'likeCount', 1);
        await this.notifications.enqueueCircleEvent(
          { type: 'like', postId, actorId: userId },
          manager,
        );
      } else if (!liked && existing) {
        await likes.remove(existing);
        await posts.decrement({ id: postId }, 'likeCount', 1);
      }
    });
    this.notifications.kick();
    return this.detail(postId, userId);
  }

  async favorite(userId: string, postId: string, favorited: boolean) {
    await this.assertActivePost(postId);
    await this.dataSource.transaction(async (manager) => {
      const favorites = manager.getRepository(CircleFavorite);
      const posts = manager.getRepository(CirclePost);
      const existing = await favorites.findOne({ where: { userId, postId } });
      if (favorited && !existing) {
        await favorites.save(favorites.create({ userId, postId }));
        await posts.increment({ id: postId }, 'favoriteCount', 1);
        await this.notifications.enqueueCircleEvent(
          { type: 'favorite', postId, actorId: userId },
          manager,
        );
      } else if (!favorited && existing) {
        await favorites.remove(existing);
        await posts.decrement({ id: postId }, 'favoriteCount', 1);
      }
    });
    this.notifications.kick();
    return this.detail(postId, userId);
  }

  async addComment(userId: string, postId: string, dto: CreateCommentDto) {
    await this.assertActivePost(postId);
    const content = dto.content.trim();
    const audit = await this.judgeAudit('circle_comment', { content });
    const approved = audit.decision === 'approve';
    const status = approved
      ? CircleCommentStatus.active
      : audit.decision === 'reject'
        ? CircleCommentStatus.rejected
        : CircleCommentStatus.pending;
    const auditFields = {
      status,
      reviewMethod: CircleCommentReviewMethod.auto,
      riskLevel: audit.riskLevel as unknown as CircleCommentRiskLevel,
      riskType: audit.riskType,
      matchedWords: audit.matchedWords,
      matchedRules: audit.matchedRules,
      auditReason: audit.auditReason,
      auditedAt: new Date(),
    };
    let comment!: CircleComment;
    if (approved) {
      await this.dataSource.transaction(async (manager: EntityManager) => {
        const comments = manager.getRepository(CircleComment);
        const posts = manager.getRepository(CirclePost);
        comment = await comments.save(comments.create({ postId, userId, content, ...auditFields }));
        await posts.increment({ id: postId }, 'commentCount', 1);
        await this.notifications.enqueueCircleEvent(
          {
            type: 'comment',
            postId,
            actorId: userId,
            commentId: comment.id,
            commentContent: comment.content,
          },
          manager,
        );
      });
      this.notifications.kick();
    } else {
      // 待审 / 被拒评论不计数、不通知，等待人工审核或作者修改
      comment = await this.comments.save(
        this.comments.create({ postId, userId, content, ...auditFields }),
      );
    }
    const detail = await this.detail(postId, userId);
    return { comment, detail };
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

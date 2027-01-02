import {
  Inject,
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnModuleDestroy,
  OnModuleInit,
  Optional,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'node:crypto';
import { hostname } from 'node:os';
import { CodedError, ErrorCode } from '@travel/core';
import {
  AppUser,
  CirclePost,
  MessageTemplate,
  MessageTemplateTranslation,
  MessageTemplateTranslations,
  Notification,
  NotificationExtra,
  NotificationOutboxRow,
  NotificationOutboxStatus,
  NotificationPreference,
  NotificationType,
  WechatDeliveryStatus,
} from '@travel/middleground';
import { DataSource, EntityManager, IsNull, Repository } from 'typeorm';
import { NotificationListQueryDto, UpdateNotificationPreferencesDto } from './notification.dto';
import { WechatTemplateService } from './wechat-template.service';

/** 实时发射器注入 token（由 realtime 模块提供；未提供时通知服务静默跳过实时推送） */
export const REALTIME_PUSH = 'REALTIME_PUSH';

export interface RealtimePushTarget {
  emitToUser(userId: string, event: string, payload: unknown): void;
}

export type CircleNotificationKind = 'like' | 'favorite' | 'comment';

export interface CircleNotificationEvent {
  type: CircleNotificationKind;
  postId: string;
  actorId: string;
  commentId?: string;
  commentContent?: string;
}

export interface SystemNoticeInput {
  userId: string;
  content: string;
  title?: string;
  extra?: Partial<NotificationExtra>;
  dedupeKey?: string;
}

export interface NotificationItem {
  id: string;
  type: string;
  title: string;
  content: string;
  read: boolean;
  read_at: string | null;
  post_id: string | null;
  comment_id: string | null;
  extra: NotificationExtra;
  created_at: string;
}

interface ResolvedTemplate {
  code: string;
  name: string;
  translations: MessageTemplateTranslations;
  wechat_template_id: string | null;
  wechat_page: string | null;
  wechat_data: Record<string, string>;
  enabled: boolean;
  wechat_enabled: boolean;
}

type PreferenceBooleanKey =
  'like_enabled' | 'favorite_enabled' | 'comment_enabled' | 'system_enabled' | 'wechat_enabled';

const PLACEHOLDER_PATTERN = /\{(actor|postTitle|excerpt|comment|time|postId)\}/g;

const REALTIME_EVENT_TYPE: Record<CircleNotificationKind, string> = {
  like: 'circle.like',
  favorite: 'circle.favorite',
  comment: 'circle.comment',
};

const PREFERENCE_KEY_BY_TYPE: Record<CircleNotificationKind, PreferenceBooleanKey> = {
  like: 'like_enabled',
  favorite: 'favorite_enabled',
  comment: 'comment_enabled',
};

/** 默认模板：既用于启动 seed，也用于模板表缺 code 时的内置兜底（文案与文档 §5 一致） */
const DEFAULT_MESSAGE_TEMPLATES: ResolvedTemplate[] = [
  {
    code: 'circle.like',
    name: '圈子点赞',
    translations: {
      'zh-Hans': { title: '{actor} 赞了你的动态', content: '{excerpt}' },
      'zh-Hant': { title: '{actor} 讚了你的動態', content: '{excerpt}' },
      en: { title: '{actor} liked your post', content: '{excerpt}' },
    },
    wechat_template_id: null,
    wechat_page: null,
    wechat_data: { thing1: '{actor}', thing2: '{excerpt}', time3: '{time}' },
    enabled: true,
    wechat_enabled: true,
  },
  {
    code: 'circle.favorite',
    name: '圈子收藏',
    translations: {
      'zh-Hans': { title: '{actor} 收藏了你的动态', content: '{excerpt}' },
      'zh-Hant': { title: '{actor} 收藏了你的動態', content: '{excerpt}' },
      en: { title: '{actor} favorited your post', content: '{excerpt}' },
    },
    wechat_template_id: null,
    wechat_page: null,
    wechat_data: { thing1: '{actor}', thing2: '{excerpt}', time3: '{time}' },
    enabled: true,
    wechat_enabled: true,
  },
  {
    code: 'circle.comment',
    name: '圈子评论',
    translations: {
      'zh-Hans': { title: '{actor} 评论了你的动态', content: '{comment}' },
      'zh-Hant': { title: '{actor} 評論了你的動態', content: '{comment}' },
      en: { title: '{actor} commented on your post', content: '{comment}' },
    },
    wechat_template_id: null,
    wechat_page: null,
    wechat_data: { thing1: '{actor}', thing2: '{comment}', time3: '{time}' },
    enabled: true,
    wechat_enabled: true,
  },
  {
    code: 'system.notice',
    name: '系统通知',
    translations: {
      'zh-Hans': { title: '系统通知', content: '{excerpt}' },
      'zh-Hant': { title: '系統通知', content: '{excerpt}' },
      en: { title: 'System notification', content: '{excerpt}' },
    },
    wechat_template_id: null,
    wechat_page: null,
    wechat_data: { thing1: '{excerpt}', time3: '{time}' },
    enabled: true,
    wechat_enabled: true,
  },
];

interface OutboxJob {
  id: string;
  topic: string;
  payload: Record<string, unknown>;
  dedupeKey: string | null;
  attempts: number;
  maxAttempts: number;
}

interface RawOutboxRow {
  id: string;
  topic: string;
  payload: unknown;
  dedupe_key: string | null;
  attempts: number;
  max_attempts: number;
}

@Injectable()
export class NotificationService implements OnModuleInit, OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(NotificationService.name);
  private readonly workerId = `${hostname()}:${process.pid}:${randomUUID().slice(0, 8)}`;
  private relayTimer?: NodeJS.Timeout;
  private relayStarted = false;
  private ticking = false;
  private tickAgain = false;

  constructor(
    @InjectRepository(Notification) private readonly notifications: Repository<Notification>,
    @InjectRepository(NotificationPreference)
    private readonly preferences: Repository<NotificationPreference>,
    @InjectRepository(MessageTemplate) private readonly templates: Repository<MessageTemplate>,
    @InjectRepository(AppUser) private readonly users: Repository<AppUser>,
    @InjectRepository(CirclePost) private readonly posts: Repository<CirclePost>,
    private readonly wechat: WechatTemplateService,
    @InjectRepository(NotificationOutboxRow)
    private readonly outbox: Repository<NotificationOutboxRow>,
    @InjectDataSource()
    private readonly dataSource: DataSource,
    @Optional()
    @Inject(REALTIME_PUSH)
    private readonly realtimePush?: RealtimePushTarget,
  ) {}

  /** 启动时幂等补齐默认模板：已存在的 code 不覆盖（保留运营修改） */
  async onModuleInit(): Promise<void> {
    try {
      await this.seedDefaultTemplates();
    } catch (err) {
      this.logger.warn(`message template seed skipped: ${this.describeError(err)}`);
    }
  }

  /** Socket.IO 已挂载后再启动 relay，避免首批实时推送打在未就绪通道上 */
  onApplicationBootstrap(): void {
    if (this.relayStarted) {
      return;
    }
    this.relayStarted = true;
    const pollMs = this.envInt('NOTIFICATION_OUTBOX_POLL_MS', 1000);
    this.relayTimer = setInterval(
      () => {
        this.kick();
      },
      Math.max(200, pollMs),
    );
    this.relayTimer.unref?.();
    this.kick();
  }

  onModuleDestroy(): void {
    this.relayStarted = false;
    if (this.relayTimer) {
      clearInterval(this.relayTimer);
      this.relayTimer = undefined;
    }
  }

  private envInt(name: string, fallback: number): number {
    const parsed = Number(process.env[name]);
    if (Number.isFinite(parsed) && parsed > 0) {
      return Math.floor(parsed);
    }
    return fallback;
  }

  async seedDefaultTemplates(): Promise<void> {
    for (const tpl of DEFAULT_MESSAGE_TEMPLATES) {
      await this.templates
        .createQueryBuilder()
        .insert()
        .into(MessageTemplate)
        .values({
          code: tpl.code,
          name: tpl.name,
          translations: tpl.translations,
          wechat_template_id: tpl.wechat_template_id,
          wechat_page: tpl.wechat_page,
          wechat_data: tpl.wechat_data,
          enabled: tpl.enabled,
          wechat_enabled: tpl.wechat_enabled,
        })
        .orIgnore()
        .execute();
    }
  }

  async list(userId: string, query: NotificationListQueryDto) {
    let page = 1;
    if (query.page && query.page > 0) {
      page = Math.floor(query.page);
    }
    let pageSize = 20;
    if (query.page_size && query.page_size > 0) {
      pageSize = Math.floor(query.page_size);
    }
    if (pageSize > 50) {
      pageSize = 50;
    }
    const qb = this.notifications.createQueryBuilder('n').where('n.user_id = :userId', { userId });
    if (query.type) {
      qb.andWhere('n.type = :type', { type: query.type });
    }
    if (query.unread_only === true) {
      qb.andWhere('n.read_at IS NULL');
    }
    const [rows, total] = await qb
      .orderBy('n.created_at', 'DESC')
      .skip((page - 1) * pageSize)
      .take(pageSize)
      .getManyAndCount();
    const unreadCount = await this.countUnread(userId);
    return {
      list: rows.map((row) => this.toItem(row)),
      total,
      page,
      page_size: pageSize,
      unread_count: unreadCount,
    };
  }

  async unreadCount(userId: string): Promise<{ count: number }> {
    return { count: await this.countUnread(userId) };
  }

  /** 标记单条已读；不存在或非本人统一按 NOTIFICATION_NOT_FOUND 处理 */
  async markRead(userId: string, id: string): Promise<{ id: string; unread_count: number }> {
    const row = await this.notifications.findOne({ where: { id, user_id: userId } });
    if (!row) {
      throw new CodedError({ code: ErrorCode.NOTIFICATION_NOT_FOUND });
    }
    if (!row.read_at) {
      const readAt = new Date();
      await this.notifications.update({ id: row.id, user_id: userId }, { read_at: readAt });
      row.read_at = readAt;
    }
    return { id: row.id, unread_count: await this.countUnread(userId) };
  }

  async markAllRead(userId: string): Promise<{ unread_count: number }> {
    await this.notifications.update({ user_id: userId, read_at: IsNull() }, { read_at: new Date() });
    return { unread_count: 0 };
  }

  async remove(userId: string, id: string): Promise<{ id: string }> {
    const row = await this.notifications.findOne({ where: { id, user_id: userId } });
    if (!row) {
      throw new CodedError({ code: ErrorCode.NOTIFICATION_NOT_FOUND });
    }
    await this.notifications.remove(row);
    return { id: row.id };
  }

  async getPreferences(userId: string) {
    const row = await this.preferences.findOne({ where: { user_id: userId } });
    if (row) {
      return this.toPreferences(row);
    }
    return this.toPreferences(this.defaultPreference(userId));
  }

  async updatePreferences(userId: string, dto: UpdateNotificationPreferencesDto) {
    let row = await this.preferences.findOne({ where: { user_id: userId } });
    if (!row) {
      row = this.defaultPreference(userId);
    }
    this.applyPreferencePatch(row, dto);
    try {
      await this.preferences.save(row);
    } catch (err) {
      if (!this.isUniqueViolation(err)) {
        throw err;
      }
      const raced = await this.preferences.findOne({ where: { user_id: userId } });
      if (!raced) {
        throw err;
      }
      this.applyPreferencePatch(raced, dto);
      await this.preferences.save(raced);
      row = raced;
    }
    return this.toPreferences(row);
  }

  /**
   * 圈子互动入队：事务内只写 notification_outbox。
   * 传入 manager 时与点赞/收藏/评论同一事务提交；业务回滚则事件一并回滚。
   * 真正的通知创建、实时推送与微信发送由 relay 异步完成。
   */
  async enqueueCircleEvent(event: CircleNotificationEvent, manager?: EntityManager): Promise<void> {
    const { type, postId, actorId } = event;
    if (!postId || !actorId) {
      return;
    }
    if (type === 'comment' && !event.commentId) {
      this.logger.warn('circle comment notification skipped: missing commentId');
      return;
    }
    let dedupeKey = `${type}:${postId}:${actorId}`;
    if (type === 'comment') {
      dedupeKey = `comment:${event.commentId || ''}`;
    }
    let repo = this.outbox;
    if (manager) {
      repo = manager.getRepository(NotificationOutboxRow);
    }
    await repo
      .createQueryBuilder()
      .insert()
      .into(NotificationOutboxRow)
      .values({
        topic: 'circle',
        payload: { ...event } as unknown as Record<string, unknown>,
        dedupe_key: dedupeKey,
        status: NotificationOutboxStatus.pending,
        max_attempts: this.envInt('NOTIFICATION_OUTBOX_MAX_ATTEMPTS', 5),
      })
      .orIgnore()
      .execute();
    if (!manager) {
      this.kick();
    }
  }

  /** 兼容旧调用：异常只记日志，不影响业务主链路 */
  async notifyCircleEvent(event: CircleNotificationEvent): Promise<void> {
    try {
      await this.enqueueCircleEvent(event);
    } catch (err) {
      this.logger.warn(`circle notification enqueue failed: ${this.describeError(err)}`);
    }
  }

  /** 系统通知入队；异常只记日志，不影响调用方 */
  async notifySystem(input: SystemNoticeInput): Promise<void> {
    try {
      await this.enqueueSystemNotice(input);
    } catch (err) {
      this.logger.warn(`system notification enqueue failed: ${this.describeError(err)}`);
    }
  }

  async enqueueSystemNotice(input: SystemNoticeInput): Promise<void> {
    const recipientId = input.userId;
    const rawContent = (input.content || '').trim();
    if (!recipientId || !rawContent) {
      return;
    }
    let dedupeKey: string | null = null;
    if (input.dedupeKey && input.dedupeKey.trim()) {
      dedupeKey = input.dedupeKey.trim().slice(0, 160);
    }
    const payload: Record<string, unknown> = {
      ...input,
      content: rawContent,
      dedupeKey,
    };
    await this.outbox
      .createQueryBuilder()
      .insert()
      .into(NotificationOutboxRow)
      .values({
        topic: 'system',
        payload,
        dedupe_key: dedupeKey,
        status: NotificationOutboxStatus.pending,
        max_attempts: this.envInt('NOTIFICATION_OUTBOX_MAX_ATTEMPTS', 5),
      })
      .orIgnore()
      .execute();
    this.kick();
  }

  /** 唤醒 relay（非阻塞）：事务提交后或新事件入队后调用 */
  kick(): void {
    if (!this.relayStarted) {
      return;
    }
    if (this.ticking) {
      this.tickAgain = true;
      return;
    }
    void this.tick();
  }

  private async tick(): Promise<void> {
    if (this.ticking || !this.relayStarted) {
      return;
    }
    this.ticking = true;
    try {
      const batchSize = this.envInt('NOTIFICATION_OUTBOX_BATCH', 20);
      let more = true;
      while (more || this.tickAgain) {
        this.tickAgain = false;
        const jobs = await this.claimBatch(batchSize);
        if (jobs.length > 0) {
          await Promise.all(jobs.map((job) => this.processJob(job)));
        }
        more = jobs.length === batchSize;
      }
    } catch (err) {
      this.logger.warn(`notification outbox tick failed: ${this.describeError(err)}`);
    } finally {
      this.ticking = false;
    }
  }

  /** 原子认领：SKIP LOCKED 防并发重复，租约过期可被其他实例回收 */
  private async claimBatch(batchSize: number): Promise<OutboxJob[]> {
    const leaseMs = this.envInt('NOTIFICATION_OUTBOX_LEASE_MS', 60_000);
    const result = await this.dataSource.query<RawOutboxRow[] | [RawOutboxRow[], number]>(
      `UPDATE notification_outbox AS o
          SET status = 'processing',
              locked_at = now(),
              locked_by = $1,
              attempts = o.attempts + 1,
              updated_at = now()
        WHERE o.id IN (
          SELECT id FROM notification_outbox
           WHERE (status = 'pending' AND available_at <= now())
              OR (status = 'processing' AND locked_at IS NOT NULL
                  AND locked_at < now() - ($2::int * interval '1 millisecond'))
           ORDER BY created_at ASC
           LIMIT $3
           FOR UPDATE SKIP LOCKED
        )
        RETURNING o.*`,
      [this.workerId, leaseMs, batchSize],
    );
    // pg 驱动对 UPDATE ... RETURNING 可能返回 [rows, rowCount]，统一成行数组
    let affected: RawOutboxRow[] = [];
    if (Array.isArray(result[0])) {
      affected = (result as [RawOutboxRow[], number])[0];
    } else {
      affected = result as RawOutboxRow[];
    }
    return affected.map((row) => ({
      id: row.id,
      topic: row.topic,
      payload: this.asPayload(row.payload),
      dedupeKey: row.dedupe_key,
      attempts: Number(row.attempts),
      maxAttempts: Number(row.max_attempts),
    }));
  }

  private asPayload(value: unknown): Record<string, unknown> {
    if (value && typeof value === 'object') {
      return value as Record<string, unknown>;
    }
    if (typeof value === 'string' && value.trim()) {
      try {
        const parsed: unknown = JSON.parse(value);
        if (parsed && typeof parsed === 'object') {
          return parsed as Record<string, unknown>;
        }
      } catch {
        return {};
      }
    }
    return {};
  }

  private async processJob(job: OutboxJob): Promise<void> {
    try {
      if (job.topic === 'circle') {
        await this.deliverCircleEvent(job.id, job.payload as unknown as CircleNotificationEvent);
      } else if (job.topic === 'system') {
        await this.deliverSystemNotice(job.id, job.payload as unknown as SystemNoticeInput);
      } else {
        throw new Error(`unknown outbox topic: ${job.topic}`);
      }
      await this.outbox.update(
        { id: job.id },
        {
          status: NotificationOutboxStatus.done,
          completed_at: new Date(),
          locked_at: null,
          locked_by: null,
          last_error: null,
        },
      );
    } catch (err) {
      await this.markFailed(job, err);
    }
  }

  private async markFailed(job: OutboxJob, err: unknown): Promise<void> {
    const error = this.describeError(err).slice(0, 500);
    try {
      if (job.attempts >= job.maxAttempts) {
        await this.outbox.update(
          { id: job.id },
          {
            status: NotificationOutboxStatus.dead,
            completed_at: new Date(),
            locked_at: null,
            locked_by: null,
            last_error: error,
          },
        );
        this.logger.warn(`notification outbox dead-lettered (${job.topic}#${job.id}): ${error}`);
        return;
      }
      const base = this.envInt('NOTIFICATION_OUTBOX_RETRY_BASE_MS', 2000);
      const maxDelay = this.envInt('NOTIFICATION_OUTBOX_RETRY_MAX_MS', 300_000);
      const delay = Math.min(maxDelay, base * 2 ** Math.max(0, job.attempts - 1));
      await this.outbox.update(
        { id: job.id },
        {
          status: NotificationOutboxStatus.pending,
          available_at: new Date(Date.now() + delay),
          locked_at: null,
          locked_by: null,
          last_error: error,
        },
      );
      this.logger.warn(
        `notification outbox retry scheduled (${job.topic}#${job.id}) attempt ${job.attempts}/${job.maxAttempts} in ${delay}ms: ${error}`,
      );
    } catch (updateErr) {
      this.logger.warn(
        `notification outbox failure state write failed: ${this.describeError(updateErr)}`,
      );
    }
  }

  /** 处理一条圈子互动事件；同 outboxId 已建过通知时只补发未完成的投递（幂等重投） */
  private async deliverCircleEvent(
    outboxId: string,
    event: CircleNotificationEvent,
  ): Promise<void> {
    const existing = await this.notifications.findOne({ where: { outbox_id: outboxId } });
    if (existing) {
      await this.redeliverExisting(existing);
      return;
    }
    const { type, postId, actorId } = event;
    if (!postId || !actorId) {
      return;
    }
    if (type === 'comment' && !event.commentId) {
      this.logger.warn('circle comment notification skipped: missing commentId');
      return;
    }
    const post = await this.posts.findOne({ where: { id: postId } });
    if (!post) {
      return;
    }
    const recipientId = post.user_id;
    // 自己给自己点赞/收藏/评论不产生通知
    if (!recipientId || recipientId === actorId) {
      return;
    }
    let dedupeKey = `${type}:${postId}:${actorId}`;
    if (type === 'comment') {
      dedupeKey = `comment:${event.commentId || ''}`;
    }
    // 点赞/收藏取消再点不重复通知：dedupeKey 已被更早事件占用则静默跳过
    const duplicate = await this.notifications.count({ where: { dedupe_key: dedupeKey } });
    if (duplicate > 0) {
      return;
    }

    const pref = await this.getPreference(recipientId);
    const prefKey = PREFERENCE_KEY_BY_TYPE[type];
    if (pref[prefKey] === false) {
      return;
    }

    const code = `circle.${type}`;
    const templateRow = await this.templates.findOne({ where: { code } });
    if (templateRow && templateRow.enabled === false) {
      return;
    }
    let template: ResolvedTemplate | null = templateRow;
    if (!template) {
      template = this.defaultTemplate(code);
    }
    if (!template) {
      return;
    }

    const [actor, recipient] = await Promise.all([
      this.users.findOne({
        where: { id: actorId },
        select: { id: true, nickname: true },
      }),
      this.users.findOne({
        where: { id: recipientId },
        select: { id: true, nickname: true, wechat_open_id: true },
      }),
    ]);
    if (!recipient) {
      return;
    }

    const rawContent = (post.content || '').trim();
    const rawTitle = (post.title || '').trim();
    let postTitle = rawTitle;
    if (!postTitle) {
      postTitle = this.sliceText(rawContent, 20);
    }
    const excerpt = this.sliceText(rawContent, 40);
    const comment = this.sliceText(event.commentContent || '', 60);
    let actorName = '';
    if (actor && actor.nickname) {
      actorName = actor.nickname.trim();
    }
    if (!actorName) {
      actorName = 'Traveler';
    }
    let postCover = '';
    if (Array.isArray(post.images) && post.images.length > 0) {
      postCover = post.images[0];
    }
    const context = this.buildContext({
      actor: actorName,
      postTitle,
      excerpt,
      comment,
      postId,
    });
    // AppUser 没有 locale 字段，接收者语言固定 zh-Hans
    const translation = this.pickTranslation({ template, language: 'zh-Hans' });
    const title = this.sliceText(this.renderText(translation.title, context), 160);
    const content = this.sliceText(this.renderText(translation.content, context), 1000);
    const extra: NotificationExtra = {
      postTitle,
      commentExcerpt: comment,
      actorName,
      // AppUser 暂无线头像字段，按契约保留空串
      actorAvatar: '',
      postCover,
    };
    let commentId: string | null = null;
    if (type === 'comment') {
      commentId = event.commentId || null;
    }

    const entity = this.notifications.create({
      user_id: recipientId,
      actor_id: actorId,
      type,
      title,
      content,
      post_id: postId,
      comment_id: commentId,
      extra,
      read_at: null,
      outbox_id: outboxId,
      dedupe_key: dedupeKey,
      wechat_status: WechatDeliveryStatus.skipped,
      wechat_error: null,
    });
    let saved: Notification;
    try {
      saved = await this.notifications.save(entity);
    } catch (err) {
      if (this.isUniqueViolation(err)) {
        const own = await this.notifications.findOne({ where: { outbox_id: outboxId } });
        if (own) {
          await this.redeliverExisting(own);
        }
        return;
      }
      throw err;
    }

    await this.dispatchNotification({
      saved,
      template,
      recipient,
      pref,
      context,
      eventType: REALTIME_EVENT_TYPE[type],
    });
  }

  /** 处理一条系统通知事件；同样按 outboxId 幂等 */
  private async deliverSystemNotice(outboxId: string, input: SystemNoticeInput): Promise<void> {
    const existing = await this.notifications.findOne({ where: { outbox_id: outboxId } });
    if (existing) {
      await this.redeliverExisting(existing);
      return;
    }
    const recipientId = input.userId;
    const rawContent = (input.content || '').trim();
    if (!recipientId || !rawContent) {
      return;
    }
    let dedupeKey: string | null = null;
    if (input.dedupeKey && input.dedupeKey.trim()) {
      dedupeKey = input.dedupeKey.trim().slice(0, 160);
      const duplicate = await this.notifications.count({ where: { dedupe_key: dedupeKey } });
      if (duplicate > 0) {
        return;
      }
    }
    const pref = await this.getPreference(recipientId);
    if (pref.system_enabled === false) {
      return;
    }
    const code = 'system.notice';
    const templateRow = await this.templates.findOne({ where: { code } });
    if (templateRow && templateRow.enabled === false) {
      return;
    }
    let template: ResolvedTemplate | null = templateRow;
    if (!template) {
      template = this.defaultTemplate(code);
    }
    if (!template) {
      return;
    }
    const recipient = await this.users.findOne({
      where: { id: recipientId },
      select: { id: true, nickname: true, wechat_open_id: true },
    });
    if (!recipient) {
      return;
    }
    const context = this.buildContext({
      actor: '',
      postTitle: '',
      excerpt: rawContent,
      comment: '',
      postId: '',
    });
    const translation = this.pickTranslation({ template, language: 'zh-Hans' });
    let title = '';
    if (input.title && input.title.trim()) {
      title = this.sliceText(input.title, 160);
    } else {
      title = this.sliceText(this.renderText(translation.title, context), 160);
    }
    const content = this.sliceText(this.renderText(translation.content, context), 1000);
    const extra: NotificationExtra = {
      postTitle: '',
      commentExcerpt: this.sliceText(rawContent, 60),
      actorName: '',
      actorAvatar: '',
      postCover: '',
    };
    if (input.extra) {
      Object.assign(extra, input.extra);
    }
    const entity = this.notifications.create({
      user_id: recipientId,
      actor_id: null,
      type: NotificationType.system,
      title,
      content,
      post_id: null,
      comment_id: null,
      extra,
      read_at: null,
      outbox_id: outboxId,
      dedupe_key: dedupeKey,
      wechat_status: WechatDeliveryStatus.skipped,
      wechat_error: null,
    });
    let saved: Notification;
    try {
      saved = await this.notifications.save(entity);
    } catch (err) {
      if (this.isUniqueViolation(err)) {
        const own = await this.notifications.findOne({ where: { outbox_id: outboxId } });
        if (own) {
          await this.redeliverExisting(own);
        }
        return;
      }
      throw err;
    }
    await this.dispatchNotification({
      saved,
      template,
      recipient,
      pref,
      context,
      eventType: 'system.notice',
    });
  }

  /** outbox 重投时复用已落库通知，只补发尚未成功的通道（微信 sent 不重发） */
  private async redeliverExisting(saved: Notification): Promise<void> {
    const isSystem = saved.type === 'system';
    let code = `circle.${saved.type}`;
    if (isSystem) {
      code = 'system.notice';
    }
    const templateRow = await this.templates.findOne({ where: { code } });
    let template: ResolvedTemplate | null = templateRow;
    if (!template) {
      template = this.defaultTemplate(code);
    }
    if (!template) {
      return;
    }
    const recipient = await this.users.findOne({
      where: { id: saved.user_id },
      select: { id: true, nickname: true, wechat_open_id: true },
    });
    if (!recipient) {
      return;
    }
    const pref = await this.getPreference(saved.user_id);
    const extra = saved.extra || {};
    let excerpt = extra.postTitle || saved.content;
    if (isSystem) {
      excerpt = saved.content;
    }
    let comment = extra.commentExcerpt || '';
    if (!comment && saved.type === 'comment') {
      comment = saved.content;
    }
    const context = this.buildContext({
      actor: extra.actorName || '',
      postTitle: extra.postTitle || '',
      excerpt,
      comment,
      postId: saved.post_id || '',
    });
    if (saved.created_at) {
      context.time = this.formatTime(new Date(saved.created_at));
    }
    let eventType = 'system.notice';
    if (!isSystem) {
      eventType =
        REALTIME_EVENT_TYPE[saved.type as CircleNotificationKind] || `circle.${saved.type}`;
    }
    await this.dispatchNotification({
      saved,
      template,
      recipient,
      pref,
      context,
      eventType,
    });
  }

  /** 分发：实时推送 + 按偏好发送微信；微信失败会抛错让 outbox 退避重试 */
  private async dispatchNotification({
    saved,
    template,
    recipient,
    pref,
    context,
    eventType,
  }: {
    saved: Notification;
    template: ResolvedTemplate;
    recipient: AppUser;
    pref: NotificationPreference;
    context: Record<string, string>;
    eventType: string;
  }): Promise<void> {
    let unreadCount = 0;
    try {
      unreadCount = await this.countUnread(saved.user_id);
    } catch (err) {
      this.logger.warn(`notification unread count failed: ${this.describeError(err)}`);
    }
    const timestamp = new Date().toISOString();
    const item = this.toItem(saved);
    this.safeEmit(saved.user_id, 'notification', {
      data: { ...item, unreadCount },
      eventType,
      timestamp,
    });
    this.safeEmit(saved.user_id, 'notification:unread', { count: unreadCount, timestamp });

    const openid = (recipient.wechat_open_id || '').trim();
    const wechatHandled =
      saved.wechat_status === WechatDeliveryStatus.sent ||
      (saved.wechat_status === WechatDeliveryStatus.skipped && Boolean(saved.wechat_error));
    if (
      !wechatHandled &&
      pref.wechat_enabled !== false &&
      template.wechat_enabled !== false &&
      openid
    ) {
      await this.sendWechat({ notification: saved, template, openid, context });
    }
  }

  /** 微信模板消息发送并回写 wechatStatus / wechatError；failed 抛出以触发 outbox 重试 */
  private async sendWechat({
    notification,
    template,
    openid,
    context,
  }: {
    notification: Notification;
    template: ResolvedTemplate;
    openid: string;
    context: Record<string, string>;
  }): Promise<void> {
    const page = this.renderText(template.wechat_page || '', context).trim();
    const data = this.buildWechatData(template.wechat_data, context);
    let result: { status: 'sent' | 'skipped' | 'failed'; error?: string };
    try {
      result = await this.wechat.send({
        touser: openid,
        templateId: template.wechat_template_id || '',
        page,
        data,
      });
    } catch (err) {
      const reason = this.describeError(err).slice(0, 255);
      try {
        await this.notifications.update(
          { id: notification.id },
          { wechat_status: WechatDeliveryStatus.failed, wechat_error: reason },
        );
      } catch (updateErr) {
        this.logger.warn(`wechat delivery status write failed: ${this.describeError(updateErr)}`);
      }
      throw new Error(`wechat send failed: ${reason}`);
    }
    let status = WechatDeliveryStatus.failed;
    if (result.status === 'sent') {
      status = WechatDeliveryStatus.sent;
    } else if (result.status === 'skipped') {
      status = WechatDeliveryStatus.skipped;
    }
    let error: string | null = null;
    if (result.error) {
      error = result.error.slice(0, 255);
    }
    await this.notifications.update(
      { id: notification.id },
      { wechat_status: status, wechat_error: error },
    );
    if (status === WechatDeliveryStatus.failed) {
      throw new Error(`wechat delivery failed: ${error || 'unknown error'}`);
    }
  }

  private buildWechatData(
    raw: Record<string, string> | null | undefined,
    context: Record<string, string>,
  ): Record<string, { value: string }> {
    const data: Record<string, { value: string }> = {};
    if (!raw || typeof raw !== 'object') {
      return data;
    }
    for (const [key, tpl] of Object.entries(raw)) {
      if (typeof tpl !== 'string') {
        continue;
      }
      let value = this.renderText(tpl, context);
      // 微信模板字段有类型与字数上限（如 thing 最多 20 字），按字段前缀截断以匹配平台校验
      const limit = this.wechatFieldLimit(key);
      if (limit > 0) {
        value = this.sliceText(value, limit);
      }
      data[key] = { value };
    }
    return data;
  }

  private wechatFieldLimit(key: string): number {
    const limits: Array<[string, number]> = [
      ['short_thing', 5],
      ['thing', 20],
      ['name', 10],
      ['phrase', 5],
      ['character_string', 32],
      ['number', 32],
      ['amount', 10],
      ['date', 10],
      ['time', 24],
    ];
    for (const [prefix, limit] of limits) {
      if (key.startsWith(prefix)) {
        return limit;
      }
    }
    return 0;
  }

  private buildContext({
    actor,
    postTitle,
    excerpt,
    comment,
    postId,
  }: {
    actor: string;
    postTitle: string;
    excerpt: string;
    comment: string;
    postId: string;
  }): Record<string, string> {
    return {
      actor,
      postTitle,
      excerpt,
      comment,
      time: this.formatTime(new Date()),
      postId,
    };
  }

  private renderText(template: string, context: Record<string, string>): string {
    if (!template) {
      return '';
    }
    return template.replace(PLACEHOLDER_PATTERN, (_match: string, key: string) => {
      const value = context[key];
      if (value === undefined || value === null) {
        return '';
      }
      return value;
    });
  }

  private pickTranslation({
    template,
    language,
  }: {
    template: ResolvedTemplate;
    language: string;
  }): MessageTemplateTranslation {
    const dict = template.translations || {};
    const preferred = dict[language];
    if (preferred && typeof preferred.title === 'string' && typeof preferred.content === 'string') {
      return preferred;
    }
    const fallback = dict['zh-Hans'];
    if (fallback && typeof fallback.title === 'string' && typeof fallback.content === 'string') {
      return fallback;
    }
    const def = this.defaultTemplate(template.code);
    if (def) {
      let translate = def.translations[language];
      if (!translate) {
        translate = def.translations['zh-Hans'];
      }
      if (translate) {
        return translate;
      }
    }
    return { title: '', content: '' };
  }

  private defaultTemplate(code: string): ResolvedTemplate | null {
    for (const tpl of DEFAULT_MESSAGE_TEMPLATES) {
      if (tpl.code === code) {
        return tpl;
      }
    }
    return null;
  }

  private safeEmit(userId: string, event: string, payload: unknown): void {
    if (!this.realtimePush) {
      return;
    }
    try {
      this.realtimePush.emitToUser(userId, event, payload);
    } catch (err) {
      this.logger.warn(`realtime push failed (${event}): ${this.describeError(err)}`);
    }
  }

  private async countUnread(userId: string): Promise<number> {
    return this.notifications.count({ where: { user_id: userId, read_at: IsNull() } });
  }

  private async getPreference(userId: string): Promise<NotificationPreference> {
    const row = await this.preferences.findOne({ where: { user_id: userId } });
    if (row) {
      return row;
    }
    return this.defaultPreference(userId);
  }

  private defaultPreference(userId: string): NotificationPreference {
    const pref = new NotificationPreference();
    pref.user_id = userId;
    pref.like_enabled = true;
    pref.favorite_enabled = true;
    pref.comment_enabled = true;
    pref.system_enabled = true;
    pref.wechat_enabled = true;
    return pref;
  }

  private applyPreferencePatch(
    pref: NotificationPreference,
    dto: UpdateNotificationPreferencesDto,
  ): void {
    if (dto.like_enabled !== undefined) {
      pref.like_enabled = dto.like_enabled;
    }
    if (dto.favorite_enabled !== undefined) {
      pref.favorite_enabled = dto.favorite_enabled;
    }
    if (dto.comment_enabled !== undefined) {
      pref.comment_enabled = dto.comment_enabled;
    }
    if (dto.system_enabled !== undefined) {
      pref.system_enabled = dto.system_enabled;
    }
    if (dto.wechat_enabled !== undefined) {
      pref.wechat_enabled = dto.wechat_enabled;
    }
  }

  private toPreferences(pref: NotificationPreference) {
    return {
      like_enabled: pref.like_enabled !== false,
      favorite_enabled: pref.favorite_enabled !== false,
      comment_enabled: pref.comment_enabled !== false,
      system_enabled: pref.system_enabled !== false,
      wechat_enabled: pref.wechat_enabled !== false,
    };
  }

  private toItem(row: Notification): NotificationItem {
    let readAt: string | null = null;
    if (row.read_at) {
      readAt = new Date(row.read_at).toISOString();
    }
    let createdAt = '';
    if (row.created_at) {
      createdAt = new Date(row.created_at).toISOString();
    }
    return {
      id: row.id,
      type: row.type,
      title: row.title,
      content: row.content,
      read: Boolean(row.read_at),
      read_at: readAt,
      post_id: row.post_id || null,
      comment_id: row.comment_id || null,
      extra: row.extra || {},
      created_at: createdAt,
    };
  }

  private formatTime(date: Date): string {
    const pad = (value: number): string => value.toString().padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(
      date.getHours(),
    )}:${pad(date.getMinutes())}`;
  }

  private sliceText(value: string, max: number): string {
    const text = (value || '').trim();
    if (text.length <= max) {
      return text;
    }
    // 按字符（码点）截断，避免截断多字节字符
    return Array.from(text).slice(0, max).join('');
  }

  private isUniqueViolation(err: unknown): boolean {
    if (!err || typeof err !== 'object') {
      return false;
    }
    const candidate = err as {
      code?: string;
      message?: string;
      driverError?: { code?: string; message?: string };
    };
    let code = candidate.code;
    if (!code && candidate.driverError) {
      code = candidate.driverError.code;
    }
    if (code === '23505') {
      return true;
    }
    let message = candidate.message || '';
    if (!message && candidate.driverError) {
      message = candidate.driverError.message || '';
    }
    return message.includes('duplicate key value') || message.includes('UNIQUE constraint failed');
  }

  private describeError(err: unknown): string {
    if (err instanceof Error) {
      return `${err.name}: ${err.message}`;
    }
    return 'unknown error';
  }
}

import { Injectable, Logger, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { CodedError, ErrorCode } from '@travel/core';
import { CacheService } from '@travel/redis';
import { QueryFailedError, Repository } from 'typeorm';
import { SystemConfig, SystemConfigStatus, SystemConfigType } from '../entities/systemConfig.entity';
import { DEFAULT_CIRCLE_ACCESS_CONFIG, SYSTEM_CONFIG_KEYS } from './emailConfig';
import { CreateSystemConfigDto, UpdateSystemConfigDto } from './systemConfig.dto';

const CACHE_PREFIX = 'system-config:';
const CACHE_TTL = 300;
const MISSING = '__MISSING__';
const PG_UNIQUE_VIOLATION = '23505';
const MASK = '******';
const SENSITIVE_FIELD = /(pass(word)?|secret|token|api_key|access_key)/i;

export interface SystemConfigView {
  id: string;
  key: string;
  name: string | null;
  description: string | null;
  type: SystemConfigType;
  /** Masked value; sensitive leaves are replaced with ******. */
  value: string;
  maskedValue: string;
  status: number;
  extra: Record<string, unknown> | null;
  createdAt: string;
  updatedAt: string;
}

@Injectable()
export class SystemConfigService {
  private readonly logger = new Logger(SystemConfigService.name);

  constructor(
    @InjectRepository(SystemConfig) private readonly configs: Repository<SystemConfig>,
    @Optional() private readonly cache?: CacheService,
  ) {}

  /** Redis-cached config read; degrades to DB when Redis is unavailable. */
  async getConfig<T = unknown>({
    key,
    defaultValue,
  }: {
    key: string;
    defaultValue?: T;
  }): Promise<T | undefined> {
    const cacheKey = `${CACHE_PREFIX}${key}`;
    try {
      const cached = await this.cache?.get({ key: cacheKey });
      if (cached === MISSING) {
        return defaultValue;
      }
      if (cached) {
        return JSON.parse(cached) as T;
      }
    } catch (err) {
      this.logger.warn(`system-config cache read failed for ${key}`);
    }

    try {
      const row = await this.configs.findOneBy({ key, status: SystemConfigStatus.enabled });
      if (!row) {
        await this.cache?.set({ key: cacheKey, value: MISSING, ttl: CACHE_TTL });
        return defaultValue;
      }
      const value = row.getValue();
      await this.cache?.set({ key: cacheKey, value: JSON.stringify(value), ttl: CACHE_TTL });
      return value as T;
    } catch (err) {
      this.logger.warn(`system-config read failed for ${key}`);
      return defaultValue;
    }
  }

  /** Batch read directly from DB (no cache); used by bootstrap/diagnostics. */
  async getConfigs({ keys }: { keys: string[] }): Promise<Record<string, unknown>> {
    if (!keys.length) {
      return {};
    }
    const rows = await this.configs
      .createQueryBuilder('e')
      .where('e.key IN (:...keys) AND e.status = :status', {
        keys,
        status: SystemConfigStatus.enabled,
      })
      .getMany();
    return Object.fromEntries(rows.map((row) => [row.key, row.getValue()]));
  }

  async refreshCache({ key }: { key: string }): Promise<void> {
    await this.invalidate({ key });
  }

  async list({
    query,
  }: {
    query: { page?: number; pageSize?: number; keyword?: string; status?: string };
  }): Promise<{ list: SystemConfigView[]; pageInfo: { total: number; page: number; pageSize: number } }> {
    const page = Math.max(1, Number(query.page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(query.pageSize) || 20));
    const qb = this.configs.createQueryBuilder('e');
    if (query.keyword) {
      qb.andWhere('(e.key ILIKE :kw OR e.name ILIKE :kw)', { kw: `%${query.keyword}%` });
    }
    if (query.status !== undefined && query.status !== '') {
      qb.andWhere('e.status = :status', { status: Number(query.status) });
    }
    const [rows, total] = await qb
      .orderBy('e.key', 'ASC')
      .skip((page - 1) * pageSize)
      .take(pageSize)
      .getManyAndCount();
    return {
      list: rows.map((row) => this.toView(row)),
      pageInfo: { total, page, pageSize },
    };
  }

  async details({ key, id }: { key?: string; id?: string }): Promise<SystemConfigView> {
    const row = key
      ? await this.configs.findOneBy({ key })
      : id
        ? await this.configs.findOneBy({ id })
        : null;
    if (!row) {
      throw new CodedError({ code: ErrorCode.SYSTEM_CONFIG_NOT_FOUND });
    }
    return this.toView(row);
  }

  async create({ dto }: { dto: CreateSystemConfigDto }): Promise<SystemConfigView> {
    const value = this.serialize({ type: dto.type, value: dto.value });
    try {
      const row = await this.configs.save(
        this.configs.create({
          key: dto.key,
          name: dto.name ?? null,
          description: dto.description ?? null,
          type: dto.type,
          value,
          status: dto.status ?? SystemConfigStatus.enabled,
          extra: dto.extra ?? null,
        }),
      );
      await this.invalidate({ key: row.key });
      return this.toView(row);
    } catch (err) {
      if (this.isUniqueViolation({ err })) {
        throw new CodedError({ code: ErrorCode.SYSTEM_CONFIG_KEY_EXISTS });
      }
      throw err;
    }
  }

  async update({ id, dto }: { id: string; dto: UpdateSystemConfigDto }): Promise<SystemConfigView> {
    const row = await this.configs.findOneBy({ id });
    if (!row) {
      throw new CodedError({ code: ErrorCode.SYSTEM_CONFIG_NOT_FOUND });
    }
    const type = dto.type ?? row.type;
    if (dto.name !== undefined) row.name = dto.name;
    if (dto.description !== undefined) row.description = dto.description;
    if (dto.type !== undefined) row.type = dto.type;
    if (dto.value !== undefined) row.value = this.serialize({ type, value: dto.value });
    if (dto.status !== undefined) row.status = dto.status;
    if (dto.extra !== undefined) row.extra = dto.extra;
    const saved = await this.configs.save(row);
    await this.invalidate({ key: saved.key });
    return this.toView(saved);
  }

  /** Upsert by key for admin form saves. */
  async save({ dto }: { dto: CreateSystemConfigDto }): Promise<SystemConfigView> {
    const existing = await this.configs.findOneBy({ key: dto.key });
    if (!existing) {
      return this.create({ dto });
    }
    return this.update({
      id: existing.id,
      dto: {
        name: dto.name,
        description: dto.description,
        type: dto.type,
        value: dto.value,
        status: dto.status,
        extra: dto.extra,
      },
    });
  }

  async remove({ id }: { id: string }): Promise<{ id: string }> {
    const row = await this.configs.findOneBy({ id });
    if (!row) {
      throw new CodedError({ code: ErrorCode.SYSTEM_CONFIG_NOT_FOUND });
    }
    await this.configs.remove(row);
    await this.invalidate({ key: row.key });
    return { id };
  }

  /** Returns one decrypted leaf (never the whole secret blob, never cached or logged). */
  async revealSecret({ id, path }: { id: string; path: string }): Promise<{ path: string; value: string }> {
    const row = await this.configs.findOneBy({ id });
    if (!row) {
      throw new CodedError({ code: ErrorCode.SYSTEM_CONFIG_NOT_FOUND });
    }
    const segments = path.split('.').map((part) => part.trim());
    if (!segments.length || segments.some((part) => !part)) {
      throw new CodedError({ code: ErrorCode.COMMON_VALIDATION_FAILED });
    }
    let cursor: unknown = row.getValue();
    for (const segment of segments) {
      if (!cursor || typeof cursor !== 'object' || Array.isArray(cursor)) {
        throw new CodedError({ code: ErrorCode.COMMON_VALIDATION_FAILED });
      }
      cursor = (cursor as Record<string, unknown>)[segment];
    }
    if (typeof cursor !== 'string' && typeof cursor !== 'number' && typeof cursor !== 'boolean') {
      throw new CodedError({ code: ErrorCode.COMMON_VALIDATION_FAILED });
    }
    return { path, value: String(cursor) };
  }

  async ensureDefaults(): Promise<void> {
    if (!(await this.configs.existsBy({ key: SYSTEM_CONFIG_KEYS.emailConfig }))) {
      await this.create({
        dto: {
          key: SYSTEM_CONFIG_KEYS.emailConfig,
          name: '邮件服务配置',
          description: '发件服务商与 SMTP 凭据（smtp_pass 仅可通过 reveal-secret 查看）',
          type: SystemConfigType.json,
          value: JSON.stringify({
            provider: 'local',
            smtp_host: '',
            smtp_port: 465,
            smtp_secure: true,
            smtp_user: '',
            smtp_pass: '',
            from_name: '沅弈游 MetaTravel',
          }),
        },
      });
    }
    if (!(await this.configs.existsBy({ key: SYSTEM_CONFIG_KEYS.emailVerification }))) {
      await this.create({
        dto: {
          key: SYSTEM_CONFIG_KEYS.emailVerification,
          name: '邮箱验证开关',
          description: '控制注册、忘记密码、绑定邮箱是否需要邮箱验证码',
          type: SystemConfigType.json,
          value: JSON.stringify({
            register: false,
            reset_password: true,
            bind_email: true,
            login: false,
            codeLength: 6,
            codeTtlSeconds: 300,
            sendIntervalSeconds: 60,
            maxSendsPerHour: 10,
            maxVerifyAttempts: 5,
          }),
        },
      });
    }
    if (!(await this.configs.existsBy({ key: SYSTEM_CONFIG_KEYS.circleAccess }))) {
      await this.create({
        dto: {
          key: SYSTEM_CONFIG_KEYS.circleAccess,
          name: '圈子访问保护',
          description: '未登录用户最多可见的圈子动态条数；未登录不可查看圈友分享的行程详情',
          type: SystemConfigType.json,
          value: JSON.stringify(DEFAULT_CIRCLE_ACCESS_CONFIG),
        },
      });
    }
  }

  private serialize({ type, value }: { type: SystemConfigType; value: string }): string {
    if (type === SystemConfigType.json) {
      try {
        JSON.parse(value);
      } catch {
        throw new CodedError({ code: ErrorCode.COMMON_VALIDATION_FAILED });
      }
      return value;
    }
    if (type === SystemConfigType.number && !Number.isFinite(Number(value))) {
      throw new CodedError({ code: ErrorCode.COMMON_VALIDATION_FAILED });
    }
    return value;
  }

  private async invalidate({ key }: { key: string }): Promise<void> {
    try {
      await this.cache?.del({ key: `${CACHE_PREFIX}${key}` });
    } catch {
      this.logger.warn(`system-config cache invalidation failed for ${key}`);
    }
  }

  private toView(row: SystemConfig): SystemConfigView {
    const masked = this.maskValue({ type: row.type, value: row.value });
    return {
      id: row.id,
      key: row.key,
      name: row.name,
      description: row.description,
      type: row.type,
      value: masked,
      maskedValue: masked,
      status: row.status,
      extra: row.extra,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  private maskValue({ type, value }: { type: SystemConfigType; value: string }): string {
    if (type !== SystemConfigType.json) {
      return MASK;
    }
    try {
      const parsed = JSON.parse(value);
      return JSON.stringify(this.maskTree(parsed));
    } catch {
      return MASK;
    }
  }

  private maskTree(node: unknown): unknown {
    if (!node || typeof node !== 'object' || Array.isArray(node)) {
      return node;
    }
    const result: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
      if (typeof value === 'string' && SENSITIVE_FIELD.test(key)) {
        result[key] = value ? MASK : '';
      } else if (value && typeof value === 'object' && !Array.isArray(value)) {
        result[key] = this.maskTree(value);
      } else {
        result[key] = value;
      }
    }
    return result;
  }

  private isUniqueViolation({ err }: { err: unknown }): boolean {
    const driver = err instanceof QueryFailedError && (err.driverError as { code?: string });
    return Boolean(driver && driver.code === PG_UNIQUE_VIOLATION);
  }
}

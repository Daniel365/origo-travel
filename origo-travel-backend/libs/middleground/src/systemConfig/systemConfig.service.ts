import { Injectable, Logger, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { CodedError, ErrorCode } from '@travel/core';
import { CacheService } from '@travel/redis';
import { QueryFailedError, Repository } from 'typeorm';
import { SystemConfig, SystemConfigStatus, SystemConfigType } from '../entities/systemConfig.entity';
import { AI_CONFIG_KEY, normalizeAiConfig } from '../ai/aiConfig';
import { DEFAULT_CIRCLE_ACCESS_CONFIG, SYSTEM_CONFIG_KEYS } from './emailConfig';
import { CreateSystemConfigDto, UpdateSystemConfigDto } from './systemConfig.dto';

const CACHE_PREFIX = 'system-config:';
const CACHE_TTL = 300;
const MISSING = '__MISSING__';
const PG_UNIQUE_VIOLATION = '23505';
const MASK = '******';
const SENSITIVE_FIELD = /(pass(word)?|secret|token|api_key|access_key)/i;

export interface TestAiConnectionResult {
  ok: boolean;
  mock: boolean;
  message: string;
  model?: string;
  latency_ms?: number;
  reply?: string;
}

export interface SystemConfigView {
  id: string;
  key: string;
  name: string | null;
  description: string | null;
  type: SystemConfigType;
  /** Masked value; sensitive leaves are replaced with ******. */
  value: string;
  masked_value: string;
  status: number;
  extra: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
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
  }): Promise<{ list: SystemConfigView[]; page_info: { total: number; page: number; page_size: number } }> {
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
      page_info: { total, page, page_size: pageSize },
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
      this.logger.log(`[system-config:audit] action=create key=${row.key} type=${row.type} status=${row.status}`);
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
    const prevValue = row.getValue();
    if (dto.name !== undefined) row.name = dto.name;
    if (dto.description !== undefined) row.description = dto.description;
    if (dto.type !== undefined) row.type = dto.type;
    if (dto.value !== undefined) {
      const serialized = this.serialize({ type, value: dto.value });
      row.value =
        type === SystemConfigType.json
          ? this.mergeMaskedSecrets({ nextValue: serialized, prevValue })
          : serialized;
    }
    if (dto.status !== undefined) row.status = dto.status;
    if (dto.extra !== undefined) row.extra = dto.extra;
    const saved = await this.configs.save(row);
    await this.invalidate({ key: saved.key });
    const changedKeys = Object.keys(dto).filter(
      (key) => (dto as unknown as Record<string, unknown>)[key] !== undefined,
    );
    this.logger.log(
      `[system-config:audit] action=update key=${saved.key} changed=[${changedKeys.join(',')}] status=${saved.status}`,
    );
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
    this.logger.log(`[system-config:audit] action=delete key=${row.key}`);
    return { id };
  }

  /** Returns one decrypted sensitive leaf (never non-sensitive values, never cached or logged). */
  async revealSecret({ id, path }: { id: string; path: string }): Promise<{ path: string; value: string }> {
    const row = await this.configs.findOneBy({ id });
    if (!row) {
      throw new CodedError({ code: ErrorCode.SYSTEM_CONFIG_NOT_FOUND });
    }
    const trimmedPath = (path || '').trim();
    if (row.type !== SystemConfigType.json) {
      if (!SENSITIVE_FIELD.test(row.key) || (trimmedPath && trimmedPath !== row.key)) {
        throw new CodedError({ code: ErrorCode.COMMON_VALIDATION_FAILED });
      }
      this.logger.log(`[system-config:audit] action=reveal key=${row.key} path=${row.key}`);
      return { path: row.key, value: String(row.getValue() ?? '') };
    }
    const segments = path.split('.').map((part) => part.trim());
    if (!segments.length || segments.some((part) => !part)) {
      throw new CodedError({ code: ErrorCode.COMMON_VALIDATION_FAILED });
    }
    if (!SENSITIVE_FIELD.test(segments[segments.length - 1])) {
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
    this.logger.log(`[system-config:audit] action=reveal key=${row.key} path=${path}`);
    return { path, value: String(cursor) };
  }

  /**
   * Admin LLM connectivity probe: accepts unsaved draft config, falls back to stored
   * api_key when the draft leaves it blank or returns the ****** mask. Never logs apiKey.
   */
  async testAiConnection({
    draft,
  }: {
    draft?: Record<string, unknown>;
  }): Promise<TestAiConnectionResult> {
    const stored =
      (await this.getConfig<Record<string, unknown>>({ key: AI_CONFIG_KEY })) ?? {};
    const nextDraft = draft && typeof draft === 'object' ? draft : {};
    const draftKey = typeof nextDraft.api_key === 'string' ? nextDraft.api_key.trim() : '';
    const merged: Record<string, unknown> = {
      ...stored,
      ...nextDraft,
      api_key: draftKey && draftKey !== MASK ? draftKey : stored.api_key ?? '',
    };
    const config = normalizeAiConfig(merged);
    if (!config) {
      return {
        ok: false,
        mock: false,
        message: 'AI 配置格式无效：provider 仅支持 mock 或 openai',
      };
    }
    if (config.provider === 'mock') {
      return {
        ok: true,
        mock: true,
        model: 'mock',
        latency_ms: 0,
        reply: 'mock 本地模拟回复：连接正常（未调用外部模型）',
        message: 'mock 模式校验通过：不消耗模型额度，切换为 openai 后可测试真实模型',
      };
    }
    if (!config.apiKey) {
      return {
        ok: false,
        mock: false,
        model: config.model,
        message: '缺少 API Key：请填写 API Key 后再测试（或先保存带 Key 的配置）',
      };
    }

    const apiKey = config.apiKey;
    const redact = (input: string): string => input.split(apiKey).join('***').slice(0, 300);
    const timeoutMs = Math.min(config.timeout ?? 60, 90) * 1000;
    const startedAt = Date.now();
    try {
      const response = await fetch(`${config.apiBase}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: config.model,
          messages: [{ role: 'user', content: '请只回复四个字：连接正常' }],
          max_tokens: 32,
          temperature: config.temperature,
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });
      const latencyMs = Date.now() - startedAt;
      if (!response.ok) {
        const rawText = redact(await response.text().catch(() => ''));
        this.logger.warn(
          `[system-config:audit] test-ai key=${AI_CONFIG_KEY} ok=false status=${response.status} latency=${latencyMs}ms`,
        );
        return {
          ok: false,
          mock: false,
          model: config.model,
          latency_ms: latencyMs,
          message: `上游接口返回 HTTP ${response.status}${rawText ? `：${rawText}` : ''}`,
        };
      }
      const data = (await response.json()) as {
        model?: string;
        choices?: Array<{ message?: { content?: string } }>;
      };
      const reply = data.choices?.[0]?.message?.content?.trim() || '(模型返回空内容)';
      this.logger.log(
        `[system-config:audit] test-ai key=${AI_CONFIG_KEY} ok=true model=${config.model} latency=${latencyMs}ms`,
      );
      return {
        ok: true,
        mock: false,
        model: data.model || config.model,
        latency_ms: latencyMs,
        reply,
        message: '模型连接测试成功，API Key、Base URL 与模型名称均可用',
      };
    } catch (err) {
      const latencyMs = Date.now() - startedAt;
      const isTimeout = err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError');
      const reason = isTimeout
        ? `请求超时（${Math.round(timeoutMs / 1000)} 秒无响应）`
        : redact(err instanceof Error ? err.message : String(err));
      this.logger.warn(
        `[system-config:audit] test-ai key=${AI_CONFIG_KEY} ok=false err=${isTimeout ? 'timeout' : 'network'} latency=${latencyMs}ms`,
      );
      return {
        ok: false,
        mock: false,
        model: config.model,
        latency_ms: latencyMs,
        message: `模型连接失败：${reason}`,
      };
    }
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
            from_name: '沅弈游 OrigoTravel',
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
    const masked = this.maskValue({ key: row.key, type: row.type, value: row.value });
    return {
      id: row.id,
      key: row.key,
      name: row.name,
      description: row.description,
      type: row.type,
      value: masked,
      masked_value: masked,
      status: row.status,
      extra: row.extra,
      created_at: row.created_at.toISOString(),
      updated_at: row.updated_at.toISOString(),
    };
  }

  private maskValue({
    key,
    type,
    value,
  }: {
    key: string;
    type: SystemConfigType;
    value: string;
  }): string {
    if (type !== SystemConfigType.json) {
      return SENSITIVE_FIELD.test(key) ? (value ? MASK : '') : value;
    }
    try {
      const parsed = JSON.parse(value);
      return JSON.stringify(this.maskTree(parsed));
    } catch {
      return value;
    }
  }

  private maskTree(node: unknown): unknown {
    if (Array.isArray(node)) {
      return node.map((item) => this.maskTree(item));
    }
    if (!node || typeof node !== 'object') {
      return node;
    }
    const result: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
      if (typeof value === 'string' && SENSITIVE_FIELD.test(key)) {
        result[key] = value ? MASK : '';
      } else if (value && typeof value === 'object') {
        result[key] = this.maskTree(value);
      } else {
        result[key] = value;
      }
    }
    return result;
  }

  /**
   * 表单回传脱敏 JSON 时，敏感键的 `******` 占位保留库中原值；显式空字符串 `""` 仍视为清空。
   */
  private mergeMaskedSecrets({ nextValue, prevValue }: { nextValue: string; prevValue: unknown }): string {
    const mergeNode = (nextNode: unknown, prevNode: unknown): unknown => {
      if (!nextNode || typeof nextNode !== 'object' || Array.isArray(nextNode)) {
        return nextNode;
      }
      const prevObj =
        prevNode && typeof prevNode === 'object' && !Array.isArray(prevNode)
          ? (prevNode as Record<string, unknown>)
          : undefined;
      const result: Record<string, unknown> = {};
      for (const [key, value] of Object.entries(nextNode as Record<string, unknown>)) {
        if (typeof value === 'string' && value === MASK && SENSITIVE_FIELD.test(key)) {
          const prevLeaf = prevObj?.[key];
          result[key] = typeof prevLeaf === 'string' ? prevLeaf : '';
        } else {
          result[key] = mergeNode(value, prevObj?.[key]);
        }
      }
      return result;
    };
    try {
      return JSON.stringify(mergeNode(JSON.parse(nextValue), prevValue));
    } catch {
      return nextValue;
    }
  }

  private isUniqueViolation({ err }: { err: unknown }): boolean {
    const driver = err instanceof QueryFailedError && (err.driverError as { code?: string });
    return Boolean(driver && driver.code === PG_UNIQUE_VIOLATION);
  }
}

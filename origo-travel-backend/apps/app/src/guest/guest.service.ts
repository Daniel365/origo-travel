import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { businessDate, CodedError, ErrorCode, AccountStatus } from '@travel/core';
import {
  AppGuest,
  AppGuestStatus,
  AppRole,
  AppRoleType,
  APP_GUEST_ROLE_CODE,
  TokenAudience,
  TokenService,
  Trip,
} from '@travel/middleground';
import { CacheService } from '@travel/redis';
import { createHash, randomUUID } from 'node:crypto';
import { IsNull, MoreThan, Repository } from 'typeorm';
import { GuestProfileResponseDto } from './guest.response.dto';

const DAY_MS = 24 * 3600 * 1000;
const TRIAL_IP_TTL_SECONDS = 2 * 24 * 3600;

@Injectable()
export class GuestService implements OnModuleInit {
  async onModuleInit() {
    await this.ensureGuestRole();
  }

  private readonly logger = new Logger(GuestService.name);
  private readonly tokens = new TokenService(TokenAudience.user);

  constructor(
    @InjectRepository(AppGuest) private readonly guests: Repository<AppGuest>,
    @InjectRepository(AppRole) private readonly roles: Repository<AppRole>,
    @InjectRepository(Trip) private readonly trips: Repository<Trip>,
    private readonly cache: CacheService,
  ) {}

  trialLimit(): number {
    const raw = Number(process.env.GUEST_TRIAL_GENERATE_LIMIT || 1);
    return Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : 1;
  }

  private ttlMs(): number {
    return 7 * DAY_MS;
  }

  private hashDevice(deviceId: string): string {
    return createHash('sha256').update(deviceId).digest('hex');
  }

  async ensureGuestRole(): Promise<AppRole> {
    const existing = await this.roles.findOneBy({ code: APP_GUEST_ROLE_CODE });
    if (existing) return existing;
    try {
      return await this.roles.save(
        this.roles.create({
          code: APP_GUEST_ROLE_CODE,
          name: '访客',
          description: '系统内置临时访客角色，不可分配给用户账号',
          type: AppRoleType.guest,
          permissions: ['content:read', 'trip:generate', 'trip:read-own'],
          status: AccountStatus.active,
          built_in: true,
        }),
      );
    } catch {
      return this.roles.findOneByOrFail({ code: APP_GUEST_ROLE_CODE });
    }
  }

  async createOrReuse({
    rawDeviceId,
    deviceFingerprint,
    language,
    source,
    ip,
    userAgent,
  }: {
    rawDeviceId?: string | null;
    deviceFingerprint?: string | null;
    language?: string | null;
    source?: string | null;
    ip: string;
    userAgent?: string | null;
  }) {
    if ((process.env.GUEST_ENABLED || 'true').toLowerCase() === 'false') {
      throw new CodedError({ code: ErrorCode.AUTH_GUEST_DISABLED });
    }
    const cleanFp = (deviceFingerprint || '').trim();
    const fingerprintHash = cleanFp.length >= 16 ? GuestService.hashClientId(cleanFp) : null;

    await this.checkCreateRate({ ip, fingerprintHash });

    const deviceId =
      rawDeviceId && rawDeviceId.trim().length >= 16 && rawDeviceId.trim().length <= 128
        ? rawDeviceId.trim()
        : randomUUID();
    const deviceIdHash = this.hashDevice(deviceId);
    const role = await this.ensureGuestRole();
    const now = new Date();
    const expiresAt = new Date(now.getTime() + this.ttlMs());
    const cleanUa = (userAgent || '').slice(0, 512) || null;

    let guest = await this.guests.findOne({
      where: {
        device_id_hash: deviceIdHash,
        status: AppGuestStatus.active,
        expires_at: MoreThan(now),
        bound_user_id: IsNull(),
      },
      order: { created_at: 'DESC' },
    });
    let isNewGuest = !guest;

    // 防换 deviceId 重开：deviceId 未命中时按设备指纹找回已有活跃访客（不重置额度）
    if (!guest && fingerprintHash) {
      const fpSince = new Date(now.getTime() - 30 * DAY_MS);
      guest = (await this.guests.find({
        where: {
          fingerprint_hash: fingerprintHash,
          status: AppGuestStatus.active,
          expires_at: MoreThan(now),
          bound_user_id: IsNull(),
          created_at: MoreThan(fpSince),
        },
        order: { created_at: 'DESC' },
        take: 10,
      })).find((g) => {
        const hashes = Array.isArray(g.device_id_hashes) ? g.device_id_hashes : [];
        return hashes.length < 3 || hashes.includes(deviceIdHash);
      }) || null;
      if (guest) isNewGuest = false;
    }

    if (guest) {
      guest.expires_at = expiresAt;
      guest.last_active_at = now;
      guest.last_ip = ip || guest.last_ip;
      guest.user_agent = cleanUa || guest.user_agent;
      if (language) guest.language = language;
      if (fingerprintHash && !guest.fingerprint_hash) guest.fingerprint_hash = fingerprintHash;
      const hashes = Array.isArray(guest.device_id_hashes) ? guest.device_id_hashes : [];
      guest.device_id_hashes = Array.from(new Set([deviceIdHash, ...hashes])).slice(0, 5);
      guest = await this.guests.save(guest);
    } else {
      // 防薅补齐：若该设备指纹或 deviceId 此前已有访客耗过试用并转正，新访客直接继承 0 剩余试用额度
      let deviceAlreadyClaimed = false;
      if (fingerprintHash) {
        const priorClaimed = await this.guests.findOne({
          where: {
            fingerprint_hash: fingerprintHash,
            trial_used_count: MoreThan(0),
          },
          order: { created_at: 'DESC' },
        });
        deviceAlreadyClaimed = Boolean(priorClaimed);
      }
      if (!deviceAlreadyClaimed) {
        const priorSameDevice = await this.guests.findOne({
          where: { device_id_hash: deviceIdHash },
          order: { created_at: 'DESC' },
        });
        if (priorSameDevice && priorSameDevice.trial_used_count > 0) {
          deviceAlreadyClaimed = true;
        }
      }
      // 同指纹新建访客频率限制（每小时最多新建 2 个不同主体）
      if (fingerprintHash) {
        const fpKey = `rl:guest-fp-new:${fingerprintHash}:${businessDate()}`;
        const fpCount = await this.cache.incr({ key: fpKey });
        if (fpCount === 1) await this.cache.expire({ key: fpKey, ttl: 3600 });
        if (fpCount > Number(process.env.GUEST_FP_HOURLY_NEW_LIMIT || 2)) {
          throw new CodedError({ code: ErrorCode.COMMON_RATE_LIMITED });
        }
      }
      const created = this.guests.create({
        nickname: '',
        status: AppGuestStatus.active,
        role_id: role.id,
        role_code: APP_GUEST_ROLE_CODE,
        device_id_hash: deviceIdHash,
        fingerprint_hash: fingerprintHash,
        device_id_hashes: [deviceIdHash],
        language: language || null,
        source: source || null,
        first_ip: ip || null,
        last_ip: ip || null,
        user_agent: cleanUa,
        last_active_at: now,
        expires_at: expiresAt,
        trial_used_count: deviceAlreadyClaimed ? this.trialLimit() : 0,
        bound_user_id: null,
        bound_at: null,
      });
      created.nickname = `访客${randomUUID().slice(0, 4).toUpperCase()}`;
      guest = await this.guests.save(created);
    }

    const token = this.tokens.sign({
      id: guest.id,
      guest: true,
      expiresInSeconds: Math.floor(this.ttlMs() / 1000),
    });
    return {
      token,
      device_id: deviceId,
      is_new_guest: isNewGuest,
      expires_at: guest.expires_at.toISOString(),
      guest: this.toProfile({ guest }),
    };
  }

  async accountInfo({ guest }: { guest: AppGuest }): Promise<GuestProfileResponseDto> {
    return this.toProfile({ guest });
  }

  static hashClientId(raw: string): string {
    return createHash('sha256').update(raw.trim()).digest('hex');
  }

  /** 原子预扣访客终身试用额度 + IP 日额度 + 指纹日额度，返回失败补偿凭证（管道分隔）。 */
  async consumeTrial({ guest, ip }: { guest: AppGuest; ip: string }): Promise<string> {
    const limit = this.trialLimit();
    const result = await this.guests
      .createQueryBuilder()
      .update(AppGuest)
      .set({ trial_used_count: () => '"trial_used_count" + 1' })
      .where('id = :id AND status = :status AND "trial_used_count" < :limit', {
        id: guest.id,
        status: AppGuestStatus.active,
        limit,
      })
      .execute();
    if (!result.affected) {
      throw new CodedError({ code: ErrorCode.TRIP_GENERATE_LIMIT_REACHED });
    }

    const ipKey = this.ipTrialKey({ ip });
    const fpKey = `quota:guest-fp:${guest.fingerprint_hash || guest.device_id_hash}:${businessDate()}`;
    const reserved: string[] = [];
    try {
      const ipCount = await this.cache.incr({ key: ipKey });
      reserved.push(ipKey);
      if (ipCount === 1) await this.cache.expire({ key: ipKey, ttl: TRIAL_IP_TTL_SECONDS });
      if (ipCount > Number(process.env.GUEST_IP_DAILY_TRIAL_LIMIT || 5)) {
        throw new CodedError({ code: ErrorCode.TRIP_GENERATE_LIMIT_REACHED });
      }

      const fpCount = await this.cache.incr({ key: fpKey });
      reserved.push(fpKey);
      if (fpCount === 1) await this.cache.expire({ key: fpKey, ttl: TRIAL_IP_TTL_SECONDS });
      if (fpCount > Number(process.env.GUEST_FP_DAILY_TRIAL_LIMIT || 3)) {
        throw new CodedError({ code: ErrorCode.TRIP_GENERATE_LIMIT_REACHED });
      }
    } catch (err) {
      await this.refundCounters({ guestId: guest.id, keys: reserved });
      throw err;
    }
    return [guest.id, ...reserved].join('|');
  }

  async refundTrialKey({ key }: { key: string }): Promise<void> {
    const [guestId, ...keys] = key.split('|');
    if (!guestId) return;
    await this.refundCounters({ guestId, keys: keys.filter(Boolean) });
  }

  private async refundCounters({ guestId, keys }: { guestId: string; keys: string[] }): Promise<void> {
    await this.guests
      .createQueryBuilder()
      .update(AppGuest)
      .set({ trial_used_count: () => 'GREATEST("trial_used_count" - 1, 0)' })
      .where('id = :id', { id: guestId })
      .execute();
    for (const k of keys) {
      await this.cache.decr({ key: k });
    }
  }

  /** 登录/注册时把访客期间产生的行程合并到正式用户，并让旧访客 token 即刻失效。 */
  async mergeIntoUser({
    guestToken,
    userId,
  }: {
    guestToken?: string | null;
    userId: string;
  }): Promise<{ merged: boolean }> {
    if (!guestToken || !guestToken.trim()) return { merged: false };
    let guestId: string;
    try {
      const principal = this.tokens.verify({ token: guestToken.trim() });
      if (principal.principalType !== 'guest') return { merged: false };
      guestId = principal.id;
    } catch {
      return { merged: false };
    }

    return this.guests.manager.transaction(async (manager) => {
      const now = new Date();
      const claim = await manager
        .createQueryBuilder()
        .update(AppGuest)
        .set({
          status: AppGuestStatus.converted,
          bound_user_id: userId,
          bound_at: now,
        })
        .where('id = :id AND status = :active AND "bound_user_id" IS NULL', {
          id: guestId,
          active: AppGuestStatus.active,
        })
        .execute();
      if (!claim.affected) {
        return { merged: false };
      }
      await manager
        .createQueryBuilder()
        .update(Trip)
        .set({ user_id: userId, guest_id: null })
        .where('guest_id = :guestId', { guestId })
        .execute();
      return { merged: true };
    });
  }

  private subnetOf(ip: string): string {
    const clean = (ip || 'unknown').replace(/^::ffff:/, '');
    const m = clean.match(/^(\d+)\.(\d+)\.(\d+)\./);
    return m ? `${m[1]}.${m[2]}.${m[3]}.0/24` : clean;
  }

  private async checkCreateRate({
    ip,
    fingerprintHash,
  }: {
    ip: string;
    fingerprintHash?: string | null;
  }): Promise<void> {
    const safeIp = ip || 'unknown';
    // 单 IP 每小时新建上限（默认收紧为 5）
    const hourKey = `rl:guest-create:${safeIp}`;
    const hourCount = await this.cache.incr({ key: hourKey });
    if (hourCount === 1) await this.cache.expire({ key: hourKey, ttl: 3600 });
    if (hourCount > Number(process.env.GUEST_CREATE_IP_LIMIT || 5)) {
      throw new CodedError({ code: ErrorCode.COMMON_RATE_LIMITED });
    }
    // 单 IP 每日新建上限（默认 10）
    const dayKey = `rl:guest-create-day:${safeIp}:${businessDate()}`;
    const dayCount = await this.cache.incr({ key: dayKey });
    if (dayCount === 1) await this.cache.expire({ key: dayKey, ttl: TRIAL_IP_TTL_SECONDS });
    if (dayCount > Number(process.env.GUEST_CREATE_IP_DAILY_LIMIT || 10)) {
      throw new CodedError({ code: ErrorCode.COMMON_RATE_LIMITED });
    }
    // 单 /24 网段每日新建上限（默认 30，防代理池连号轮换）
    const subnet = this.subnetOf(safeIp);
    if (subnet !== 'unknown') {
      const subKey = `rl:guest-create-subnet:${subnet}:${businessDate()}`;
      const subCount = await this.cache.incr({ key: subKey });
      if (subCount === 1) await this.cache.expire({ key: subKey, ttl: TRIAL_IP_TTL_SECONDS });
      if (subCount > Number(process.env.GUEST_CREATE_SUBNET_DAILY_LIMIT || 30)) {
        throw new CodedError({ code: ErrorCode.COMMON_RATE_LIMITED });
      }
    }
    // 同指纹尝试频率限制（防高频探测脚本）
    if (fingerprintHash) {
      const fpAttemptKey = `rl:guest-fp-attempt:${fingerprintHash}`;
      const att = await this.cache.incr({ key: fpAttemptKey });
      if (att === 1) await this.cache.expire({ key: fpAttemptKey, ttl: 3600 });
      if (att > Number(process.env.GUEST_FP_HOURLY_ATTEMPT_LIMIT || 12)) {
        throw new CodedError({ code: ErrorCode.COMMON_RATE_LIMITED });
      }
    }
  }

  private ipTrialKey({ ip }: { ip: string }): string {
    return `quota:guest-ip:${ip || 'unknown'}:${businessDate()}`;
  }

  private toProfile({ guest }: { guest: AppGuest }): GuestProfileResponseDto {
    const limit = this.trialLimit();
    return {
      id: guest.id,
      nickname: guest.nickname,
      principal_type: 'guest',
      role_code: guest.role_code || APP_GUEST_ROLE_CODE,
      status: guest.status,
      trial_limit: limit,
      trial_used_count: guest.trial_used_count,
      trial_remaining: Math.max(0, limit - guest.trial_used_count),
      expires_at: guest.expires_at.toISOString(),
    };
  }
}

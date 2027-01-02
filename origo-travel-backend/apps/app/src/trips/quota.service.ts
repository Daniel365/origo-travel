import { Injectable } from '@nestjs/common';
import { businessDate, CodedError, ErrorCode, UserPlan } from '@travel/core';
import { MembershipPlanService } from '@travel/middleground';
import { CacheService } from '@travel/redis';

const KEY_TTL_SECONDS = 2 * 24 * 3600;

/** Daily AI generation allowance, counted in Redis per China calendar day. */
@Injectable()
export class QuotaService {
  constructor(
    private readonly cache: CacheService,
    private readonly plans: MembershipPlanService,
  ) {}

  /** Latest enabled plan config wins; falls back to env defaults when unconfigured. */
  async limitFor({
    plan,
    planCode,
  }: {
    plan: UserPlan;
    planCode?: string | null;
  }): Promise<number> {
    return this.plans.dailyLimitFor({ plan, planCode });
  }

  async used({ userId }: { userId: string }): Promise<number> {
    return Number((await this.cache.get({ key: this.key({ userId }) })) || 0);
  }

  /**
   * Reserves one generation (plus shared device/IP buckets for free plan); returns composite keys
   * joined by '|' so refund() can release every reserved counter atomically on failure.
   */
  async consume({
    userId,
    plan,
    planCode,
    ip,
    deviceHash,
  }: {
    userId: string;
    plan: UserPlan;
    planCode?: string | null;
    ip?: string;
    deviceHash?: string | null;
  }): Promise<string> {
    const keys: string[] = [];
    const reserve = async (key: string, limit: number) => {
      const count = await this.cache.incr({ key });
      keys.push(key);
      if (count === 1) {
        await this.cache.expire({ key, ttl: KEY_TTL_SECONDS });
      }
      if (count > limit) {
        throw new CodedError({ code: ErrorCode.TRIP_GENERATE_LIMIT_REACHED });
      }
    };

    try {
      await reserve(this.key({ userId }), await this.limitFor({ plan, planCode }));
      if (plan !== UserPlan.member) {
        const devLimit = Number(process.env.FREE_DEVICE_DAILY_LIMIT || 3);
        if (deviceHash && devLimit > 0) {
          await reserve(`quota:gen-device:${deviceHash}:${businessDate()}`, devLimit);
        }
        const ipLimit = Number(process.env.FREE_IP_DAILY_LIMIT || 20);
        if (ip && ipLimit > 0) {
          await reserve(`quota:gen-ip:${ip}:${businessDate()}`, ipLimit);
        }
      }
    } catch (err) {
      for (const k of keys) await this.cache.decr({ key: k });
      throw err;
    }
    return keys.join('|');
  }

  async refund({ key }: { key: string }): Promise<void> {
    for (const k of key.split('|').filter(Boolean)) {
      await this.cache.decr({ key: k });
    }
  }

  private key({ userId }: { userId: string }): string {
    return `quota:gen:${userId}:${businessDate()}`;
  }
}

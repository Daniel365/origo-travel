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

  /** Reserves one generation; returns the key to refund if the generation fails. */
  async consume({
    userId,
    plan,
    planCode,
  }: {
    userId: string;
    plan: UserPlan;
    planCode?: string | null;
  }): Promise<string> {
    const key = this.key({ userId });
    const count = await this.cache.incr({ key });
    if (count === 1) {
      await this.cache.expire({ key, ttl: KEY_TTL_SECONDS });
    }
    if (count > (await this.limitFor({ plan, planCode }))) {
      await this.cache.decr({ key });
      throw new CodedError({ code: ErrorCode.TRIP_GENERATE_LIMIT_REACHED });
    }
    return key;
  }

  async refund({ key }: { key: string }): Promise<void> {
    await this.cache.decr({ key });
  }

  private key({ userId }: { userId: string }): string {
    return `quota:gen:${userId}:${businessDate()}`;
  }
}

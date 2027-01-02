import { Injectable } from '@nestjs/common';
import { CodedError, ErrorCode } from '@travel/core';
import { CacheService } from '@travel/redis';

/** Fixed-window attempt counter for login / register brute-force protection. */
@Injectable()
export class AttemptLimiter {
  constructor(private readonly cache: CacheService) {}

  async hit({
    key,
    limit,
    windowSeconds,
  }: {
    key: string;
    limit: number;
    windowSeconds: number;
  }): Promise<void> {
    const count = await this.cache.incr({ key: `limit:${key}` });
    if (count === 1) {
      await this.cache.expire({ key: `limit:${key}`, ttl: windowSeconds });
    }
    if (count > limit) {
      throw new CodedError({ code: ErrorCode.COMMON_RATE_LIMITED });
    }
  }

  async reset({ key }: { key: string }): Promise<void> {
    await this.cache.del({ key: `limit:${key}` });
  }
}

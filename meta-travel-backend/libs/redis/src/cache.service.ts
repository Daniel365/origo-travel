import { Inject, Injectable, OnModuleDestroy } from '@nestjs/common';
import Redis from 'ioredis';
import { REDIS_CLIENT, REDIS_KEY_PREFIX } from './redis.constants';

@Injectable()
export class CacheService implements OnModuleDestroy {
  constructor(@Inject(REDIS_CLIENT) private readonly client: Redis) {}

  key({ key }: { key: string }): string {
    return `${REDIS_KEY_PREFIX}${key}`;
  }

  async get({ key }: { key: string }): Promise<string | null> {
    return this.client.get(this.key({ key }));
  }

  async set({ key, value, ttl }: { key: string; value: string; ttl?: number }): Promise<void> {
    if (ttl && ttl > 0) {
      await this.client.set(this.key({ key }), value, 'EX', ttl);
      return;
    }
    await this.client.set(this.key({ key }), value);
  }

  async del({ key }: { key: string }): Promise<number> {
    return this.client.del(this.key({ key }));
  }

  async incr({ key }: { key: string }): Promise<number> {
    return this.client.incr(this.key({ key }));
  }

  async decr({ key }: { key: string }): Promise<number> {
    return this.client.decr(this.key({ key }));
  }

  async expire({ key, ttl }: { key: string; ttl: number }): Promise<number> {
    return this.client.expire(this.key({ key }), ttl);
  }

  async getJson<T>({ key }: { key: string }): Promise<T | null> {
    const raw = await this.get({ key });
    if (raw === null) {
      return null;
    }
    return JSON.parse(raw) as T;
  }

  async setJson({ key, value, ttl }: { key: string; value: unknown; ttl?: number }): Promise<void> {
    await this.set({ key, value: JSON.stringify(value), ttl });
  }

  async onModuleDestroy(): Promise<void> {
    if (this.client.status !== 'end') {
      await this.client.quit();
    }
  }
}

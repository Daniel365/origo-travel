import { DynamicModule, Global, Module } from '@nestjs/common';
import Redis from 'ioredis';
import { CacheService } from './cache.service';
import { REDIS_CLIENT } from './redis.constants';

export interface RedisOptions {
  host: string;
  port: number;
  password?: string;
  db?: number;
}

export class RedisEnv {
  static options(): RedisOptions {
    return {
      host: process.env.REDIS_HOST || '127.0.0.1',
      port: Number(process.env.REDIS_PORT || 63790),
      password: process.env.REDIS_PASSWORD || undefined,
      db: Number(process.env.REDIS_DB || 0),
    };
  }
}

@Global()
@Module({})
export class RedisModule {
  static forRoot({
    useFactory,
  }: { useFactory?: () => RedisOptions | Promise<RedisOptions> } = {}): DynamicModule {
    let factory = useFactory;
    if (!factory) {
      factory = () => RedisEnv.options();
    }
    return {
      module: RedisModule,
      providers: [
        {
          provide: REDIS_CLIENT,
          useFactory: async () => {
            const options = await factory();
            return new Redis({
              host: options.host,
              port: options.port,
              password: options.password,
              db: options.db,
              lazyConnect: false,
              maxRetriesPerRequest: 2,
            });
          },
        },
        CacheService,
      ],
      exports: [CacheService, REDIS_CLIENT],
    };
  }
}

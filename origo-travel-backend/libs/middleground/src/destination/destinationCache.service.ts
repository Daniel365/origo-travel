import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { CacheService } from '@travel/redis';
import { Repository } from 'typeorm';
import { Destination } from '../entities/destination.entity';

export interface DestinationBrief {
  code: string;
  name: string;
  keywords: string[];
}

export const DESTINATION_CACHE_KEY = 'dest:enabled';
export const DESTINATION_CACHE_TTL = 60;

@Injectable()
export class DestinationCacheService {
  constructor(
    @InjectRepository(Destination) private readonly repo: Repository<Destination>,
    private readonly cache: CacheService,
  ) {}

  async listEnabled(): Promise<DestinationBrief[]> {
    const cached = await this.cache.getJson<DestinationBrief[]>({ key: DESTINATION_CACHE_KEY });
    if (cached) {
      return cached;
    }
    const rows = await this.repo.find({ where: { enabled: true }, order: { created_at: 'ASC' } });
    const list = rows.map((row) => ({ code: row.code, name: row.name, keywords: row.keywords }));
    await this.cache.setJson({
      key: DESTINATION_CACHE_KEY,
      value: list,
      ttl: DESTINATION_CACHE_TTL,
    });
    return list;
  }

  /** First enabled destination whose keyword (or name) appears in the query. */
  async matchQuery({ query }: { query: string }): Promise<DestinationBrief | null> {
    const list = await this.listEnabled();
    const hit = list.find(
      (d) => query.includes(d.name) || d.keywords.some((k) => k && query.includes(k)),
    );
    if (!hit) {
      return null;
    }
    return hit;
  }

  async invalidate(): Promise<void> {
    await this.cache.del({ key: DESTINATION_CACHE_KEY });
  }
}

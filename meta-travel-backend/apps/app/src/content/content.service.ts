import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Attraction, PromptTemplate, RecommendedRoute } from '@travel/middleground';
import { Repository } from 'typeorm';

/** Read-only operator-maintained content catalog for the discover experience. */
@Injectable()
export class ContentService {
  constructor(
    @InjectRepository(RecommendedRoute) private readonly routes: Repository<RecommendedRoute>,
    @InjectRepository(PromptTemplate) private readonly prompts: Repository<PromptTemplate>,
    @InjectRepository(Attraction) private readonly attractions: Repository<Attraction>,
  ) {}

  routesList(destinationCode?: string) {
    return this.routes.find({
      where: {
        enabled: true,
        ...(destinationCode ? { destinationCode } : {}),
      },
      order: { sortOrder: 'ASC', createdAt: 'DESC' },
    });
  }

  promptsList(destinationCode?: string, routeCode?: string) {
    const where: Record<string, unknown> = { enabled: true };
    if (destinationCode) {
      where.destinationCode = destinationCode;
    }
    if (routeCode) {
      where.routeCode = routeCode;
    }
    return this.prompts.find({
      where: where as never,
      order: { sortOrder: 'ASC', createdAt: 'DESC' },
    });
  }

  attractionsList(destinationCode?: string, regionCode?: string) {
    const where: Record<string, unknown> = { enabled: true };
    if (destinationCode) {
      where.destinationCode = destinationCode;
    }
    if (regionCode) {
      where.regionCode = regionCode;
    }
    return this.attractions.find({
      where: where as never,
      order: { sortOrder: 'ASC', createdAt: 'DESC' },
    });
  }
}

import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { buildAttractionOtaLinks } from '@travel/core';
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
        ...(destinationCode ? { destination_code: destinationCode } : {}),
      },
      order: { sort_order: 'ASC', created_at: 'DESC' },
    });
  }

  promptsList(destinationCode?: string, routeCode?: string) {
    const where: Record<string, unknown> = { enabled: true };
    if (destinationCode) {
      where.destination_code = destinationCode;
    }
    if (routeCode) {
      where.route_code = routeCode;
    }
    return this.prompts.find({
      where: where,
      order: { sort_order: 'ASC', created_at: 'DESC' },
    });
  }

  async attractionsList(destinationCode?: string, regionCode?: string) {
    const where: Record<string, unknown> = { enabled: true };
    if (destinationCode) {
      where.destination_code = destinationCode;
    }
    if (regionCode) {
      where.region_code = regionCode;
    }
    const rows = await this.attractions.find({
      where: where,
      order: { sort_order: 'ASC', created_at: 'DESC' },
    });

    return rows.map((row) => ({
      ...row,
      ota_links: buildAttractionOtaLinks({ name: row.name, allianceId: process.env.CTRIP_ALLIANCE_ID }),
    }));
  }
}

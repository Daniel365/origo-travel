import { buildAttractionOtaLinks, CodedError, DICT_GROUPS, ErrorCode } from '@travel/core';
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Attraction, CodeDictionaryService, PromptTemplate, RecommendedRoute } from '@travel/middleground';
import { Repository } from 'typeorm';
import { AttractionDto, PromptDto, RouteDto } from './content.dto';

export interface ContentListFilter {
  destination_code?: string;
  country_code?: string;
  continent_code?: string;
  city_code?: string;
  category?: string;
  theme?: string;
  enabled?: string | boolean;
  keyword?: string;
}

@Injectable()
export class ConsoleContentService {
  constructor(
    @InjectRepository(RecommendedRoute) private readonly routes: Repository<RecommendedRoute>,
    @InjectRepository(PromptTemplate) private readonly prompts: Repository<PromptTemplate>,
    @InjectRepository(Attraction) private readonly attractions: Repository<Attraction>,
    private readonly codeDict: CodeDictionaryService,
  ) {}

  private async resolveDestinationFilter(filter: ContentListFilter): Promise<string | undefined> {
    const raw = filter.destination_code || filter.country_code;
    if (!raw) return undefined;
    return this.codeDict.normalizeDestinationRef(raw);
  }

  async listRoutes(filter: ContentListFilter = {}) {
    const destinationCode = await this.resolveDestinationFilter(filter);
    const where: Record<string, unknown> = {};
    if (destinationCode) where.destination_code = destinationCode;
    if (filter.enabled !== undefined && filter.enabled !== '') {
      where.enabled = filter.enabled === true || filter.enabled === 'true' || filter.enabled === '1';
    }
    const rows = await this.routes.find({
      where,
      order: { sort_order: 'ASC', created_at: 'DESC' },
    });
    let filtered = rows;
    if (filter.theme) {
      const themeCode = (await this.codeDict.resolveDictCode(DICT_GROUPS.destinationCategory, filter.theme)) || filter.theme;
      filtered = filtered.filter((r) => r.theme === themeCode);
    }
    if (filter.city_code) {
      filtered = filtered.filter((r) => (r.city_codes || []).includes(filter.city_code as string) || (r.cities || []).includes(filter.city_code as string));
    }
    if (filter.continent_code) {
      const countries = await this.codeDict.listCountriesMap();
      const cc = filter.continent_code.toUpperCase();
      const codes = new Set<string>();
      for (const c of countries.values()) if (c.continent_code === cc) codes.add(c.code);
      filtered = filtered.filter((r) => codes.has(r.destination_code));
    }
    if (filter.keyword) {
      const kw = filter.keyword.toLowerCase();
      filtered = filtered.filter((r) => r.title.toLowerCase().includes(kw) || r.code.toLowerCase().includes(kw));
    }
    return this.codeDict.decorateRoutes(filtered);
  }

  async getRouteOrFail(id: string) {
    const row = await this.routes.findOne({ where: { id } });
    if (!row) throw new CodedError({ code: ErrorCode.COMMON_NOT_FOUND });
    const [decorated] = await this.codeDict.decorateRoutes([row]);
    return decorated;
  }

  async createRoute(dto: RouteDto) {
    const norm = await this.codeDict.normalizeRouteInput(dto);
    const row = await this.routes.save(
      this.routes.create({
        ...dto,
        destination_code: norm.destination_code || dto.destination_code,
        theme: norm.theme || 'classic',
        city_codes: norm.city_codes || [],
        cities: norm.cities || [],
      }),
    );
    const [decorated] = await this.codeDict.decorateRoutes([row]);
    return decorated;
  }

  async updateRoute(id: string, dto: Partial<RouteDto>) {
    const entity = await this.routes.findOne({ where: { id } });
    if (!entity) throw new CodedError({ code: ErrorCode.COMMON_NOT_FOUND });
    const merged = this.routes.merge(entity, dto);
    const norm = await this.codeDict.normalizeRouteInput({
      destination_code: merged.destination_code,
      theme: merged.theme,
      city_codes: dto.city_codes ?? merged.city_codes,
      cities: dto.cities ?? merged.cities,
    });
    merged.destination_code = norm.destination_code || merged.destination_code;
    merged.theme = norm.theme || 'classic';
    merged.city_codes = norm.city_codes || [];
    merged.cities = norm.cities || [];
    const saved = await this.routes.save(merged);
    const [decorated] = await this.codeDict.decorateRoutes([saved]);
    return decorated;
  }

  removeRoute(id: string) {
    return this.routes.delete({ id });
  }

  listPrompts(destinationCode?: string) {
    return this.prompts.find({
      where: destinationCode ? { destination_code: destinationCode } : {},
      order: { sort_order: 'ASC', created_at: 'DESC' },
    });
  }

  async getPromptOrFail(id: string) {
    const row = await this.prompts.findOne({ where: { id } });
    if (!row) throw new CodedError({ code: ErrorCode.COMMON_NOT_FOUND });
    return row;
  }

  createPrompt(dto: PromptDto) {
    return this.prompts.save(this.prompts.create(dto));
  }

  async updatePrompt(id: string, dto: Partial<PromptDto>) {
    const entity = await this.prompts.findOne({ where: { id } });
    if (!entity) throw new CodedError({ code: ErrorCode.COMMON_NOT_FOUND });
    return this.prompts.save(this.prompts.merge(entity, dto));
  }

  removePrompt(id: string) {
    return this.prompts.delete({ id });
  }

  async listAttractions(filter: ContentListFilter | string = {}) {
    const f: ContentListFilter = typeof filter === 'string' ? { destination_code: filter } : filter;
    const destinationCode = await this.resolveDestinationFilter(f);
    const where: Record<string, unknown> = {};
    if (destinationCode) where.destination_code = destinationCode;
    if (f.city_code) where.city_code = f.city_code;
    if (f.category) {
      const cat = (await this.codeDict.resolveDictCode(DICT_GROUPS.poiCategory, f.category)) || f.category;
      where.category = cat;
    }
    if (f.enabled !== undefined && f.enabled !== '') {
      where.enabled = f.enabled === true || f.enabled === 'true' || f.enabled === '1';
    }
    const rows = await this.attractions.find({
      where,
      order: { sort_order: 'ASC', created_at: 'DESC' },
    });
    let filtered = rows;
    if (f.continent_code) {
      const countries = await this.codeDict.listCountriesMap();
      const cc = f.continent_code.toUpperCase();
      const codes = new Set<string>();
      for (const c of countries.values()) if (c.continent_code === cc) codes.add(c.code);
      filtered = filtered.filter((r) => codes.has(r.destination_code));
    }
    if (f.keyword) {
      const kw = f.keyword.toLowerCase();
      filtered = filtered.filter((r) => r.name.toLowerCase().includes(kw) || r.code.toLowerCase().includes(kw));
    }
    const decorated = await this.codeDict.decorateAttractions(filtered);
    return decorated.map((row) => ({
      ...row,
      ota_links: buildAttractionOtaLinks({ name: row.name, allianceId: process.env.CTRIP_ALLIANCE_ID }),
    }));
  }

  async getAttractionOrFail(id: string) {
    const entity = await this.attractions.findOne({ where: { id } });
    if (!entity) throw new CodedError({ code: ErrorCode.COMMON_NOT_FOUND });
    const [decorated] = await this.codeDict.decorateAttractions([entity]);
    return {
      ...decorated,
      ota_links: buildAttractionOtaLinks({ name: entity.name, allianceId: process.env.CTRIP_ALLIANCE_ID }),
    };
  }

  async createAttraction(dto: AttractionDto) {
    const norm = await this.codeDict.normalizeAttractionInput(dto);
    const saved = await this.attractions.save(
      this.attractions.create({
        ...dto,
        destination_code: norm.data.destination_code || dto.destination_code,
        category: norm.data.category || dto.category || 'other',
        city_code: norm.data.city_code || '',
      }),
    );
    const [decorated] = await this.codeDict.decorateAttractions([saved]);
    return this.withOtaLinks(saved, decorated);
  }

  async updateAttraction(id: string, dto: Partial<AttractionDto>) {
    const entity = await this.attractions.findOne({ where: { id } });
    if (!entity) throw new CodedError({ code: ErrorCode.COMMON_NOT_FOUND });
    const merged = this.attractions.merge(entity, dto);
    const norm = await this.codeDict.normalizeAttractionInput({
      destination_code: merged.destination_code,
      category: merged.category,
      city_code: merged.city_code || '',
      region_code: merged.region_code,
      name: merged.name,
    });
    merged.destination_code = norm.data.destination_code || merged.destination_code;
    merged.category = norm.data.category || 'other';
    merged.city_code = norm.data.city_code || '';
    const saved = await this.attractions.save(merged);
    const [decorated] = await this.codeDict.decorateAttractions([saved]);
    return this.withOtaLinks(saved, decorated);
  }

  private withOtaLinks(row: Attraction, decorated?: object) {
    return {
      ...row,
      ...decorated,
      ota_links: buildAttractionOtaLinks({ name: row.name, allianceId: process.env.CTRIP_ALLIANCE_ID }),
    };
  }

  removeAttraction(id: string) {
    return this.attractions.delete({ id });
  }
}

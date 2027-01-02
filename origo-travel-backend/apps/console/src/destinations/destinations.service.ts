import { snakeToCamelDeep } from '@travel/core';
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { CONTINENT_LABELS, CodedError, ErrorCode, ErrorCodeValue } from '@travel/core';
import {
  BaseCrudService,
  CodeDictionaryService,
  Destination,
  DestinationCacheService,
  PageQuery,
} from '@travel/middleground';
import { Repository } from 'typeorm';
import { DestinationDto } from './destinations.dto';

/** Destination knowledge base. code 全局唯一且不可变；iso2/continent/subregion 关联标准国家库。 */
@Injectable()
export class DestinationsService extends BaseCrudService<Destination> {
  protected readonly notFoundCode: ErrorCodeValue = ErrorCode.DESTINATION_NOT_FOUND;

  constructor(
    @InjectRepository(Destination) repo: Repository<Destination>,
    private readonly cache: DestinationCacheService,
    private readonly codeDict: CodeDictionaryService,
  ) {
    super(repo);
  }

  protected keywordColumns(): string[] {
    return ['name', 'code', 'iso2'];
  }

  async listDestinations({
    query,
  }: {
    query: PageQuery & { continent_code?: string; iso2?: string };
  }) {
    const { page, pageSize } = this.normalizePage({ query });
    const qb = this.repo.createQueryBuilder('d').orderBy('d.code', 'ASC');
    if (query.keyword) {
      qb.where('(d.name ILIKE :kw OR d.code ILIKE :kw OR d.iso2 ILIKE :kw)', {
        kw: `%${query.keyword}%`,
      });
    }
    if (query.continent_code) qb.andWhere('d.continent_code = :cc', { cc: query.continent_code.toUpperCase() });
    if (query.iso2) qb.andWhere('d.iso2 = :iso2', { iso2: query.iso2.toUpperCase() });
    const [rows, total] = await qb
      .skip((page - 1) * pageSize)
      .take(pageSize)
      .getManyAndCount();
    return { list: await this.withGeoLabels(rows), page_info: { total, page, page_size: pageSize } };
  }

  async getEnrichedOrFail({ id }: { id: string }) {
    const entity = await this.getOrFail({ id });
    const [decorated] = await this.withGeoLabels([entity]);
    return decorated;
  }

  private async withGeoLabels(rows: Destination[]) {
    const countries = await this.codeDict.listCountriesMap();
    const byIso = new Map<string, string>();
    for (const c of countries.values()) if (!byIso.has(c.iso2)) byIso.set(c.iso2, c.name_zh || c.name_en);
    return rows.map((r) => ({
      ...r,
      continent_name: CONTINENT_LABELS[r.continent_code]?.zh || r.continent_code,
      country_name: (r.iso2 && byIso.get(r.iso2)) || this.codeDict.resolveCountrySync(r.code)?.name_zh || r.name,
    }));
  }

  async createDestination({ dto }: { dto: DestinationDto }): Promise<Destination> {
    await this.assertCodeFree({ code: dto.code });
    const data = await this.toEntityData(dto);
    const created = await this.create({ data });
    await this.cache.invalidate();
    return created;
  }

  async updateDestination({ id, dto }: { id: string; dto: DestinationDto }): Promise<Destination> {
    const entity = await this.getOrFail({ id });
    if (dto.code !== entity.code) {
      throw new CodedError({ code: ErrorCode.COUNTRY_CODE_IMMUTABLE });
    }
    Object.assign(entity, await this.toEntityData(dto));
    const saved = await this.repo.save(entity);
    await this.cache.invalidate();
    return saved;
  }

  async removeDestination({ id }: { id: string }): Promise<{ id: string }> {
    await this.getOrFail({ id });
    await this.repo.delete({ id });
    await this.cache.invalidate();
    return { id };
  }

  private async toEntityData(dto: DestinationDto): Promise<Partial<Destination>> {
    const raw = dto as unknown as Record<string, unknown>;
    const data: Record<string, unknown> = { ...raw };
    for (const key of ['budget_base', 'hotels', 'packing', 'countdown']) {
      if (raw[key] !== undefined) data[key] = snakeToCamelDeep(raw[key]);
    }
    const country =
      (await this.codeDict.resolveCountry(dto.code)) ||
      (dto.iso2 ? await this.codeDict.resolveCountry(dto.iso2) : null);
    const iso2 = country?.iso2 || (dto.iso2 ? dto.iso2.toUpperCase() : '');
    data.iso2 = iso2;
    data.continent_code = country?.continent_code || '';
    data.subregion_code = country?.subregion_code || '';
    if (!country) await this.codeDict.recordUnresolved('destination_code', dto.code, { source: 'destination_create' });
    return data as unknown as Partial<Destination>;
  }

  private async assertCodeFree({ code, ownId }: { code: string; ownId?: string }): Promise<void> {
    const found = await this.repo.findOneBy({ code });
    if (found && found.id !== ownId) {
      throw new CodedError({ code: ErrorCode.DESTINATION_CODE_EXISTS });
    }
  }
}

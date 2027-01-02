import { Injectable, Logger } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import {
  CONTINENT_LABELS,
  COUNTRY_EXTRA_ALIASES,
  COUNTRY_SUBREGION,
  COUNTRY_ZH_NAMES,
  CodedError,
  DICT_GROUPS,
  DEFAULT_DICT_GROUP_SEEDS,
  ALL_DEFAULT_DICT_ITEM_SEEDS,
  RegionGroup,
  REGION_TO_CITY_ALIASES,
  ErrorCode,
} from '@travel/core';
import { Country } from '../entities/country.entity';
import { City } from '../entities/city.entity';
import { DictGroup } from '../entities/dictGroup.entity';
import { DictItem } from '../entities/dictItem.entity';
import { RegionMapping } from '../entities/regionMapping.entity';
import { UnresolvedCode } from '../entities/unresolvedCode.entity';
import { traditionalToSimplified } from './geonames';
import { Destination } from '../entities/destination.entity';
import { Attraction } from '../entities/attraction.entity';
import { RecommendedRoute } from '../entities/recommendedRoute.entity';
import { CirclePost } from '../entities/circlePost.entity';
import { Trip } from '../entities/trip.entity';
import { AiGenerationLog } from '../entities/aiGenerationLog.entity';
import {
  GeoCityRecord,
  assignCityCodes,
  curatedCitiesForCountry,
  fetchBufferWithTimeout,
  fetchTextWithTimeout,
  parseAdmin1Map,
  parseCountryCities,
  parseCountryInfo,
  readZipTextEntries,
  slugifyAscii,
} from './geonames';

const GEONAMES_BASE = 'https://download.geonames.org/export/dump';
const CACHE_TTL_MS = 30_000;

function normKey(value: string | null | undefined): string {
  return (value || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function clampPage(query: { page?: number; page_size?: number }) {
  const page = Math.max(1, Number(query.page) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(query.page_size) || 20));
  return { page, pageSize };
}

export interface AttractionCodeInput {
  destination_code?: string;
  category?: string;
  city_code?: string;
  region_code?: string;
  name?: string;
  lat?: number | null;
  lng?: number | null;
}

export interface RouteCodeInput {
  destination_code?: string;
  theme?: string;
  cities?: string[];
  city_codes?: string[];
}

@Injectable()
export class CodeDictionaryService {
  private readonly logger = new Logger(CodeDictionaryService.name);
  private cacheAt = 0;
  private groupsCache = new Map<string, DictItem[]>();
  private countryByCode = new Map<string, Country>();
  private countryAlias = new Map<string, Country>();
  private cityByCode = new Map<string, City>();
  private resolveCache = new Map<string, string | null>();

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @InjectRepository(Country) private readonly countryRepo: Repository<Country>,
    @InjectRepository(City) private readonly cityRepo: Repository<City>,
    @InjectRepository(DictGroup) private readonly groupRepo: Repository<DictGroup>,
    @InjectRepository(DictItem) private readonly itemRepo: Repository<DictItem>,
    @InjectRepository(RegionMapping) private readonly mappingRepo: Repository<RegionMapping>,
    @InjectRepository(UnresolvedCode) private readonly unresolvedRepo: Repository<UnresolvedCode>,
    @InjectRepository(Destination) private readonly destRepo: Repository<Destination>,
    @InjectRepository(Attraction) private readonly attractionRepo: Repository<Attraction>,
    @InjectRepository(RecommendedRoute) private readonly routeRepo: Repository<RecommendedRoute>,
    @InjectRepository(CirclePost) private readonly circleRepo: Repository<CirclePost>,
    @InjectRepository(Trip) private readonly tripRepo: Repository<Trip>,
    @InjectRepository(AiGenerationLog) private readonly aiLogRepo: Repository<AiGenerationLog>,
  ) {}

  invalidateCache(): void {
    this.cityHintCache.clear();
    this.cacheAt = 0;
    this.groupsCache.clear();
    this.countryByCode.clear();
    this.countryAlias.clear();
    this.cityByCode.clear();
    this.resolveCache.clear();
  }

  // ─────────────────────────── 缓存预热与字典查询 ───────────────────────────

  private async ensureCache(): Promise<void> {
    if (Date.now() - this.cacheAt < CACHE_TTL_MS && this.cacheAt > 0) return;
    const [items, countries, mappings, cities] = await Promise.all([
      this.itemRepo.find({ where: { enabled: true }, order: { sort_order: 'ASC' } }),
      this.countryRepo.find({ where: { enabled: true } }),
      this.mappingRepo.find({ where: { enabled: true } }),
      this.cityRepo.find({ where: { enabled: true }, select: ['id', 'code', 'country_code', 'iso2'] }),
    ]);
    this.groupsCache.clear();
    for (const item of items) {
      const list = this.groupsCache.get(item.group_code) || [];
      list.push(item);
      this.groupsCache.set(item.group_code, list);
    }
    this.countryByCode.clear();
    this.countryAlias.clear();
    for (const c of countries) {
      this.countryByCode.set(c.code, c);
      const keys = [c.code, c.iso2, c.iso3, c.name_zh, c.name_en];
      for (const k of keys) {
        const nk = normKey(k);
        if (nk) this.countryAlias.set(nk, c);
      }
    }
    this.cityByCode = new Map(cities.map((c) => [c.code, c]));
    for (const m of mappings) {
      if (m.target_kind === 'country') {
        const target =
          this.countryByCode.get(m.target_code) ||
          countries.find((c) => c.iso2 === m.target_code.toUpperCase());
        if (target) this.countryAlias.set(normKey(m.source_key), target);
      }
    }
    this.cacheAt = Date.now();
  }

  async getGroupItems(groupCode: string, onlyEnabled = true): Promise<DictItem[]> {
    await this.ensureCache();
    if (onlyEnabled) return this.groupsCache.get(groupCode) || [];
    return this.itemRepo.find({ where: { group_code: groupCode }, order: { sort_order: 'ASC' } });
  }

  async getItemLabels(groupCode: string): Promise<Map<string, string>> {
    const items = await this.getGroupItems(groupCode, true);
    return new Map(items.map((i) => [i.code, i.name_zh || i.name_en || i.code]));
  }

  async resolveDictCode(groupCode: string, raw: string | null | undefined): Promise<string | null> {
    const input = (raw || '').trim();
    if (!input) return null;
    await this.ensureCache();
    const items = this.groupsCache.get(groupCode) || [];
    const lower = normKey(input);
    const lowerSimp = normKey(traditionalToSimplified(input));
    const same = (val: string | null | undefined) =>
      Boolean(val) && (normKey(val) === lower || normKey(traditionalToSimplified(val)) === lowerSimp);
    const exact = items.find((i) => same(i.code) || same(i.value));
    if (exact) return exact.code;
    const named = items.find((i) => same(i.name_zh) || same(i.name_en) || same(i.name_zh_hant));
    if (named) return named.code;
    const alias = items.find((i) => (i.aliases || []).some((a) => same(a)));
    return alias ? alias.code : null;
  }

  // ─────────────────────────── 国家与城市解析 ───────────────────────────

  async listCountriesMap(): Promise<Map<string, Country>> {
    await this.ensureCache();
    return this.countryByCode;
  }

  resolveCountrySync(raw: string | null | undefined): Country | null {
    const key = normKey(raw);
    if (!key) return null;
    return this.countryAlias.get(key) || this.countryByCode.get(key) || null;
  }

  async resolveCountry(raw: string | null | undefined): Promise<Country | null> {
    await this.ensureCache();
    return this.resolveCountrySync(raw);
  }

  async resolveCountryCode(raw: string | null | undefined): Promise<string> {
    const country = await this.resolveCountry(raw);
    return country ? country.code : (raw || '').trim();
  }

  async resolveIso2(raw: string | null | undefined): Promise<string> {
    const country = await this.resolveCountry(raw);
    return country?.iso2 || '';
  }

  async resolveCity(
    raw: string | null | undefined,
    countryHint?: string,
  ): Promise<City | null> {
    const input = (raw || '').trim();
    if (!input) return null;
    await this.ensureCache();
    const hintCountry = countryHint ? await this.resolveCountry(countryHint) : null;
    const iso2 = hintCountry?.iso2 || (countryHint && /^[A-Z]{2}$/i.test(countryHint) ? countryHint.toUpperCase() : '');
    const countrySlug = hintCountry?.code || (countryHint && !iso2 ? countryHint.toLowerCase() : '');
    const cacheKey = `${countrySlug}|${iso2}|${normKey(input)}`;
    if (this.resolveCache.has(cacheKey)) {
      const cachedCode = this.resolveCache.get(cacheKey);
      if (cachedCode) return this.cityByCode.get(cachedCode) || null;
      return null;
    }

    // 1. 显式 region_mapping（target_kind = city）
    const mapping = await this.mappingRepo
      .createQueryBuilder('m')
      .where('m.enabled = true AND m.target_kind = :kind AND LOWER(m.source_key) = LOWER(:raw)', {
        kind: 'city',
        raw: input,
      })
      .orderBy('m.updated_at', 'DESC')
      .getOne();
    if (mapping) {
      const mapped = await this.cityRepo.findOne({ where: { code: mapping.target_code, enabled: true } });
      if (mapped) {
        this.cityByCode.set(mapped.code, mapped);
        this.resolveCache.set(cacheKey, mapped.code);
        return mapped;
      }
    }

    // 2. 精确匹配 code / name / name_zh / ascii_name / aliases
    const buildExactQb = () =>
      this.cityRepo
        .createQueryBuilder('c')
        .where('c.enabled = true')
        .andWhere(
          `(LOWER(c.code) = :lower OR LOWER(c.name) = :lower OR c.name_zh = :raw OR LOWER(c.ascii_name) = :lower OR EXISTS (SELECT 1 FROM jsonb_array_elements_text(c.aliases) a WHERE LOWER(a) = :lower))`,
          { lower: normKey(input), raw: input },
        );
    let candidates = await buildExactQb().orderBy('c.population', 'DESC').limit(40).getMany();
    if (iso2 || countrySlug) {
      const scoped = candidates.filter(
        (c) => (iso2 && c.iso2 === iso2) || (countrySlug && c.country_code === countrySlug),
      );
      if (scoped.length > 0) candidates = scoped;
    }
    if (candidates.length === 0) {
      this.resolveCache.set(cacheKey, null);
      return null;
    }
    const best = candidates[0];
    this.cityByCode.set(best.code, best);
    this.resolveCache.set(cacheKey, best.code);
    return best;
  }

  async searchCities(params: {
    keyword?: string;
    country_code?: string;
    iso2?: string;
    continent_code?: string;
    limit?: number;
  }): Promise<Array<City & { country_name?: string }>> {
    const limit = Math.min(100, Math.max(1, Number(params.limit) || 30));
    const qb = this.cityRepo.createQueryBuilder('c').where('c.enabled = true');
    const kw = (params.keyword || '').trim();
    if (kw) {
      qb.andWhere(
        `(c.name ILIKE :kw OR c.ascii_name ILIKE :kw OR c.name_zh ILIKE :kw OR c.code ILIKE :kw OR EXISTS (SELECT 1 FROM jsonb_array_elements_text(c.aliases) a WHERE a ILIKE :kw))`,
        { kw: `%${kw}%` },
      );
    }
    const country = params.country_code ? await this.resolveCountry(params.country_code) : null;
    if (country) {
      qb.andWhere('(c.country_code = :cc OR c.iso2 = :iso2)', { cc: country.code, iso2: country.iso2 });
    } else if (params.iso2) {
      qb.andWhere('c.iso2 = :iso2', { iso2: params.iso2.toUpperCase() });
    }
    if (params.continent_code) {
      const countries = await this.countryRepo.find({
        where: { continent_code: params.continent_code.toUpperCase(), enabled: true },
      });
      const codes = countries.map((c) => c.code);
      if (codes.length === 0) return [];
      qb.andWhere('c.country_code IN (:...codes)', { codes });
    }
    const rows = await qb
      .orderBy(params.keyword ? 'c.population' : 'c.population', 'DESC')
      .addOrderBy('c.name', 'ASC')
      .limit(limit)
      .getMany();
    const isoSet = Array.from(new Set(rows.map((r) => r.iso2)));
    const cs = isoSet.length
      ? await this.countryRepo.find({ where: { iso2: In(isoSet) } })
      : [];
    const cMap = new Map(cs.map((c) => [c.iso2, c.name_zh || c.name_en]));
    return rows.map((r) => Object.assign(r, { country_name: cMap.get(r.iso2) || r.iso2 }));
  }

  // ─────────────────────────── 未识别文本治理 ───────────────────────────

  async recordUnresolved(
    bizType: string,
    rawValue: string,
    context: Record<string, unknown> = {},
  ): Promise<void> {
    const raw = (rawValue || '').trim().slice(0, 160);
    if (!raw) return;
    try {
      const table = this.unresolvedRepo.metadata.tableName;
      await this.dataSource.query(
        `INSERT INTO ${table} (id, biz_type, raw_value, status, hit_count, context, last_seen_at, created_at, updated_at)
         VALUES (uuid_generate_v4(), $1, $2, 'pending', 1, $3::jsonb, now(), now(), now())
         ON CONFLICT (biz_type, raw_value)
         DO UPDATE SET hit_count = ${table}.hit_count + 1,
                       last_seen_at = now(),
                       updated_at = now(),
                       status = CASE WHEN ${table}.status = 'resolved' THEN 'pending' ELSE ${table}.status END`,
        [bizType.slice(0, 32), raw, JSON.stringify(context || {})],
      );
    } catch (err) {
      this.logger.warn(`recordUnresolved failed for ${bizType}:${raw}: ${(err as Error).message}`);
    }
  }

  // ─────────────────────────── 业务载荷规范化 ───────────────────────────

  async normalizeDestinationRef(raw: string | null | undefined): Promise<string> {
    const value = (raw || '').trim();
    if (!value) return '';
    const country = await this.resolveCountry(value);
    if (country) return country.code;
    await this.recordUnresolved('destination_code', value);
    return value.toLowerCase();
  }

  private cityHintCache = new Map<string, Array<{ code: string; hint: string }>>();

  /** 从景点/路线名称文本里兜底推断同城城市（如“马六甲历史城区”→ malacca），只匹配高热度城市的短别名，避免误命中。 */
  async inferCityFromText(text: string, countryHint: string): Promise<string> {
    if (!text) return '';
    const country = await this.resolveCountry(countryHint);
    if (!country) return '';
    const iso2 = country.iso2;
    await this.ensureCache();
    if (!this.cityHintCache.has(iso2)) {
      const candidates: Array<{ code: string; hint: string }> = [];
      for (const c of this.cityByCode.values()) {
        if (c.iso2 !== iso2 || !c.enabled) continue;
        for (const raw of [c.name_zh, c.name]) {
          const hint = (raw || '').trim();
          if (hint.length >= 2 && hint.length <= 8) candidates.push({ code: c.code, hint });
        }
      }
      candidates.sort((a, b) => b.hint.length - a.hint.length);
      this.cityHintCache.set(iso2, candidates.slice(0, 1200));
    }
    const list = this.cityHintCache.get(iso2) || [];
    for (const item of list) {
      if (text.includes(item.hint)) return item.code;
    }
    return '';
  }

  async normalizeAttractionInput(
    input: AttractionCodeInput,
    opts: { strictCategory?: boolean } = {},
  ): Promise<{ data: AttractionCodeInput; unresolved: Array<{ biz_type: string; raw_value: string }> }> {
    const unresolved: Array<{ biz_type: string; raw_value: string }> = [];
    const destinationCode = input.destination_code
      ? await this.normalizeDestinationRef(input.destination_code)
      : undefined;
    const iso2 = await this.resolveIso2(destinationCode);

    let category = input.category;
    if (category && category.trim()) {
      const code = await this.resolveDictCode(DICT_GROUPS.poiCategory, category);
      if (code) {
        category = code;
      } else {
        unresolved.push({ biz_type: DICT_GROUPS.poiCategory, raw_value: category.trim() });
        await this.recordUnresolved(DICT_GROUPS.poiCategory, category, {
          destination_code: destinationCode,
          name: input.name,
        });
        if (opts.strictCategory !== false) category = 'other';
      }
    }

    let cityCode = (input.city_code || '').trim();
    if (cityCode) {
      const city = await this.resolveCity(cityCode, iso2 || destinationCode);
      if (city) cityCode = city.code;
      else {
        unresolved.push({ biz_type: 'city_code', raw_value: cityCode });
        await this.recordUnresolved('city_code', cityCode, { destination_code: destinationCode, field: 'city_code' });
        cityCode = '';
      }
    } else if (input.region_code && input.region_code.trim()) {
      // 旧 region_code（如 kl / west / 沙巴）或历史 region_groups 城市名尝试推断城市
      const legacyHint = input.region_code.trim();
      const mappedLegacy = await this.mappingRepo
        .createQueryBuilder('m')
        .where('m.enabled = true AND m.target_kind = :kind AND LOWER(m.source_key) = LOWER(:raw)', {
          kind: 'city',
          raw: legacyHint,
        })
        .getOne();
      const city = await this.resolveCity(mappedLegacy?.target_code || legacyHint, iso2 || destinationCode);
      if (city) cityCode = city.code;
    }
    if (!cityCode && input.name && input.name.trim()) {
      cityCode = await this.inferCityFromText(input.name, iso2 || destinationCode);
    }

    return {
      data: {
        destination_code: destinationCode,
        category,
        city_code: cityCode,
      },
      unresolved,
    };
  }

  async normalizeRouteInput(input: RouteCodeInput): Promise<RouteCodeInput> {
    const destinationCode = input.destination_code
      ? await this.normalizeDestinationRef(input.destination_code)
      : undefined;
    const iso2 = await this.resolveIso2(destinationCode);

    let theme = input.theme;
    if (theme && theme.trim()) {
      const code = await this.resolveDictCode(DICT_GROUPS.destinationCategory, theme);
      if (code) theme = code;
      else {
        await this.recordUnresolved(DICT_GROUPS.destinationCategory, theme, {
          destination_code: destinationCode,
        });
        theme = 'classic';
      }
    }

    const rawCities = Array.isArray(input.city_codes) && input.city_codes.length > 0
      ? input.city_codes
      : Array.isArray(input.cities)
        ? input.cities
        : [];
    const cityCodes: string[] = [];
    const cityNames: string[] = [];
    for (const raw of rawCities) {
      if (!raw || !String(raw).trim()) continue;
      const city = await this.resolveCity(String(raw), iso2 || destinationCode);
      if (city) {
        if (!cityCodes.includes(city.code)) {
          cityCodes.push(city.code);
          cityNames.push(city.name_zh || city.name);
        }
      } else {
        await this.recordUnresolved('city_code', String(raw), { destination_code: destinationCode, field: 'cities' });
      }
    }
    return {
      destination_code: destinationCode,
      theme,
      city_codes: cityCodes,
      cities: cityNames.length > 0 ? cityNames : input.cities || [],
    };
  }

  async decorateAttractions<T extends Attraction>(rows: T[]): Promise<Array<T & { category_label: string; city_name: string; country_name: string }>> {
    const labels = await this.getItemLabels(DICT_GROUPS.poiCategory);
    const cityCodes = Array.from(new Set(rows.map((r) => r.city_code).filter(Boolean)));
    const cities = cityCodes.length
      ? await this.cityRepo.find({ where: { code: In(cityCodes) } })
      : [];
    const cityMap = new Map(cities.map((c) => [c.code, c.name_zh || c.name]));
    const countries = await this.listCountriesMap();
    const countryByIso = new Map<string, Country>();
    for (const c of countries.values()) if (!countryByIso.has(c.iso2)) countryByIso.set(c.iso2, c);
    const destCodes = Array.from(new Set(rows.map((r) => r.destination_code).filter(Boolean)));
    const dests = destCodes.length ? await this.destRepo.find({ where: { code: In(destCodes) } }) : [];
    const destMap = new Map(dests.map((d) => [d.code, d]));
    return rows.map((r) => {
      const dest = destMap.get(r.destination_code);
      const country =
        (dest?.iso2 && countryByIso.get(dest.iso2)) ||
        (dest?.code && this.resolveCountrySync(dest.code)) ||
        this.resolveCountrySync(r.destination_code);
      return Object.assign(r, {
        category_label: labels.get(r.category) || r.category,
        city_name: cityMap.get(r.city_code) || '',
        country_name: country ? country.name_zh || country.name_en : r.destination_code,
      });
    });
  }

  async decorateRoutes<T extends RecommendedRoute>(
    rows: T[],
  ): Promise<Array<T & { theme_label: string; city_labels: string[] }>> {
    const labels = await this.getItemLabels(DICT_GROUPS.destinationCategory);
    const codes = Array.from(new Set(rows.flatMap((r) => r.city_codes || []).filter(Boolean)));
    const cities = codes.length ? await this.cityRepo.find({ where: { code: In(codes) } }) : [];
    const cityMap = new Map(cities.map((c) => [c.code, c.name_zh || c.name]));
    return rows.map((r) =>
      Object.assign(r, {
        theme_label: labels.get(r.theme) || r.theme,
        city_labels: (r.city_codes || []).map((c) => cityMap.get(c) || c),
      }),
    );
  }

  /** 取代原 destination.region_groups 列：从标准城市库 + 目的地已有关联城市实时派生。 */
  async deriveRegionGroups(destinationCode: string): Promise<RegionGroup[]> {
    const country = await this.resolveCountry(destinationCode);
    const dest = await this.destRepo.findOne({ where: { code: destinationCode } });
    const iso2 = country?.iso2 || dest?.iso2 || '';
    const orderedCodes: string[] = [];
    const destCode = dest?.code || (await this.resolveCountryCode(destinationCode)) || destinationCode;

    // 该目的地下景点/路线已经关联到的城市优先排前面（保留沙巴/仙本那等具体度假地）
    const attrCityRows = await this.attractionRepo
      .createQueryBuilder('a')
      .select('a.city_code', 'code')
      .addSelect('COUNT(1)', 'cnt')
      .where('a.destination_code = :dc AND a.city_code != :empty', { dc: destCode, empty: '' })
      .groupBy('a.city_code')
      .orderBy('cnt', 'DESC')
      .limit(12)
      .getRawMany<{ code: string }>();
    for (const row of attrCityRows) {
      if (!orderedCodes.includes(row.code)) orderedCodes.push(row.code);
    }

    const resultCities: Array<{ code: string; label: string }> = [];
    if (orderedCodes.length > 0) {
      const cs = await this.cityRepo.find({ where: { code: In(orderedCodes) } });
      const map = new Map(cs.map((c) => [c.code, c]));
      for (const code of orderedCodes) {
        const c = map.get(code);
        if (c) resultCities.push({ code: c.code, label: c.name_zh || c.name });
      }
    }

    if (iso2) {
      const top = await this.cityRepo.find({
        where: { iso2, enabled: true },
        order: { population: 'DESC' },
        take: 30,
      });
      for (const c of top) {
        if (resultCities.length >= 14) break;
        if (resultCities.some((x) => x.code === c.code)) continue;
        const label = c.name_zh || c.name;
        if (resultCities.some((x) => x.label === label)) continue;
        resultCities.push({ code: c.code, label });
      }
    }
    if (resultCities.length === 0) return [];
    return [{ code: 'top', cities: resultCities.map((c) => c.label).slice(0, 14) }];
  }

  // ─────────────────────────── 种子与 GeoNames 同步 ───────────────────────────

  async ensureDictSeeds(): Promise<{ groups: number; items: number }> {
    let groupCount = 0;
    let itemCount = 0;
    for (const seed of DEFAULT_DICT_GROUP_SEEDS) {
      const exists = await this.groupRepo.findOneBy({ code: seed.code });
      if (!exists) {
        await this.groupRepo.save(
          this.groupRepo.create({
            code: seed.code,
            name: seed.name,
            description: seed.description,
            value_type: seed.value_type || 'string',
            builtin: seed.builtin ?? true,
            enabled: true,
            sort_order: seed.sort_order,
          }),
        );
        groupCount++;
      }
    }
    const seeds = ALL_DEFAULT_DICT_ITEM_SEEDS;
    for (const seed of seeds) {
      const exists = await this.itemRepo.findOne({
        where: { group_code: seed.group_code, code: seed.code },
      });
      if (exists) {
        const mergedAliases = Array.from(new Set([...(exists.aliases || []), ...(seed.aliases || [])]));
        if (JSON.stringify(mergedAliases) !== JSON.stringify(exists.aliases || [])) {
          exists.aliases = mergedAliases;
          await this.itemRepo.save(exists);
        }
      } else {
        await this.itemRepo.save(
          this.itemRepo.create({
            group_code: seed.group_code,
            code: seed.code,
            value: seed.value ?? seed.code,
            name_zh: seed.name_zh,
            name_zh_hant: seed.name_zh_hant || '',
            name_en: seed.name_en || '',
            aliases: seed.aliases || [],
            extra: seed.extra || {},
            enabled: true,
            sort_order: seed.sort_order,
          }),
        );
        itemCount++;
      }
    }
    for (const [sourceKey, targetCode] of Object.entries(REGION_TO_CITY_ALIASES)) {
      await this.upsertRegionMappingInternal({
        source_key: sourceKey,
        source_type: 'region_alias',
        target_kind: 'city',
        target_code: targetCode,
        enabled: true,
        remark: '内置区域/历史片区别名映射',
      });
    }
    this.invalidateCache();
    return { groups: groupCount, items: itemCount };
  }

  private async upsertRegionMappingInternal(data: {
    source_key: string;
    source_type: string;
    target_kind: string;
    target_code: string;
    enabled: boolean;
    remark?: string;
  }): Promise<boolean> {
    const key = (data.source_key || '').trim();
    if (!key || !data.target_code) return false;
    const existing = await this.mappingRepo
      .createQueryBuilder('m')
      .where('m.target_kind = :kind AND LOWER(m.source_key) = LOWER(:key)', {
        kind: data.target_kind,
        key,
      })
      .getOne();
    if (existing) {
      if (existing.target_code !== data.target_code) return false; // 不覆盖已确认的人工/既有映射
      return false;
    }
    await this.mappingRepo.save(this.mappingRepo.create({ ...data, source_key: key }));
    return true;
  }

  async syncGeoNames(opts: {
    iso2_list?: string[];
    all?: boolean;
    include_cities?: boolean;
    include_countries?: boolean;
  } = {}): Promise<{
    countries: number;
    cities: number;
    mappings_added: number;
    failed_iso2: string[];
    duration_ms: number;
  }> {
    const started = Date.now();
    const includeCountries = opts.include_countries !== false;
    const includeCities = opts.include_cities !== false;

    await this.ensureDictSeeds();

    const [countryInfoText, admin1Text] = await Promise.all([
      fetchTextWithTimeout(`${GEONAMES_BASE}/countryInfo.txt`, 30000),
      fetchTextWithTimeout(`${GEONAMES_BASE}/admin1CodesASCII.txt`, 30000),
    ]);
    const { countries: parsedCountries, countryAliases } = parseCountryInfo(countryInfoText);
    const admin1Map = parseAdmin1Map(admin1Text);

    let countriesUpserted = 0;
    let mappingsAdded = 0;
    if (includeCountries) {
      for (let i = 0; i < parsedCountries.length; i += 100) {
        const chunk = parsedCountries.slice(i, i + 100);
        await this.countryRepo
          .createQueryBuilder()
          .insert()
          .into(Country)
          .values(chunk)
          .orUpdate(
            [
              'iso3',
              'name_zh',
              'name_en',
              'continent_code',
              'subregion_code',
              'subregion_name',
              'capital_name',
              'currency_code',
              'currency_name',
              'phone_code',
              'languages',
              'population',
              'updated_at',
            ],
            ['iso2'],
          )
          .execute();
        countriesUpserted += chunk.length;
      }
      // 内置 curated 中文名补充到 countryInfo 英文国家上
      const extraByIso = new Map<string, string[]>();
      for (const [iso, aliases] of Object.entries(COUNTRY_EXTRA_ALIASES)) extraByIso.set(iso, aliases);
      const seenAlias = new Set<string>();
      for (const a of countryAliases) {
        const k = `${a.target_code}|${normKey(a.source_key)}`;
        if (seenAlias.has(k)) continue;
        seenAlias.add(k);
        const added = await this.upsertRegionMappingInternal({
          source_key: a.source_key,
          source_type: a.source_type,
          target_kind: 'country',
          target_code: a.target_code,
          enabled: true,
          remark: 'GeoNames 国家别名映射',
        });
        if (added) mappingsAdded++;
      }
      for (const c of parsedCountries) {
        const extras = extraByIso.get(c.iso2) || [];
        for (const key of extras) {
          const added = await this.upsertRegionMappingInternal({
            source_key: key,
            source_type: 'alias',
            target_kind: 'country',
            target_code: c.code,
            enabled: true,
            remark: '常用中文/英文别称',
          });
          if (added) mappingsAdded++;
        }
      }
    }

    this.invalidateCache();
    const iso2Filter = opts.iso2_list && opts.iso2_list.length > 0
      ? new Set(opts.iso2_list.map((s) => s.trim().toUpperCase()))
      : null;
    const targetCountries = parsedCountries.filter(
      (c) => !iso2Filter || iso2Filter.has(c.iso2.toUpperCase()),
    );
    const failedIso2: string[] = [];
    let citiesUpserted = 0;

    if (includeCities) {
      // 收集所有目标国家的候选城市，统一分配 code 后再 upsert，保证跨国家 code 唯一且重跑幂等
      const collected: Array<Omit<GeoCityRecord, 'code'> & { code?: string }> = [];
      const queue = [...targetCountries];
      const concurrency = 8;
      const worker = async () => {
        while (queue.length > 0) {
          const country = queue.shift();
          if (!country) break;
          try {
            const zipBuf = await fetchBufferWithTimeout(`${GEONAMES_BASE}/${country.iso2}.zip`, 45000);
            const entries = readZipTextEntries(zipBuf);
            const txt = entries[`${country.iso2}.txt`] || entries[Object.keys(entries)[0] || ''];
            if (!txt) continue;
            const geoCities = parseCountryCities({
              iso2: country.iso2,
              countryCode: country.code,
              text: txt,
              admin1Map,
            });
            const curated = curatedCitiesForCountry(country.iso2, country.code);
            // curated 同名英文名去重：curated 优先
            const curatedNames = new Set(curated.map((c) => c.name.toLowerCase()));
            for (const c of geoCities) {
              if (!curatedNames.has(c.name.toLowerCase())) collected.push(c);
            }
            for (const c of curated) {
              // curated 用稳定 code（如 langkawi / penang）
              collected.push({ ...c, code: c.code });
            }
          } catch (err) {
            failedIso2.push(country.iso2);
            this.logger.warn(`GeoNames fetch/parse failed for ${country.iso2}: ${(err as Error).message}`);
          }
        }
      };
      await Promise.all(Array.from({ length: concurrency }, () => worker()));

      const existingCities = await this.cityRepo.find({
        select: ['id', 'code', 'geoname_id', 'country_code', 'name'],
      });
      const reserved = new Set<string>(existingCities.map((c) => c.code));
      const byGeoname = new Map<string, string>();
      const byCountryName = new Map<string, string>();
      for (const c of existingCities) {
        if (c.geoname_id) byGeoname.set(c.geoname_id, c.code);
        byCountryName.set(`${c.country_code}|${c.name.toLowerCase()}`, c.code);
      }
      const finalCodes = new Set<string>();
      const finalRecords: City[] = [];
      // 先分出已有稳定 code 与需要新分配 code 的两部分
      const needAssign: Array<Omit<GeoCityRecord, 'code'> & { code?: string }> = [];
      const stableRecords: GeoCityRecord[] = [];
      for (const rec of collected) {
        const stableCode =
          (rec.geoname_id && byGeoname.get(rec.geoname_id)) ||
          byCountryName.get(`${rec.country_code}|${rec.name.toLowerCase()}`);
        if (stableCode) {
          reserved.add(stableCode);
          stableRecords.push({ ...rec, code: stableCode });
        } else {
          needAssign.push(rec);
        }
      }
      const assigned = [...stableRecords, ...assignCityCodes(needAssign, reserved)];
      for (const r of assigned) {
        if (finalCodes.has(r.code)) continue;
        finalCodes.add(r.code);
        finalRecords.push(this.cityRepo.create(r));
      }
      for (let i = 0; i < finalRecords.length; i += 500) {
        const chunk = finalRecords.slice(i, i + 500);
        await this.cityRepo
          .createQueryBuilder()
          .insert()
          .into(City)
          .values(chunk)
          .orUpdate(
            [
              'geoname_id',
              'country_code',
              'iso2',
              'adm1_code',
              'adm1_name',
              'name',
              'name_zh',
              'ascii_name',
              'aliases',
              'feature_code',
              'population',
              'lat',
              'lng',
              'source',
              'enabled',
              'updated_at',
            ],
            ['code'],
          )
          .execute();
        citiesUpserted += chunk.length;
      }

      // 常见中文城市名别名补充进 region_mapping（避免歧义：仅在全局唯一或带国家限定匹配时绑定）
      const extraCityAliases: Array<[string, string, string]> = [
        // [alias, country_iso2, city_name_en]
        ['槟城', 'MY', 'George Town'],
        ['亚庇', 'MY', 'Kota Kinabalu'],
        ['哥打京那巴鲁', 'MY', 'Kota Kinabalu'],
        ['仙本那', 'MY', 'Semporna'],
        ['沙巴', 'MY', 'Kota Kinabalu'],
        ['吉隆坡', 'MY', 'Kuala Lumpur'],
        ['马六甲', 'MY', 'Malacca'],
        ['兰卡威', 'MY', 'Langkawi'],
        ['古晋', 'MY', 'Kuching'],
      ];
      for (const [alias, iso2, enName] of extraCityAliases) {
        const city = await this.cityRepo
          .createQueryBuilder('c')
          .where('c.iso2 = :iso2 AND (LOWER(c.name) = LOWER(:name) OR LOWER(c.name_zh) = LOWER(:alias))', {
            iso2,
            name: enName,
            alias,
          })
          .orderBy('c.population', 'DESC')
          .getOne();
        if (city) {
          const added = await this.upsertRegionMappingInternal({
            source_key: alias,
            source_type: 'alias',
            target_kind: 'city',
            target_code: city.code,
            enabled: true,
            remark: '常用旅游中文城市别名',
          });
          if (added) mappingsAdded++;
        }
      }
    }

    // 回填 destination_country 的 iso2 / continent_code / subregion_code
    const dests = await this.destRepo.find();
    for (const dest of dests) {
      const country = await this.resolveCountry(dest.iso2 || dest.code || dest.name);
      if (!country) continue;
      const sub = COUNTRY_SUBREGION[country.iso2] || {
        code: country.subregion_code,
        zh: country.subregion_name,
      };
      const nextIso2 = country.iso2;
      const nextCont = country.continent_code;
      const nextSub = country.subregion_code || sub.code;
      if (dest.iso2 !== nextIso2 || dest.continent_code !== nextCont || dest.subregion_code !== nextSub) {
        await this.destRepo.update(dest.id, {
          iso2: nextIso2,
          continent_code: nextCont,
          subregion_code: nextSub,
        });
      }
      // 确保 destination.code 本身在 region_mapping 中指向 country.code
      await this.upsertRegionMappingInternal({
        source_key: dest.code,
        source_type: 'code',
        target_kind: 'country',
        target_code: country.code,
        enabled: true,
        remark: '目的地主表 code 对齐',
      });
    }

    this.invalidateCache();
    return {
      countries: countriesUpserted,
      cities: citiesUpserted,
      mappings_added: mappingsAdded,
      failed_iso2: failedIso2,
      duration_ms: Date.now() - started,
    };
  }

  // ─────────────────────────── 全库扫描与回填 ───────────────────────────

  async rescanAndNormalize(opts: { limit?: number } = {}): Promise<{
    attractions_scanned: number;
    attractions_updated: number;
    routes_scanned: number;
    routes_updated: number;
    destinations_updated: number;
    foreign_key_tables_updated: Record<string, number>;
  }> {
    await this.ensureCache();
    const limit = Math.min(200000, Math.max(1, opts.limit || 200000));

    // 1. destination_country 补齐 iso2 / continent_code / subregion_code
    let destinationsUpdated = 0;
    const dests = await this.destRepo.find();
    for (const dest of dests) {
      const country = await this.resolveCountry(dest.iso2 || dest.code || dest.name);
      if (!country) continue;
      const next = {
        iso2: country.iso2,
        continent_code: country.continent_code,
        subregion_code: country.subregion_code || COUNTRY_SUBREGION[country.iso2]?.code || '',
      };
      if (dest.iso2 !== next.iso2 || dest.continent_code !== next.continent_code || dest.subregion_code !== next.subregion_code) {
        await this.destRepo.update(dest.id, next);
        destinationsUpdated++;
      }
    }

    // 2. attraction 规范化 category / city_code / destination_code
    let attractionsScanned = 0;
    let attractionsUpdated = 0;
    let lastId = '';
    while (attractionsScanned < limit) {
      const batch = await this.attractionRepo
        .createQueryBuilder('a')
        .where(lastId ? 'a.id > :lastId' : '1=1', { lastId })
        .orderBy('a.id', 'ASC')
        .take(Math.min(300, limit - attractionsScanned))
        .getMany();
      if (batch.length === 0) break;
      for (const row of batch) {
        attractionsScanned++;
        const next = await this.normalizeAttractionInput(
          {
            destination_code: row.destination_code,
            category: row.category,
            city_code: row.city_code,
            region_code: row.region_code,
            name: row.name,
          },
          { strictCategory: false },
        );
        const patch: Partial<Attraction> = {};
        if (next.data.destination_code && next.data.destination_code !== row.destination_code) {
          patch.destination_code = next.data.destination_code;
        }
        if (next.data.category && next.data.category !== row.category) {
          patch.category = next.data.category;
        }
        // 扫描模式对未识别 category 保留原值但已记入 unresolved_code，避免误伤人工分类
        if (next.data.city_code && next.data.city_code !== row.city_code) {
          patch.city_code = next.data.city_code;
        }
        if (Object.keys(patch).length > 0) {
          await this.attractionRepo.update(row.id, patch);
          attractionsUpdated++;
        }
      }
      lastId = batch[batch.length - 1].id;
    }

    // 3. route 规范化 theme / city_codes / cities / destination_code
    const routes = await this.routeRepo.find({ take: Math.min(20000, limit) });
    let routesUpdated = 0;
    for (const row of routes) {
      const next = await this.normalizeRouteInput({
        destination_code: row.destination_code,
        theme: row.theme,
        cities: row.cities,
        city_codes: row.city_codes,
      });
      const patch: Partial<RecommendedRoute> = {};
      if (next.destination_code && next.destination_code !== row.destination_code) {
        patch.destination_code = next.destination_code;
      }
      if (next.theme && next.theme !== row.theme) patch.theme = next.theme;
      if (JSON.stringify(next.city_codes) !== JSON.stringify(row.city_codes || [])) {
        patch.city_codes = next.city_codes;
      }
      if (
        (row.city_codes || []).length > 0 &&
        (next.city_codes || []).length > 0 &&
        JSON.stringify(next.cities) !== JSON.stringify(row.cities || [])
      ) {
        patch.cities = next.cities || row.cities;
      }
      if (Object.keys(patch).length > 0) {
        await this.routeRepo.update(row.id, patch);
        routesUpdated++;
      }
    }

    // 4. circle_post / ai_generation_log / trip_itinerary 的 destination_code 规范化
    const foreign: Record<string, number> = {};
    for (const [key, repo] of [
      ['circle_post', this.circleRepo] as const,
      ['ai_generation_log', this.aiLogRepo] as const,
      ['trip_itinerary', this.tripRepo] as const,
    ]) {
      const raws = await repo
        .createQueryBuilder('t')
        .select('DISTINCT t.destination_code', 'dc')
        .where(`t.destination_code IS NOT NULL AND t.destination_code != ''`)
        .getRawMany<{ dc: string }>();
      let updated = 0;
      for (const { dc } of raws) {
        const canonical = await this.resolveCountryCode(dc);
        if (canonical && canonical !== dc) {
          const res = await repo.update({ destination_code: dc }, { destination_code: canonical });
          updated += res.affected || 0;
        }
      }
      foreign[key] = updated;
    }

    this.invalidateCache();
    return {
      attractions_scanned: attractionsScanned,
      attractions_updated: attractionsUpdated,
      routes_scanned: routes.length,
      routes_updated: routesUpdated,
      destinations_updated: destinationsUpdated,
      foreign_key_tables_updated: foreign,
    };
  }

  async resolveUnresolvedEntry(params: {
    id: string;
    target_code: string;
    create_mapping?: boolean;
    apply_to_rows?: boolean;
    remark?: string;
  }): Promise<{ item: UnresolvedCode; affected: Record<string, number> }> {
    const item = await this.unresolvedRepo.findOneBy({ id: params.id });
    if (!item) throw new CodedError({ code: ErrorCode.UNRESOLVED_CODE_NOT_FOUND });
    const targetCode = (params.target_code || '').trim();
    if (!targetCode) throw new CodedError({ code: ErrorCode.UNRESOLVED_CODE_INVALID });

    const affected: Record<string, number> = {};
    const bizType = item.biz_type;

    if (bizType === 'destination_code' || bizType === 'country' || bizType === 'iso2') {
      const country = await this.resolveCountry(targetCode);
      if (!country) throw new CodedError({ code: ErrorCode.REGION_MAPPING_TARGET_INVALID });
      if (params.create_mapping !== false) {
        await this.upsertRegionMappingInternal({
          source_key: item.raw_value,
          source_type: 'manual',
          target_kind: 'country',
          target_code: country.code,
          enabled: true,
          remark: params.remark || '映射中心确认',
        });
      }
      if (params.apply_to_rows !== false) {
        const repos: Array<[string, Repository<{ destination_code: string } & object>]> = [
          ['attraction', this.attractionRepo as never],
          ['circle_post', this.circleRepo as never],
          ['ai_generation_log', this.aiLogRepo as never],
          ['trip_itinerary', this.tripRepo as never],
        ];
        for (const [name, repo] of repos) {
          const res = await repo
            .createQueryBuilder()
            .update()
            .set({ destination_code: country.code } as never)
            .where('LOWER(destination_code) = LOWER(:raw)', { raw: item.raw_value })
            .execute();
          affected[name] = res.affected || 0;
        }
      }
      item.target_code = country.code;
    } else if (bizType === 'city_code' || bizType === 'city') {
      const city = await this.resolveCity(targetCode);
      if (!city) throw new CodedError({ code: ErrorCode.REGION_MAPPING_TARGET_INVALID });
      if (params.create_mapping !== false) {
        await this.upsertRegionMappingInternal({
          source_key: item.raw_value,
          source_type: 'manual',
          target_kind: 'city',
          target_code: city.code,
          enabled: true,
          remark: params.remark || '映射中心确认',
        });
      }
      if (params.apply_to_rows !== false) {
        const res = await this.attractionRepo
          .createQueryBuilder()
          .update()
          .set({ city_code: city.code })
          .where('LOWER(city_code) = LOWER(:raw)', { raw: item.raw_value })
          .execute();
        affected.attraction = res.affected || 0;

        // 同步历史 region_code 命中的行以及 route.cities 里的原始城市文本
        const resRegion = await this.attractionRepo
          .createQueryBuilder()
          .update()
          .set({ city_code: city.code })
          .where(`(city_code IS NULL OR city_code = '') AND LOWER(region_code) = LOWER(:raw)`, {
            raw: item.raw_value,
          })
          .execute();
        affected.attraction_region = resRegion.affected || 0;

        const routeMatches = await this.routeRepo
          .createQueryBuilder('r')
          .where('r.cities::text ILIKE :pat', { pat: `%${item.raw_value.replace(/[%_]/g, '')}%` })
          .getMany();
        let routesFixed = 0;
        for (const r of routeMatches) {
          if (!Array.isArray(r.cities)) continue;
          const codes = new Set(r.city_codes || []);
          let touched = false;
          for (const c of r.cities) {
            if (normKey(c) === normKey(item.raw_value)) {
              codes.add(city.code);
              touched = true;
            }
          }
          if (touched) {
            await this.routeRepo.update(r.id, { city_codes: Array.from(codes) });
            routesFixed++;
          }
        }
        affected.destination_route = routesFixed;
      }
      item.target_code = city.code;
    } else {
      // 字典分组类型（poi_category / destination_category / 自定义字典组）
      const groupCode =
        bizType === 'route_theme' ? DICT_GROUPS.destinationCategory : bizType;
      const group = await this.groupRepo.findOneBy({ code: groupCode });
      if (!group) throw new CodedError({ code: ErrorCode.UNRESOLVED_CODE_INVALID });
      const itemRow = await this.itemRepo.findOne({
        where: { group_code: groupCode, code: targetCode },
      });
      if (!itemRow) throw new CodedError({ code: ErrorCode.DICT_ITEM_NOT_FOUND });

      // 把原始脏文本写进标准字典项的 aliases，后续写入/采集自动命中
      const merged = Array.from(new Set([...(itemRow.aliases || []), item.raw_value]));
      await this.itemRepo.update(itemRow.id, { aliases: merged });

      if (params.apply_to_rows !== false) {
        if (groupCode === DICT_GROUPS.poiCategory) {
          const res = await this.attractionRepo
            .createQueryBuilder()
            .update()
            .set({ category: itemRow.code })
            .where('LOWER(category) = LOWER(:raw)', { raw: item.raw_value })
            .execute();
          affected.attraction = res.affected || 0;
        } else if (groupCode === DICT_GROUPS.destinationCategory) {
          const res = await this.routeRepo
            .createQueryBuilder()
            .update()
            .set({ theme: itemRow.code })
            .where('LOWER(theme) = LOWER(:raw)', { raw: item.raw_value })
            .execute();
          affected.destination_route = res.affected || 0;
        }
      }
      item.target_code = itemRow.code;
    }

    item.status = 'resolved';
    item.last_seen_at = new Date();
    if (params.remark) item.remark = params.remark.slice(0, 255);
    const saved = await this.unresolvedRepo.save(item);
    this.invalidateCache();
    return { item: saved, affected };
  }

  // ─────────────────────────── 统计分析报表 ───────────────────────────

  async getOverview(): Promise<Record<string, number>> {
    const [
      countries,
      cities,
      groups,
      items,
      mappings,
      pendingUnresolved,
      destinations,
      attractions,
      routes,
    ] = await Promise.all([
      this.countryRepo.count(),
      this.cityRepo.count(),
      this.groupRepo.count(),
      this.itemRepo.count(),
      this.mappingRepo.count(),
      this.unresolvedRepo.count({ where: { status: 'pending' } }),
      this.destRepo.count(),
      this.attractionRepo.count(),
      this.routeRepo.count(),
    ]);
    return {
      countries,
      cities,
      dict_groups: groups,
      dict_items: items,
      region_mappings: mappings,
      pending_unresolved: pendingUnresolved,
      destinations,
      attractions,
      routes,
    };
  }

  async getStats(params: { continent_code?: string; country_code?: string } = {}): Promise<{
    summary: Record<string, number>;
    by_continent: Array<Record<string, string | number>>;
    by_country: Array<Record<string, string | number>>;
    by_category: Array<{ code: string; label: string; count: number }>;
    by_theme: Array<{ code: string; label: string; count: number }>;
  }> {
    await this.ensureCache();
    const countries = Array.from(this.countryByCode.values());
    const byIso = new Map<string, Country>();
    const byCode = new Map<string, Country>();
    for (const c of countries) {
      if (!byIso.has(c.iso2)) byIso.set(c.iso2, c);
      byCode.set(c.code, c);
    }

    const [dests, attrGroups, routeGroups, cityGroups] = await Promise.all([
      this.destRepo.find(),
      this.attractionRepo
        .createQueryBuilder('a')
        .select('a.destination_code', 'destination_code')
        .addSelect('a.category', 'category')
        .addSelect('COUNT(1)', 'cnt')
        .groupBy('a.destination_code')
        .addGroupBy('a.category')
        .getRawMany<{ destination_code: string; category: string; cnt: string }>(),
      this.routeRepo
        .createQueryBuilder('r')
        .select('r.destination_code', 'destination_code')
        .addSelect('r.theme', 'theme')
        .addSelect('COUNT(1)', 'cnt')
        .groupBy('r.destination_code')
        .addGroupBy('r.theme')
        .getRawMany<{ destination_code: string; theme: string; cnt: string }>(),
      this.cityRepo
        .createQueryBuilder('c')
        .select('c.iso2', 'iso2')
        .addSelect('COUNT(1)', 'cnt')
        .where('c.enabled = true')
        .groupBy('c.iso2')
        .getRawMany<{ iso2: string; cnt: string }>(),
    ]);
    const cityCountByIso = new Map(cityGroups.map((g) => [g.iso2, Number(g.cnt) || 0]));
    const catLabels = await this.getItemLabels(DICT_GROUPS.poiCategory);
    const themeLabels = await this.getItemLabels(DICT_GROUPS.destinationCategory);

    const findCountry = (destCode: string, destIso2 = ''): Country | null => {
      if (destIso2 && byIso.get(destIso2)) return byIso.get(destIso2)!;
      return byCode.get(destCode) || this.resolveCountrySync(destCode) || null;
    };
    const filterCountry = (c: Country | null): boolean => {
      if (!c) return !params.continent_code && !params.country_code;
      if (params.continent_code && c.continent_code !== params.continent_code.toUpperCase()) return false;
      if (params.country_code) {
        const target = this.resolveCountrySync(params.country_code);
        if (target && c.code !== target.code) return false;
      }
      return true;
    };

    interface Bucket {
      iso2: string;
      country_code: string;
      country_name: string;
      continent_code: string;
      continent_name: string;
      subregion_name: string;
      destinations: number;
      attractions: number;
      routes: number;
      cities: number;
    }
    const countryBuckets = new Map<string, Bucket>();
    const continentBuckets = new Map<string, Record<string, string | number>>();

    const ensureBucket = (country: Country): Bucket => {
      let b = countryBuckets.get(country.code);
      if (!b) {
        b = {
          iso2: country.iso2,
          country_code: country.code,
          country_name: country.name_zh || country.name_en,
          continent_code: country.continent_code,
          continent_name: CONTINENT_LABELS[country.continent_code]?.zh || country.continent_code,
          subregion_name: country.subregion_name,
          destinations: 0,
          attractions: 0,
          routes: 0,
          cities: cityCountByIso.get(country.iso2) || 0,
        };
        countryBuckets.set(country.code, b);
      }
      return b;
    };
    const ensureContinent = (code: string) => {
      const key = code || 'UNKNOWN';
      let cb = continentBuckets.get(key);
      if (!cb) {
        cb = {
          continent_code: code || 'UNKNOWN',
          continent_name: CONTINENT_LABELS[code]?.zh || '未标注大洲',
          countries: 0,
          cities: 0,
          destinations: 0,
          attractions: 0,
          routes: 0,
        };
        continentBuckets.set(key, cb);
      }
      return cb;
    };

    // 有城市的国家先建桶（只建被筛选范围内的）
    for (const c of countries) {
      if (filterCountry(c) && (cityCountByIso.get(c.iso2) || 0) > 0) {
        ensureBucket(c);
        const cb = ensureContinent(c.continent_code);
        cb.countries = (cb.countries as number) + 1;
        cb.cities = (cb.cities as number) + (cityCountByIso.get(c.iso2) || 0);
      }
    }

    for (const d of dests) {
      const c = findCountry(d.code, d.iso2);
      if (!filterCountry(c)) continue;
      if (c) {
        ensureBucket(c).destinations += 1;
        ensureContinent(c.continent_code).destinations = (ensureContinent(c.continent_code).destinations as number) + 1;
      }
    }

    const catAgg = new Map<string, number>();
    for (const g of attrGroups) {
      const d = dests.find((x) => x.code === g.destination_code);
      const c = findCountry(g.destination_code, d?.iso2 || '');
      if (!filterCountry(c)) continue;
      const cnt = Number(g.cnt) || 0;
      if (c) {
        ensureBucket(c).attractions += cnt;
        ensureContinent(c.continent_code).attractions = (ensureContinent(c.continent_code).attractions as number) + cnt;
      }
      catAgg.set(g.category, (catAgg.get(g.category) || 0) + cnt);
    }

    const themeAgg = new Map<string, number>();
    for (const g of routeGroups) {
      const d = dests.find((x) => x.code === g.destination_code);
      const c = findCountry(g.destination_code, d?.iso2 || '');
      if (!filterCountry(c)) continue;
      const cnt = Number(g.cnt) || 0;
      if (c) {
        ensureBucket(c).routes += cnt;
        ensureContinent(c.continent_code).routes = (ensureContinent(c.continent_code).routes as number) + cnt;
      }
      themeAgg.set(g.theme, (themeAgg.get(g.theme) || 0) + cnt);
    }

    const summary = await this.getOverview();
    return {
      summary,
      by_continent: Array.from(continentBuckets.values()).sort(
        (a, b) => (b.destinations as number) - (a.destinations as number) || (b.attractions as number) - (a.attractions as number),
      ),
      by_country: (Array.from(countryBuckets.values()) as unknown as Array<Record<string, string | number>>).sort(
        (a, b) => (b.attractions as number) - (a.attractions as number) || (b.cities as number) - (a.cities as number),
      ),
      by_category: Array.from(catAgg.entries())
        .map(([code, count]) => ({ code, label: catLabels.get(code) || code, count }))
        .sort((a, b) => b.count - a.count),
      by_theme: Array.from(themeAgg.entries())
        .map(([code, count]) => ({ code, label: themeLabels.get(code) || code, count }))
        .sort((a, b) => b.count - a.count),
    };
  }

  // ─────────────────────────── CRUD 辅助（国家/城市/字典/映射） ───────────────────────────

  async listDictGroups(query: { keyword?: string; page?: number; page_size?: number }) {
    const { page, pageSize } = clampPage(query);
    const qb = this.groupRepo.createQueryBuilder('g').orderBy('g.sort_order', 'ASC');
    if (query.keyword) {
      qb.where('(g.code ILIKE :kw OR g.name ILIKE :kw)', { kw: `%${query.keyword}%` });
    }
    const [list, total] = await qb
      .skip((page - 1) * pageSize)
      .take(pageSize)
      .getManyAndCount();
    const counts = await this.itemRepo
      .createQueryBuilder('i')
      .select('i.group_code', 'group_code')
      .addSelect('COUNT(1)', 'cnt')
      .groupBy('i.group_code')
      .getRawMany<{ group_code: string; cnt: string }>();
    const countMap = new Map(counts.map((c) => [c.group_code, Number(c.cnt)]));
    return {
      list: list.map((g) => ({ ...g, item_count: countMap.get(g.code) || 0 })),
      page_info: { page, page_size: pageSize, total, page_count: Math.ceil(total / pageSize) },
    };
  }

  async listDictItems(query: { group_code?: string; keyword?: string; page?: number; page_size?: number }) {
    const { page, pageSize } = clampPage(query);
    const qb = this.itemRepo
      .createQueryBuilder('i')
      .orderBy('i.group_code', 'ASC')
      .addOrderBy('i.sort_order', 'ASC');
    if (query.group_code) qb.where('i.group_code = :gc', { gc: query.group_code });
    if (query.keyword) {
      qb.andWhere('(i.code ILIKE :kw OR i.name_zh ILIKE :kw OR i.name_en ILIKE :kw)', {
        kw: `%${query.keyword}%`,
      });
    }
    const [list, total] = await qb
      .skip((page - 1) * pageSize)
      .take(pageSize)
      .getManyAndCount();
    return {
      list,
      page_info: { page, page_size: pageSize, total, page_count: Math.ceil(total / pageSize) },
    };
  }

  async listCountries(query: {
    keyword?: string;
    continent_code?: string;
    page?: number;
    page_size?: number;
  }) {
    const { page, pageSize } = clampPage(query);
    const qb = this.countryRepo.createQueryBuilder('c').orderBy('c.continent_code', 'ASC').addOrderBy('c.name_zh', 'ASC');
    if (query.keyword) {
      qb.where(
        '(c.code ILIKE :kw OR c.iso2 ILIKE :kw OR c.iso3 ILIKE :kw OR c.name_zh ILIKE :kw OR c.name_en ILIKE :kw)',
        { kw: `%${query.keyword}%` },
      );
    }
    if (query.continent_code) qb.andWhere('c.continent_code = :cc', { cc: query.continent_code.toUpperCase() });
    const [list, total] = await qb
      .skip((page - 1) * pageSize)
      .take(pageSize)
      .getManyAndCount();
    return {
      list: list.map((c) => ({
        ...c,
        continent_name: CONTINENT_LABELS[c.continent_code]?.zh || c.continent_code,
      })),
      page_info: { page, page_size: pageSize, total, page_count: Math.ceil(total / pageSize) },
    };
  }

  async countryOptions(continentCode?: string) {
    const rows = await this.countryRepo.find({ where: { enabled: true }, order: { name_zh: 'ASC' } });
    const filtered = continentCode
      ? rows.filter((c) => c.continent_code === continentCode.trim().toUpperCase())
      : rows;
    return filtered.map((c) => ({
      code: c.code,
      iso2: c.iso2,
      iso3: c.iso3,
      label: c.name_zh ? `${c.name_zh} (${c.iso2})` : `${c.name_en} (${c.iso2})`,
      name_zh: c.name_zh,
      name_en: c.name_en,
      continent_code: c.continent_code,
      continent_name: CONTINENT_LABELS[c.continent_code]?.zh || c.continent_code,
      subregion_code: c.subregion_code,
    }));
  }

  async listCities(query: {
    keyword?: string;
    country_code?: string;
    iso2?: string;
    continent_code?: string;
    page?: number;
    page_size?: number;
  }) {
    const { page, pageSize } = clampPage(query);
    const qb = this.cityRepo.createQueryBuilder('c').orderBy('c.population', 'DESC');
    if (query.keyword) {
      qb.where(
        '(c.code ILIKE :kw OR c.name ILIKE :kw OR c.name_zh ILIKE :kw OR c.ascii_name ILIKE :kw)',
        { kw: `%${query.keyword}%` },
      );
    }
    const country = query.country_code ? await this.resolveCountry(query.country_code) : null;
    if (country) qb.andWhere('(c.country_code = :cc OR c.iso2 = :iso2)', { cc: country.code, iso2: country.iso2 });
    else if (query.iso2) qb.andWhere('c.iso2 = :iso2', { iso2: query.iso2.toUpperCase() });
    if (query.continent_code) {
      const cs = await this.countryRepo.find({
        where: { continent_code: query.continent_code.toUpperCase() },
      });
      const codes = cs.map((c) => c.code);
      if (codes.length === 0) {
        return { list: [], page_info: { page, page_size: pageSize, total: 0, page_count: 0 } };
      }
      qb.andWhere('c.country_code IN (:...codes)', { codes });
    }
    const [rows, total] = await qb
      .skip((page - 1) * pageSize)
      .take(pageSize)
      .getManyAndCount();
    const isos = Array.from(new Set(rows.map((r) => r.iso2)));
    const cs = isos.length ? await this.countryRepo.find({ where: { iso2: In(isos) } }) : [];
    const cMap = new Map(cs.map((c) => [c.iso2, c.name_zh || c.name_en]));
    return {
      list: rows.map((r) => ({ ...r, country_name: cMap.get(r.iso2) || r.iso2 })),
      page_info: { page, page_size: pageSize, total, page_count: Math.ceil(total / pageSize) },
    };
  }

  async listRegionMappings(query: {
    keyword?: string;
    target_kind?: string;
    status?: string;
    page?: number;
    page_size?: number;
  }) {
    const { page, pageSize } = clampPage(query);
    const qb = this.mappingRepo.createQueryBuilder('m').orderBy('m.target_kind', 'ASC').addOrderBy('m.source_key', 'ASC');
    if (query.keyword) {
      qb.where('(m.source_key ILIKE :kw OR m.target_code ILIKE :kw)', { kw: `%${query.keyword}%` });
    }
    if (query.target_kind) qb.andWhere('m.target_kind = :tk', { tk: query.target_kind });
    if (query.status === 'enabled') qb.andWhere('m.enabled = true');
    if (query.status === 'disabled') qb.andWhere('m.enabled = false');
    const [list, total] = await qb
      .skip((page - 1) * pageSize)
      .take(pageSize)
      .getManyAndCount();
    return {
      list,
      page_info: { page, page_size: pageSize, total, page_count: Math.ceil(total / pageSize) },
    };
  }

  async listUnresolvedCodes(query: {
    status?: string;
    biz_type?: string;
    keyword?: string;
    page?: number;
    page_size?: number;
  }) {
    const { page, pageSize } = clampPage(query);
    const qb = this.unresolvedRepo
      .createQueryBuilder('u')
      .orderBy('u.hit_count', 'DESC')
      .addOrderBy('u.updated_at', 'DESC');
    if (query.status) qb.where('u.status = :st', { st: query.status });
    if (query.biz_type) qb.andWhere('u.biz_type = :bt', { bt: query.biz_type });
    if (query.keyword) qb.andWhere('u.raw_value ILIKE :kw', { kw: `%${query.keyword}%` });
    const [list, total] = await qb
      .skip((page - 1) * pageSize)
      .take(pageSize)
      .getManyAndCount();
    return {
      list,
      page_info: { page, page_size: pageSize, total, page_count: Math.ceil(total / pageSize) },
    };
  }

  async countryPayload(dto: Record<string, unknown>, partial = false): Promise<Partial<Country>> {
    const out: Partial<Country> = {};
    if (dto.code !== undefined || !partial) {
      const code = slugifyAscii(String(dto.code || '')) || String(dto.code || '').trim().toLowerCase();
      if (!code || code.length > 64) throw new CodedError({ code: ErrorCode.COUNTRY_CODE_INVALID });
      out.code = code;
    }
    if (dto.iso2 !== undefined || !partial) {
      const iso2 = String(dto.iso2 || '').trim().toUpperCase();
      if (!/^[A-Z]{2}$/.test(iso2)) throw new CodedError({ code: ErrorCode.COUNTRY_CODE_INVALID });
      out.iso2 = iso2;
    }
    const strKeys: Array<keyof Country> = [
      'iso3',
      'name_zh',
      'name_en',
      'continent_code',
      'subregion_code',
      'subregion_name',
      'capital_name',
      'currency_code',
      'currency_name',
      'phone_code',
    ];
    for (const k of strKeys) {
      if (dto[k] !== undefined) (out as Record<string, unknown>)[k] = String(dto[k] || '').trim();
    }
    if (Array.isArray(dto.languages)) out.languages = dto.languages.map(String);
    if (dto.population !== undefined && dto.population !== null && dto.population !== '') {
      out.population = Number(dto.population);
    }
    if (dto.enabled !== undefined) out.enabled = Boolean(dto.enabled);
    if (out.continent_code) out.continent_code = out.continent_code.toUpperCase();
    return out;
  }

  async cityPayload(dto: Record<string, unknown>, partial = false): Promise<Partial<City>> {
    const out: Partial<City> = {};
    if (dto.code !== undefined || !partial) {
      const rawCode = String(dto.code || '').trim();
      const code = rawCode || slugifyAscii(String(dto.name || dto.ascii_name || ''));
      if (!code) throw new CodedError({ code: ErrorCode.COUNTRY_CODE_INVALID });
      out.code = code;
    }
    if (dto.country_code !== undefined || !partial) {
      const country = await this.resolveCountry(String(dto.country_code || ''));
      if (country) {
        out.country_code = country.code;
        out.iso2 = country.iso2;
      } else if (/^[A-Z]{2}$/i.test(String(dto.country_code || ''))) {
        out.iso2 = String(dto.country_code).toUpperCase();
      } else {
        throw new CodedError({ code: ErrorCode.COUNTRY_NOT_FOUND });
      }
    }
    const strKeys: Array<keyof City> = [
      'name',
      'name_zh',
      'ascii_name',
      'adm1_code',
      'adm1_name',
      'feature_code',
      'geoname_id',
    ];
    for (const k of strKeys) {
      if (dto[k] !== undefined) (out as Record<string, unknown>)[k] = String(dto[k] ?? '').trim();
    }
    if (dto.iso2 !== undefined && dto.iso2) out.iso2 = String(dto.iso2).toUpperCase();
    if (dto.enabled !== undefined) out.enabled = Boolean(dto.enabled);
    if (dto.population !== undefined && dto.population !== '') out.population = Number(dto.population) || 0;
    if (dto.lat !== undefined && dto.lat !== '') out.lat = Number(dto.lat);
    if (dto.lng !== undefined && dto.lng !== '') out.lng = Number(dto.lng);
    if (Array.isArray(dto.aliases)) out.aliases = dto.aliases.map(String);
    else if (typeof dto.aliases === 'string' && dto.aliases.trim()) {
      out.aliases = dto.aliases.split(',').map((s) => s.trim()).filter(Boolean);
    }
    return out;
  }

  // 供 destination / kbAudits 直接复用的 iso2 补齐
  async enrichDestinationGeo(destinationCode: string): Promise<{ iso2: string; continent_code: string; subregion_code: string }> {
    const country = await this.resolveCountry(destinationCode);
    if (!country) return { iso2: '', continent_code: '', subregion_code: '' };
    return {
      iso2: country.iso2,
      continent_code: country.continent_code,
      subregion_code: country.subregion_code,
    };
  }

  async normalizeRegionAlias(sourceKey: string, targetKind: 'country' | 'city', targetCode: string, remark = ''): Promise<void> {
    await this.upsertRegionMappingInternal({
      source_key: sourceKey,
      source_type: 'manual',
      target_kind: targetKind,
      target_code: targetCode,
      enabled: true,
      remark,
    });
    this.invalidateCache();
  }

  // 供 GeoNames 没覆盖但手工维护国家时补充种子
  static fallbackZhName(iso2: string, nameEn: string): string {
    return COUNTRY_ZH_NAMES[iso2.toUpperCase()] || nameEn;
  }

}

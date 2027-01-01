import { Injectable, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { CacheService } from '@travel/redis';
import { normalizeExtra, type SiteOptionCatalog } from '@travel/core';
import { Repository } from 'typeorm';
import {
  DEFAULT_SITE_CONFIG,
  SiteConfig,
  SiteConfigLanguage,
  SiteConfigTranslation,
} from '../entities/siteConfig.entity';
import { SaveSiteConfigDto } from './siteConfig.dto';

const CACHE_KEY = 'site-config:get';
const CACHE_TTL = 300;

export interface SiteConfigTranslationView {
  title: string;
  slogan: string;
  footerCopyright: string;
}

export interface SiteConfigView {
  id: string;
  code: string;
  nameEn: string;
  logoUrl: string | null;
  iconUrl: string | null;
  showPlatforms: string[];
  extra: Record<string, unknown>;
  translations: Record<SiteConfigLanguage, SiteConfigTranslationView>;
  updatedAt: string;
}

type SiteConfigSource = Omit<Partial<SiteConfig>, 'translations'> & {
  translations?: SiteConfigTranslation[] | Record<SiteConfigLanguage, SiteConfigTranslationView>;
};

/**
 * 站点配置单例服务（参照 shen-quan SiteConfigService）：
 * - 无记录时返回内置默认值，保证首次启动品牌一致
 * - 保存时事务更新主表与多语言翻译，并清 Redis 缓存
 * - 支持按展示平台过滤（showPlatforms 为空表示全部平台可见）
 */
@Injectable()
export class SiteConfigService {
  constructor(
    @InjectRepository(SiteConfig) private readonly configs: Repository<SiteConfig>,
    @InjectRepository(SiteConfigTranslation)
    private readonly translations: Repository<SiteConfigTranslation>,
    @Optional() private readonly cache?: CacheService,
  ) {}

  async get({ platform }: { platform?: string } = {}): Promise<SiteConfigView | null> {
    const cacheKey = `${CACHE_KEY}:${platform || 'all'}`;
    if (this.cache) {
      const cached = await this.cache.getJson<SiteConfigView>({ key: cacheKey });
      if (cached) return cached;
    }

    const config = await this.configs.findOne({
      where: { code: 'main' },
      relations: { translations: true },
      order: { updatedAt: 'DESC' },
    });
    if (!config) {
      return this.toView({ ...DEFAULT_SITE_CONFIG, id: '', updatedAt: new Date(0) }, platform);
    }

    const view = this.toView(config, platform);
    if (view && this.cache) {
      await this.cache.setJson({ key: cacheKey, value: view, ttl: CACHE_TTL });
    }
    return view;
  }

  async save({ dto }: { dto: SaveSiteConfigDto }): Promise<SiteConfigView> {
    let config = await this.configs.findOne({
      where: { code: 'main' },
      relations: { translations: true },
    });
    if (!config) {
      config = this.configs.create({ code: 'main', translations: [] });
    }
    config.nameEn = dto.nameEn;
    config.logoUrl = dto.logoUrl ?? null;
    config.iconUrl = dto.iconUrl ?? null;
    config.showPlatforms = dto.showPlatforms ?? DEFAULT_SITE_CONFIG.showPlatforms;
    config.extra = normalizeExtra({ extra: dto.extra ?? {} });

    await this.configs.manager.transaction(async (manager) => {
      const saved = await manager.save(SiteConfig, config);
      const repo = manager.getRepository(SiteConfigTranslation);
      const existing = await repo.find({ where: { siteConfigId: saved.id } });
      const incoming = new Map(dto.translations.map((item) => [item.language, item]));

      for (const row of existing) {
        const next = incoming.get(row.language);
        if (!next) {
          await repo.remove(row);
        } else {
          row.title = next.title;
          row.slogan = next.slogan ?? '';
          row.footerCopyright = next.footerCopyright ?? '';
          await repo.save(row);
          incoming.delete(row.language);
        }
      }
      for (const [language, item] of incoming) {
        await repo.save(
          repo.create({
            siteConfigId: saved.id,
            language,
            title: item.title,
            slogan: item.slogan ?? '',
            footerCopyright: item.footerCopyright ?? '',
          }),
        );
      }
      config.id = saved.id;
      config.updatedAt = saved.updatedAt;
    });

    if (this.cache) {
      // CacheService 只支持精确删除；get() 使用 `${CACHE_KEY}:${platform || 'all'}`，保存后逐键失效避免 300s 旧值
      for (const key of [`${CACHE_KEY}:all`, `${CACHE_KEY}:app`, `${CACHE_KEY}:console`]) {
        await this.cache.del({ key });
      }
    }
    const view = await this.get();
    return view ?? this.defaultView();
  }

  /** 面向 C 端的类型/选项字典：出行偏好与圈子类型共用同一配置来源。 */
  async getOptions({ platform }: { platform?: string } = {}): Promise<SiteOptionCatalog> {
    const config = await this.get({ platform });
    const extra = normalizeExtra({ extra: config?.extra });
    return {
      preferenceOptions: extra.preferenceOptions,
      circleTypes: extra.circleTypes,
    };
  }

  private defaultView(): SiteConfigView {
    return this.toView({ ...DEFAULT_SITE_CONFIG, id: '', updatedAt: new Date(0) });
  }

  private toView(config: SiteConfigSource, platform?: string): SiteConfigView | null {
    if (platform && config.showPlatforms?.length && !config.showPlatforms.includes(platform)) {
      return null;
    }
    const translationMap = { ...DEFAULT_SITE_CONFIG.translations } as Record<
      SiteConfigLanguage,
      SiteConfigTranslationView
    >;
    const rows = Array.isArray(config.translations)
      ? config.translations
      : Object.entries(config.translations ?? {}).map(([language, value]) => ({
          language: language as SiteConfigLanguage,
          ...value,
        }));
    for (const row of rows) {
      if (translationMap[row.language]) {
        translationMap[row.language] = {
          title: row.title,
          slogan: row.slogan ?? translationMap[row.language].slogan,
          footerCopyright: row.footerCopyright ?? '',
        };
      }
    }
    return {
      id: config.id,
      code: config.code || 'main',
      nameEn: config.nameEn || DEFAULT_SITE_CONFIG.nameEn,
      logoUrl: config.logoUrl ?? null,
      iconUrl: config.iconUrl ?? null,
      showPlatforms: config.showPlatforms ?? DEFAULT_SITE_CONFIG.showPlatforms,
      extra: normalizeExtra({ extra: config.extra }),
      translations: translationMap,
      updatedAt:
        config.id && config.updatedAt instanceof Date ? config.updatedAt.toISOString() : '',
    };
  }
}

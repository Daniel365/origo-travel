import { Column, Entity, JoinColumn, ManyToOne, OneToMany, Unique } from 'typeorm';
import {
  DEFAULT_CIRCLE_TYPES,
  DEFAULT_PREFERENCE_OPTIONS,
  SITE_CONFIG_LANGUAGES,
  type CircleTypeOption,
  type PreferenceOption,
  type SiteConfigLanguage,
} from '@travel/core';
import { BaseEntity } from './baseEntity';

export { SITE_CONFIG_LANGUAGES, DEFAULT_PREFERENCE_OPTIONS, DEFAULT_CIRCLE_TYPES };
export type { PreferenceOption, CircleTypeOption, SiteConfigLanguage };

/** 站点统一配置：单例（code = main），多语言标题/标语存翻译表。 */
@Entity('site_config')
export class SiteConfig extends BaseEntity {
  @Column({ type: 'varchar', length: 64, unique: true, default: 'main' })
  code: string;

  /** 英文主品牌名，用于 manifest / 管理端等固定英文场景 */
  @Column({ name: 'name_en', type: 'varchar', length: 128 })
  nameEn: string;

  @Column({ name: 'logo_url', type: 'varchar', length: 512, nullable: true })
  logoUrl: string | null;

  @Column({ name: 'icon_url', type: 'varchar', length: 512, nullable: true })
  iconUrl: string | null;

  @Column({ name: 'show_platforms', type: 'jsonb', default: () => "'[]'" })
  showPlatforms: string[];

  @Column({ type: 'jsonb', default: () => "'{}'" })
  extra: Record<string, unknown>;

  @OneToMany(() => SiteConfigTranslation, (translation) => translation.siteConfig, {
    cascade: true,
  })
  translations: SiteConfigTranslation[];
}

@Entity('site_config_translation')
@Unique('UQ_site_config_translation_lang', ['siteConfigId', 'language'])
export class SiteConfigTranslation extends BaseEntity {
  @Column({ name: 'site_config_id', type: 'uuid' })
  siteConfigId: string;

  @ManyToOne(() => SiteConfig, (config) => config.translations, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'site_config_id' })
  siteConfig: SiteConfig;

  @Column({ type: 'varchar', length: 16 })
  language: SiteConfigLanguage;

  @Column({ type: 'varchar', length: 128 })
  title: string;

  @Column({ type: 'varchar', length: 256, default: '' })
  slogan: string;

  @Column({ name: 'footer_copyright', type: 'varchar', length: 256, default: '' })
  footerCopyright: string;
}

/** 无数据库记录时的兜底口径，与首次 seed 保持一致。 */
export const DEFAULT_SITE_CONFIG = {
  code: 'main',
  nameEn: 'MetaTravel',
  logoUrl: null as string | null,
  iconUrl: null as string | null,
  showPlatforms: ['app', 'console'] as string[],
  extra: {
    preferenceOptions: DEFAULT_PREFERENCE_OPTIONS,
    circleTypes: DEFAULT_CIRCLE_TYPES,
    covers: {},
  } as Record<string, unknown>,
  translations: {
    'zh-Hans': { title: '沅弈游', slogan: 'The art of wandering', footerCopyright: '' },
    'zh-Hant': { title: '沅弈遊', slogan: 'The art of wandering', footerCopyright: '' },
    en: { title: 'MetaTravel', slogan: 'The art of wandering', footerCopyright: '' },
  },
};

import type { CoverKey, SiteConfig } from '@/api/types'
import { defineStore } from 'pinia'
import { Apis } from '@/api'
import { DEFAULT_CIRCLE_TYPES, DEFAULT_PREFERENCE_OPTIONS, resolveCover, resolveCoverOr } from '@/config/siteCovers'
import { localeManager } from '@/locales'
import { LanguageEnum } from '@/locales/languageEnum'

/** 与后端 DEFAULT_SITE_CONFIG 一致的兜底口径；网络失败或离线时保证品牌不空 */
export const DEFAULT_SITE_CONFIG: SiteConfig = {
  id: '',
  code: 'main',
  name_en: 'OrigoTravel',
  logo_url: null,
  icon_url: null,
  show_platforms: ['app', 'console'],
  extra: { preference_options: DEFAULT_PREFERENCE_OPTIONS, circle_types: DEFAULT_CIRCLE_TYPES, covers: {} },
  translations: {
    'zh-Hans': { title: '沅弈游', slogan: 'The art of wandering', footerCopyright: '' },
    'zh-Hant': { title: '沅弈遊', slogan: 'The art of wandering', footerCopyright: '' },
    'en': { title: 'OrigoTravel', slogan: 'The art of wandering', footerCopyright: '' },
  },
  updated_at: '',
}

/** 站点统一配置（参照 shen-quan useSiteConfig）：服务端覆盖默认值，失败静默兜底 */
export const useSiteConfigStore = defineStore('siteConfig', {
  state: () => ({
    config: DEFAULT_SITE_CONFIG,
    loaded: false,
  }),
  getters: {
    brandTitle: state => state.config.translations[localeManager.current]?.title
      || state.config.name_en,
    brandSlogan: state => state.config.translations[localeManager.current]?.slogan || '',
    brandEn: state => state.config.name_en,
    isEnglish: () => localeManager.current === LanguageEnum.EN,
    /** 后台启用的出行兴趣（按 sortOrder 排序），空数组表示不限 */
    preferenceOptions: state => (state.config.extra.preference_options?.length
      ? state.config.extra.preference_options.filter(item => item.enabled).sort((a, b) => a.sort_order - b.sort_order)
      : DEFAULT_PREFERENCE_OPTIONS.filter(item => item.enabled)),
    /** 后台启用且排序的圈子类型，空数组表示不限 */
    circleTypes: state => (state.config.extra.circle_types?.length
      ? state.config.extra.circle_types.filter(item => item.enabled).sort((a, b) => a.sort_order - b.sort_order)
      : DEFAULT_CIRCLE_TYPES.filter(item => item.enabled)),
    covers: state => state.config.extra.covers ?? {},
    cover: state => (key: CoverKey) => resolveCover({ covers: state.config.extra.covers, key }),
    coverOr: state => (key: CoverKey, fallback: string) =>
      resolveCoverOr({ covers: state.config.extra.covers, key, fallback }),
  },
  actions: {
    setConfig(config: SiteConfig | null) {
      if (config) {
        this.config = config
      }
      this.loaded = true
    },
    async load() {
      try {
        this.setConfig(await Apis.siteConfig.details({ params: {}, meta: { public: true, silent: true } }))
      }
      catch {
        this.loaded = true
      }
    },
  },
})

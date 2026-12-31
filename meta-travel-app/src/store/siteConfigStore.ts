import type { SiteConfig } from '@/api/types'
import { defineStore } from 'pinia'
import { siteConfigApi } from '@/api'
import { localeManager } from '@/locales'
import { LanguageEnum } from '@/locales/languageEnum'

/** 与后端 DEFAULT_SITE_CONFIG 一致的兜底口径；网络失败或离线时保证品牌不空 */
export const DEFAULT_SITE_CONFIG: SiteConfig = {
  id: '',
  code: 'main',
  nameEn: 'MetaTravel',
  logoUrl: null,
  iconUrl: null,
  showPlatforms: ['app', 'console'],
  extra: {},
  translations: {
    'zh-Hans': { title: '沅弈游', slogan: 'The art of wandering', footerCopyright: '' },
    'zh-Hant': { title: '沅弈遊', slogan: 'The art of wandering', footerCopyright: '' },
    'en': { title: 'MetaTravel', slogan: 'The art of wandering', footerCopyright: '' },
  },
  updatedAt: '',
}

/** 站点统一配置（参照 shen-quan useSiteConfig）：服务端覆盖默认值，失败静默兜底 */
export const useSiteConfigStore = defineStore('siteConfig', {
  state: () => ({
    config: DEFAULT_SITE_CONFIG,
    loaded: false,
  }),
  getters: {
    brandTitle: state => state.config.translations[localeManager.current]?.title
      || state.config.nameEn,
    brandSlogan: state => state.config.translations[localeManager.current]?.slogan || '',
    brandEn: state => state.config.nameEn,
    isEnglish: () => localeManager.current === LanguageEnum.EN,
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
        this.setConfig(await siteConfigApi.get())
      }
      catch {
        this.loaded = true
      }
    },
  },
})

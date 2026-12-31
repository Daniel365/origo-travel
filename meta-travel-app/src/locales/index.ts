/**
 * 国际化管理（结构参照 shen-quan-pro-app 的 LocaleManager）：
 * - vue-i18n 实例 + 内置 JSON 语言包
 * - 切换语言时同步 wot-ui 组件语言和 uni 框架语言
 * - 用户选择写入 storage：小程序端 uni.setLocale 只在内存生效，重启会丢
 */
import type { App } from 'vue'
import Locale from '@wot-ui/ui/locale'
import WotEnUS from '@wot-ui/ui/locale/lang/en-US'
import WotZhTW from '@wot-ui/ui/locale/lang/zh-TW'
import { createI18n } from 'vue-i18n'
import en from './en.json'
import { LanguageEnum } from './languageEnum'
import zhHans from './zh-Hans.json'
import zhHant from './zh-Hant.json'

const STORAGE_KEY = 'tc:locale'

/** wot-ui 按 Locale.use 的名字精确查找语言包，注册名和使用名必须一致 */
const WOT_LOCALES: Record<LanguageEnum, string> = {
  [LanguageEnum.EN]: 'en-US',
  [LanguageEnum.ZH_HANS]: 'zh-CN',
  [LanguageEnum.ZH_HANT]: 'zh-TW',
}

/** 把系统语言（zh_CN、zh-TW、en-GB…）归到三种支持语言之一 */
export function normalizeLocale(locale?: string): LanguageEnum {
  const value = (locale || '').replace('_', '-').toLowerCase()
  if (!value) {
    return LanguageEnum.ZH_HANS
  }
  if (value.startsWith('zh')) {
    return /hant|-tw|-hk|-mo/.test(value) ? LanguageEnum.ZH_HANT : LanguageEnum.ZH_HANS
  }
  return LanguageEnum.EN
}

class LocaleManager {
  readonly i18n

  constructor() {
    const saved = uni.getStorageSync(STORAGE_KEY) as string
    const initial = normalizeLocale(saved || uni.getLocale())
    this.i18n = createI18n({
      legacy: false,
      globalInjection: true,
      locale: initial,
      fallbackLocale: LanguageEnum.ZH_HANS,
      messages: {
        [LanguageEnum.EN]: en,
        [LanguageEnum.ZH_HANS]: zhHans,
        [LanguageEnum.ZH_HANT]: zhHant,
      },
    })
    Locale.add({ 'en-US': WotEnUS, 'zh-TW': WotZhTW })
    Locale.use(WOT_LOCALES[initial])
  }

  setup(app: App) {
    app.use(this.i18n)
  }

  get current(): LanguageEnum {
    return this.i18n.global.locale.value as LanguageEnum
  }

  setLocale(locale: LanguageEnum) {
    this.i18n.global.locale.value = locale
    uni.setStorageSync(STORAGE_KEY, locale)
    Locale.use(WOT_LOCALES[locale])
    // 只在用户主动切换时调用：App 端 setLocale 可能触发应用重启
    uni.setLocale(locale)
  }
}

export const localeManager = new LocaleManager()

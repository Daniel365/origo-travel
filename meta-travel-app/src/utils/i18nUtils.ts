import type { LanguageEnum } from '@/locales/languageEnum'
import { localeManager } from '@/locales'

export function getLocale(): LanguageEnum {
  return localeManager.current
}

export function setLocale(locale: LanguageEnum) {
  localeManager.setLocale(locale)
}

/** 模板和脚本统一用它取文案（自动导入，响应语言切换） */
export function i18nText(key: string, params?: Record<string, string | number>): string {
  let text = localeManager.i18n.global.t(key, params || {}) as string
  // #ifdef MP
  // 小程序端打包的是 vue-i18n runtime 版，不会填充 {占位符}，这里手动替换
  Object.entries(params || {}).forEach(([name, value]) => {
    text = text.split(`{${name}}`).join(String(value))
  })
  // #endif
  return text
}

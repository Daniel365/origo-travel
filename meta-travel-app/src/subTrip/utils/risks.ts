import type { Risk, Trip } from '@/api/types'

/** 风险码 + 参数 → 当前语言的提示语 */
export function riskText(risk: Risk, trip: Trip): string {
  const params = risk.params || {}
  switch (risk.code) {
    case 'GEO_MIXED_REGIONS':
      return i18nText('risk.GEO_MIXED_REGIONS', { rule: trip.kb.geoRule })
    case 'DAYS_CLAMPED':
      return i18nText('risk.DAYS_CLAMPED', { rawDays: Number(params.rawDays), days: Number(params.days) })
    case 'RAINY_SEASON':
      return i18nText('risk.RAINY_SEASON', { month: Number(params.month) })
    default: {
      const day = trip.days.find(item => item.index === risk.dayIndex)
      const title = day?.items.find(item => item.id === risk.itemId)?.title || ''
      const date = addDays(parseDate(trip.startDate), risk.dayIndex || 0)
      return i18nText(`risk.${risk.code}`, {
        day: (risk.dayIndex || 0) + 1,
        title,
        weekday: weekdayName(date),
      })
    }
  }
}

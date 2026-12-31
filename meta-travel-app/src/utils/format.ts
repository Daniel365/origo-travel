/** 'YYYY-MM-DD' 按本地日期解析，避免 new Date(string) 的时区偏移 */
export function parseDate(value: string): Date {
  const [year, month, day] = value.split('-').map(Number)
  return new Date(year, month - 1, day)
}

export function toDateString(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

export function addDays(date: Date, days: number): Date {
  const next = new Date(date)
  next.setDate(next.getDate() + days)
  return next
}

/** 今天为 0，明天为 1 */
export function daysFromToday(value: string): number {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  return Math.round((parseDate(value).getTime() - today.getTime()) / 86400000)
}

export function monthDay(date: Date): string {
  return i18nText('date.monthDay', { month: date.getMonth() + 1, day: date.getDate() })
}

export function weekdayName(date: Date): string {
  return i18nText(`date.weekday${date.getDay()}`)
}

export function formatCny(amount: number): string {
  return i18nText('common.money', { amount: String(Math.round(amount)).replace(/\B(?=(\d{3})+(?!\d))/g, ',') })
}

/** 出发前倒数 / 旅途中 / 已结束 */
export function tripStatusText(startDate: string, dayCount: number): string {
  const left = daysFromToday(startDate)
  if (left > 0) {
    return i18nText('trip.startsIn', { n: left })
  }
  if (left === 0) {
    return i18nText('trip.startsToday')
  }
  return i18nText(-left < dayCount ? 'trip.ongoing' : 'trip.finished')
}

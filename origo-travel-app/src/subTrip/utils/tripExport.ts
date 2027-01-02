import type { Trip } from '@/api/types'
import { riskText } from './risks'

/** 导出内容的中间结构：复制 / Markdown / 打印 三种输出共用 */
export interface ExportSection {
  title: string
  lines: { text: string, sub?: boolean }[]
}

/** 基础版只含行程和预算；完整版（会员）加上签证、待办、行李、酒店 */
export function buildSections(trip: Trip, full: boolean): ExportSection[] {
  const sections: ExportSection[] = []
  const start = parseDate(trip.start_date)

  if (trip.risks.length) {
    sections.push({ title: i18nText('risk.title'), lines: trip.risks.map(risk => ({ text: riskText(risk, trip) })) })
  }

  trip.days.forEach((day, index) => {
    const date = addDays(start, index)
    const lines: ExportSection['lines'] = []
    if (day.remind) {
      lines.push({ text: `${i18nText('trip.remind')}: ${day.remind}` })
    }
    day.items.forEach((item, i) => {
      const cost = item.cost_cny ? ` · ${formatCny(item.cost_cny)}` : ''
      lines.push({ text: `${item.start_time} [${i18nText(`itemType.${item.type}`)}] ${item.title} (${i18nText('trip.stay', { n: item.duration_min })}${cost})` })
      if (item.note) {
        lines.push({ text: item.note, sub: true })
      }
      if (i < day.items.length - 1 && item.transit.mode !== 'none' && item.transit.minutes > 0) {
        lines.push({ text: `↓ ${i18nText('trip.transit', { mode: i18nText(`transit.${item.transit.mode}`), n: item.transit.minutes })}`, sub: true })
      }
    })
    if (day.plan_b) {
      lines.push({ text: `${i18nText('trip.planB')}: ${day.plan_b}` })
    }
    sections.push({
      title: `${i18nText('trip.day', { n: index + 1 })} · ${day.city} · ${day.title} (${monthDay(date)} ${weekdayName(date)})`,
      lines,
    })
  })

  sections.push({
    title: i18nText('budget.title'),
    lines: [
      ...trip.budget.rows.map(row => ({ text: `${i18nText(`budget.${row.key}`)}: ${formatCny(row.amount_cny)}` })),
      { text: `${i18nText('budget.total')}: ${formatCny(trip.budget.total_cny)}` },
    ],
  })

  if (full) {
    sections.push(
      { title: i18nText('visa.materials'), lines: trip.kb.visa.map(row => ({ text: `${row.label}: ${row.value}` })) },
      { title: i18nText('visa.landing'), lines: trip.kb.landing.map(text => ({ text })) },
      { title: i18nText('visa.tips'), lines: trip.kb.tips.map(row => ({ text: `${row.label}: ${row.value}` })) },
      {
        title: i18nText('trip.tabs.countdown'),
        lines: trip.kb.countdown.flatMap(group => [
          { text: i18nText('countdown.before', { n: group.before }) },
          ...group.items.map(item => ({ text: item.text, sub: true })),
        ]),
      },
      {
        title: i18nText('trip.tabs.packing'),
        lines: trip.kb.packing.flatMap(group => [
          { text: group.label },
          ...group.items.map(text => ({ text, sub: true })),
          ...(group.warn ? [{ text: i18nText('packing.customs', { text: group.warn }), sub: true }] : []),
        ]),
      },
      {
        title: i18nText('trip.tabs.hotel'),
        lines: trip.kb.hotels.flatMap((group) => {
          const hotel = group.list[trip.hotel_pick[group.city]] || group.list[0]
          return [
            { text: `${group.city} · ${i18nText('hotel.nights', { n: group.nights_used })}: ${hotel.name} (${i18nText('hotel.perNight', { price: hotel.price_cny })})` },
            { text: `${i18nText('hotel.checkin')}: ${hotel.checkin}`, sub: true },
            { text: `${i18nText('hotel.breakfast')}: ${hotel.breakfast}`, sub: true },
            { text: `${i18nText('hotel.deposit')}: ${hotel.deposit}`, sub: true },
          ]
        }),
      },
    )
  }

  sections.push({ title: '', lines: [{ text: i18nText('trip.disclaimer') }] })
  return sections
}

function heading(trip: Trip): string {
  const cities = [...new Set(trip.days.map(day => day.city))].join(' → ')
  return `${trip.title} · ${monthDay(parseDate(trip.start_date))} · ${cities}`
}

export function toMarkdown(trip: Trip, sections: ExportSection[]): string {
  const body = sections.map((section) => {
    const title = section.title ? `## ${section.title}\n` : ''
    return title + section.lines.map(line => `${line.sub ? '  ' : ''}- ${line.text}`).join('\n')
  })
  return [`# ${heading(trip)}`, ...body].join('\n\n')
}

/** 下载和打印只有 H5 有；其他端保留空实现，调用方不用分别导入 */
export function downloadMarkdown(trip: Trip, sections: ExportSection[]) {
  // #ifdef H5
  const url = URL.createObjectURL(new Blob([toMarkdown(trip, sections)], { type: 'text/markdown;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `${trip.title}.md`
  link.click()
  URL.revokeObjectURL(url)
  // #endif
}

/** 写入隐藏 iframe 打印，浏览器里可选「存储为 PDF」 */
export function printSections(trip: Trip, sections: ExportSection[]) {
  // #ifdef H5
  const escapeHtml = (text: string) => text.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', '\'': '&#39;' }[c]!))
  const body = sections.map((section) => {
    const title = section.title ? `<h2>${escapeHtml(section.title)}</h2>` : ''
    const items = section.lines.map(line => `<li class="${line.sub ? 'sub' : ''}">${escapeHtml(line.text)}</li>`).join('')
    return `<section>${title}<ul>${items}</ul></section>`
  }).join('')
  const frame = document.createElement('iframe')
  frame.style.cssText = 'position:fixed;width:0;height:0;border:0'
  document.body.appendChild(frame)
  const doc = frame.contentDocument!
  doc.open()
  doc.write(`<!doctype html><meta charset="utf-8"><title>${escapeHtml(trip.title)}</title>
<style>body{font:13px/1.6 -apple-system,"PingFang SC",sans-serif;margin:24px;color:#1d2433}
h1{font-size:20px}h2{font-size:15px;margin:18px 0 6px}ul{list-style:none;padding:0;margin:0}
li.sub{padding-left:18px;color:#6b7280}section{break-inside:avoid}</style>
<h1>${escapeHtml(heading(trip))}</h1>${body}`)
  doc.close()
  frame.contentWindow!.focus()
  frame.contentWindow!.print()
  setTimeout(() => frame.remove(), 1000)
  // #endif
}

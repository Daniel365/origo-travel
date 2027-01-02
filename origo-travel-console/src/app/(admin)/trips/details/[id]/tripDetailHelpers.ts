import { t } from "@/i18n";
import type { ConsoleTripRiskResponseDto } from "@/api/globals";
import type { ConsoleTripReport } from "@/types/console";

/** 与用户端 useTripDetail.checkKey 完全一致，保证只读视图与用户端核对状态对得上 */
export function checkKey(...parts: (string | number)[]): string {
  return parts.join(":").slice(0, 200);
}

/** 'YYYY-MM-DD' 按本地日期解析，避免时区偏移 */
export function parseDate(value: string): Date {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
}

export function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

/** 今天为 0，明天为 1 */
export function daysFromToday(value: string): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((parseDate(value).getTime() - today.getTime()) / 86400000);
}

export function monthDay(date: Date): string {
  return t("date.monthDay", { month: date.getMonth() + 1, day: date.getDate() });
}

export function weekdayName(date: Date): string {
  return t(`date.weekday${date.getDay()}`);
}

export function formatCny(amount: number): string {
  return t("common.money", {
    amount: String(Math.round(amount)).replace(/\B(?=(\d{3})+(?!\d))/g, ","),
  });
}

export function tripDateRange(startDate: string, days: number): string {
  const start = parseDate(startDate);
  const end = addDays(start, Math.max(days - 1, 0));
  return `${monthDay(start)} — ${monthDay(end)}`;
}

export function tripStatusText(startDate: string, dayCount: number): string {
  const left = daysFromToday(startDate);
  if (left > 0) {
    return t("trip.startsIn", { n: left });
  }
  if (left === 0) {
    return t("trip.startsToday");
  }
  return t(-left < dayCount ? "trip.ongoing" : "trip.finished");
}

/** 风险码 + 参数 → 用户端同款提示语 */
export function riskText(risk: ConsoleTripRiskResponseDto, report: ConsoleTripReport): string {
  const params = risk.params || {};
  switch (risk.code) {
    case "GEO_MIXED_REGIONS":
      return t("risk.GEO_MIXED_REGIONS", { rule: report.kb.geo_rule });
    case "DAYS_CLAMPED":
      return t("risk.DAYS_CLAMPED", {
        rawDays: Number(params.rawDays),
        days: Number(params.days),
      });
    case "RAINY_SEASON":
      return t("risk.RAINY_SEASON", { month: Number(params.month) });
    default: {
      const day = report.days.find((item) => item.index === risk.day_index);
      const title = day?.items.find((item) => item.id === risk.item_id)?.title || "";
      const date = addDays(parseDate(report.start_date), risk.day_index || 0);
      return t(`risk.${risk.code}`, {
        day: (risk.day_index || 0) + 1,
        title,
        weekday: weekdayName(date),
      });
    }
  }
}

/** 连续同城的天合并为一段动线，与用户端 TripSummary 一致 */
export function routeLegs(report: ConsoleTripReport): { city: string; from: number; to: number }[] {
  const list: { city: string; from: number; to: number }[] = [];
  report.days.forEach((day, index) => {
    const last = list[list.length - 1];
    if (last?.city === day.city) {
      last.to = index + 1;
    } else {
      list.push({ city: day.city, from: index + 1, to: index + 1 });
    }
  });
  return list;
}

const INTEREST_LABELS: Record<string, string> = {
  beach: "海边",
  nightMarket: "夜市",
  temple: "寺庙",
  foodStreet: "美食街",
  food: "美食",
  culture: "文化",
  nature: "自然",
  shopping: "购物",
  adventure: "探险",
  relaxation: "休闲",
  photo: "拍照",
  honeymoon: "蜜月",
};

export function interestLabel(code: string): string {
  return INTEREST_LABELS[code] || code;
}

export function preferenceTags(report: ConsoleTripReport): string[] {
  return [
    ...(report.wedding || report.parsed.wedding ? ["旅行结婚"] : []),
    t(`group.${report.prefs.group}`),
    t(`pace.${report.prefs.pace}`),
    t(`level.${report.prefs.level}`),
    ...(report.prefs.interests || []).map(interestLabel),
  ];
}

/** 条目级风险按 itemId 归集，与用户端 TripTimeline 一致 */
export function itemWarnings(report: ConsoleTripReport): Record<string, string[]> {
  const map: Record<string, string[]> = {};
  report.risks.forEach((risk) => {
    if (risk.item_id) {
      (map[risk.item_id] ||= []).push(riskText(risk, report));
    }
  });
  return map;
}

/** 倒计时进度与分组（含勾选态、到期日与过期标记） */
export function countdownGroups(report: ConsoleTripReport) {
  const left = daysFromToday(report.start_date);
  const groups = (report.kb?.countdown || []).map((group) => {
    const items = group.items.map((item) => {
      const key = checkKey("cd", group.before, item.text);
      return { key, text: item.text, checked: !!report.checklist[key] };
    });
    return {
      before: group.before,
      due: monthDay(addDays(parseDate(report.start_date), -group.before)),
      overdue: left < group.before && items.some((item) => !item.checked),
      items,
    };
  });
  const all = groups.flatMap((group) => group.items);
  const done = all.filter((item) => item.checked).length;
  return {
    groups,
    progress: {
      done,
      total: all.length,
      percentage: all.length ? Math.round((done / all.length) * 100) : 0,
    },
  };
}

export function packingGroups(report: ConsoleTripReport) {
  return (report.kb?.packing || []).map((group) => {
    const items = group.items.map((text) => {
      const key = checkKey("pk", group.code, text);
      return { key, text, checked: !!report.checklist[key] };
    });
    return {
      code: group.code,
      label: group.label,
      warn: group.warn,
      total: items.length,
      done: items.filter((item) => item.checked).length,
      items,
    };
  });
}

/** 与后端 baseItineraryEngine.nightsUsed 一致：仅统计行程内实际会住的晚数 */
export function hotelNightsUsed(nights: number[] | undefined, dayCount: number): number {
  return (nights || []).filter((n) => n <= dayCount - 1).length;
}

export const HOTEL_DETAIL_FIELDS = [
  "pros",
  "cons",
  "breakfast",
  "checkin",
  "deposit",
] as const;

export type TabKey =
  | "timeline"
  | "visa"
  | "countdown"
  | "packing"
  | "hotel"
  | "budget"
  | "logs";

export const TABS: TabKey[] = [
  "timeline",
  "visa",
  "countdown",
  "packing",
  "hotel",
  "budget",
  "logs",
];

export function tabLabel(key: TabKey): string {
  return key === "logs" ? t("trips.report.tabs.logs") : t(`trip.tabs.${key}`);
}

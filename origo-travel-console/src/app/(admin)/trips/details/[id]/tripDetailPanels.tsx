"use client";

import { AlertCircle, Check, CheckCircle2, ChevronRight, Info } from "lucide-react";
import { t } from "@/i18n";
import type { ConsoleTripReport } from "@/types/console";
import {
  HOTEL_DETAIL_FIELDS,
  addDays,
  checkKey,
  countdownGroups,
  formatCny,
  hotelNightsUsed,
  itemWarnings,
  monthDay,
  packingGroups,
  parseDate,
  preferenceTags,
  riskText,
  routeLegs,
  tripDateRange,
  tripStatusText,
  weekdayName,
} from "./tripDetailHelpers";

function Pill({ children, ink = false }: { children: React.ReactNode; ink?: boolean }) {
  return (
    <span
      className={
        ink
          ? "inline-flex items-center rounded-full bg-foreground px-2.5 py-0.5 text-[11px] font-semibold text-background"
          : "inline-flex items-center rounded-full bg-muted px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground"
      }
    >
      {children}
    </span>
  );
}

function CardHead({ eyebrow, title }: { eyebrow: string; title: string }) {
  return (
    <div className="mb-3 flex flex-col gap-0.5">
      <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
        {eyebrow}
      </span>
      <h3 className="text-base font-semibold">{title}</h3>
    </div>
  );
}

function CheckItem({ label, checked }: { label: string; checked: boolean }) {
  return (
    <div className="flex items-start gap-3 border-t border-border px-3.5 py-2.5 text-[13px] first:border-t-0">
      <span
        className={
          checked
            ? "mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full bg-foreground text-background"
            : "mt-0.5 size-4 shrink-0 rounded-full border border-border"
        }
      >
        {checked && <Check className="size-3" />}
      </span>
      <span className={checked ? "flex-1 text-muted-foreground line-through" : "flex-1"}>{label}</span>
      {checked && <span className="text-[11px] text-muted-foreground">{t("trip.verified")}</span>}
    </div>
  );
}

/** 概览：对齐用户端 TripSummary，并保留管理端所需的元数据 */
export function OverviewPanel({ report }: { report: ConsoleTripReport }) {
  const legs = routeLegs(report);
  const tags = preferenceTags(report);
  const meta = [
    [t("trips.report.query"), report.query],
    [t("trips.report.user"), `${report.user.nickname} (${report.user.email})`],
    [t("trips.report.createdAt"), new Date(report.created_at).toLocaleString("zh-CN")],
    [t("trips.report.status"), t("trips.report.statusActive")],
  ];

  return (
    <section className="rounded-xl border border-border bg-card p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
            {report.destination_name || report.destination_code} · {t("common.dayCount", { n: report.days.length })}
          </p>
          <p className="mt-1 text-2xl font-bold tracking-tight">
            {tripDateRange(report.start_date, report.days.length)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {t("trips.report.startDate")} {report.start_date} · {t("trips.report.days")} {report.days.length}
            {report.parsed.raw_days !== report.parsed.days
              ? `（原始输入 ${report.parsed.raw_days} 天）`
              : ""}
          </p>
        </div>
        <div className="flex flex-col items-end gap-2">
          <Pill ink>
            <span className="mr-1.5 size-1.5 rounded-full bg-current" />
            {tripStatusText(report.start_date, report.days.length)}
          </Pill>
          <div className="text-right">
            <p className="text-[10px] text-muted-foreground">{t("trip.budgetPerPerson")}</p>
            <p className="text-xl font-bold tabular-nums">{formatCny(report.budget?.total_cny ?? 0)}</p>
          </div>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap gap-1.5 border-t border-border pt-4">
        {tags.map((tag, i) => (
          <Pill key={`${tag}-${i}`} ink={i === 0 && (report.wedding || report.parsed.wedding) && tag === "旅行结婚"}>
            {tag}
          </Pill>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-dashed border-border pt-4 text-xs">
        <span className="text-muted-foreground">{t("trips.report.route")}：</span>
        {legs.map((leg, index) => (
          <div key={`${leg.city}-${leg.from}`} className="inline-flex items-center gap-2">
            <span className="font-semibold">{leg.city}</span>
            <span className="text-muted-foreground">{t("common.dayCount", { n: leg.to - leg.from + 1 })}</span>
            {index < legs.length - 1 && <ChevronRight className="size-3 text-muted-foreground" />}
          </div>
        ))}
      </div>

      <dl className="mt-4 grid grid-cols-1 gap-x-6 gap-y-2 border-t border-border pt-4 text-xs sm:grid-cols-2">
        {meta.map(([label, value]) => (
          <div key={label} className="flex gap-2">
            <dt className="shrink-0 text-muted-foreground">{label}：</dt>
            <dd className="min-w-0 flex-1 break-words font-medium">{value || "-"}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** 风险提示：对齐用户端 RiskList */
export function RiskPanel({ report }: { report: ConsoleTripReport }) {
  const risks = report.risks || [];
  return (
    <section className="space-y-2.5">
      <div className="flex items-center gap-2 px-1">
        <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
          {t("risk.title")}
        </span>
        {risks.length > 0 && <Pill>{risks.length}</Pill>}
      </div>
      {risks.length === 0 ? (
        <p className="flex items-center gap-2 px-1 text-xs text-muted-foreground">
          <CheckCircle2 className="size-4" />
          {t("risk.allClear")}
        </p>
      ) : (
        risks.map((risk, index) => {
          const text = riskText(risk, report);
          const danger = risk.level === "error" || risk.level === "warn";
          return (
            <div
              key={`${risk.code}-${risk.item_id || ""}-${index}`}
              className={
                danger
                  ? "flex items-start gap-2.5 rounded-lg border border-[#A5412B]/20 bg-[#A5412B]/[0.06] px-3.5 py-2.5 text-[13px] text-[#A5412B] dark:text-[#F08A71]"
                  : "flex items-start gap-2.5 rounded-lg border border-border bg-card px-3.5 py-2.5 text-[13px]"
              }
            >
              {danger ? (
                <AlertCircle className="mt-0.5 size-4 shrink-0" />
              ) : (
                <Info className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
              )}
              <span className="flex-1 leading-relaxed">{text}</span>
            </div>
          );
        })
      )}
    </section>
  );
}

/** 每日行程：对齐用户端 TripTimeline（只读视图保留核对状态，不显示编辑操作） */
export function TimelinePanel({ report }: { report: ConsoleTripReport }) {
  const start = parseDate(report.start_date);
  const warnings = itemWarnings(report);

  return (
    <div className="space-y-8">
      {report.days.map((day, index) => {
        const date = addDays(start, index);
        return (
          <section key={day.index} className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="flex items-baseline gap-2.5">
                <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                  DAY {String(index + 1).padStart(2, "0")}
                </span>
                <h3 className="text-xl font-bold">{day.city}</h3>
              </div>
              <span className="text-xs text-muted-foreground">
                {monthDay(date)} {weekdayName(date)}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold">{day.title}</span>
              {day.ceremony && <Pill ink>{t("trip.ceremonyDay")}</Pill>}
            </div>

            {day.remind && (
              <div className="flex gap-2 rounded-lg border border-border bg-card px-3.5 py-2.5 text-xs leading-relaxed">
                <span className="shrink-0 font-semibold">{t("trip.remind")}</span>
                <span className="flex-1">{day.remind}</span>
              </div>
            )}

            <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
              {day.items.map((item, i) => {
                const itemWarns = warnings[item.id] || [];
                const checked = !!report.checklist[checkKey("item", item.id)];
                const showTransit =
                  i < day.items.length - 1 &&
                  item.transit.mode !== "none" &&
                  item.transit.minutes > 0;
                return (
                  <div
                    key={item.id}
                    className={
                      itemWarns.length
                        ? "flex gap-3 border-t border-border bg-[#A5412B]/[0.04] p-4 first:border-t-0"
                        : "flex gap-3 border-t border-border p-4 first:border-t-0"
                    }
                  >
                    <span className="w-11 shrink-0 text-sm font-bold tabular-nums">{item.start_time}</span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <Pill>{t(`itemType.${item.type}`)}</Pill>
                        {item.cost_cny > 0 && (
                          <span className="text-xs font-semibold tabular-nums text-muted-foreground">
                            {formatCny(item.cost_cny)}
                          </span>
                        )}
                      </div>
                      <p className={`mt-1.5 text-sm font-semibold ${checked ? "text-muted-foreground" : ""}`}>
                        {item.title}
                      </p>
                      {item.note && <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{item.note}</p>}
                      {itemWarns.map((text, wi) => (
                        <p
                          key={wi}
                          className="mt-1.5 flex items-start gap-1.5 text-xs leading-relaxed text-[#A5412B] dark:text-[#F08A71]"
                        >
                          <AlertCircle className="mt-0.5 size-3.5 shrink-0" />
                          <span>{text}</span>
                        </p>
                      ))}
                      <div className="mt-2.5 flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
                        <span>{t("trip.stay", { n: item.duration_min })}</span>
                        {checked && (
                          <span className="inline-flex items-center gap-1 font-semibold text-foreground">
                            <CheckCircle2 className="size-3.5" />
                            {t("trip.verified")}
                          </span>
                        )}
                      </div>
                      {showTransit && (
                        <p className="mt-2.5 border-t border-dashed border-border pt-2.5 text-[11px] text-muted-foreground">
                          {t("trip.transit", {
                            mode: t(`transit.${item.transit.mode}`),
                            n: item.transit.minutes,
                          })}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {day.plan_b && (
              <div className="flex gap-2 rounded-lg border border-[#A5412B]/20 bg-[#A5412B]/[0.06] px-3.5 py-2.5 text-xs leading-relaxed text-[#A5412B] dark:text-[#F08A71]">
                <span className="shrink-0 font-semibold">{t("trip.planB")}</span>
                <span className="flex-1">{day.plan_b}</span>
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}

/** 签证与目的地资料：对齐用户端 VisaPanel，并展示地理动线规则 */
export function VisaPanel({ report }: { report: ConsoleTripReport }) {
  const kb = report.kb;
  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
        <CardHead eyebrow="01 · ENTRY" title={t("visa.materials")} />
        <div className="divide-y divide-border">
          {(kb?.visa || []).map((row) => (
            <div key={row.label} className="flex gap-4 py-2.5 text-[13px] first:pt-0">
              <span className="w-24 shrink-0 text-muted-foreground">{row.label}</span>
              <span className="flex-1 leading-relaxed">{row.value}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
        <CardHead eyebrow="02 · ARRIVAL" title={t("visa.landing")} />
        <div className="divide-y divide-border">
          {(kb?.landing || []).map((step, i) => (
            <div key={step} className="flex items-start gap-3 py-2.5 text-[13px] first:pt-0">
              <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-foreground text-[11px] font-bold text-background">
                {i + 1}
              </span>
              <span className="flex-1 leading-relaxed">{step}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
        <CardHead eyebrow="03 · NOTES" title={t("visa.tips")} />
        <div className="divide-y divide-border">
          {(kb?.tips || []).map((row) => (
            <div key={row.label} className="flex gap-4 py-2.5 text-[13px] first:pt-0">
              <span className="w-24 shrink-0 text-muted-foreground">{row.label}</span>
              <span className="flex-1 leading-relaxed">{row.value}</span>
            </div>
          ))}
        </div>
      </div>

      {kb?.geo_rule && (
        <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
          <CardHead eyebrow="04 · GEO" title={t("trips.report.geoRule")} />
          <p className="text-[13px] leading-relaxed">{kb.geo_rule}</p>
        </div>
      )}
    </div>
  );
}

/** 倒计时：对齐用户端 CountdownPanel */
export function CountdownPanel({ report }: { report: ConsoleTripReport }) {
  const { groups, progress } = countdownGroups(report);
  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-lg font-bold">{tripStatusText(report.start_date, report.days.length)}</span>
          <span className="text-sm font-bold tabular-nums">{progress.percentage}%</span>
        </div>
        <p className="mt-1 text-xs text-muted-foreground">
          {t("countdown.progress", { done: progress.done, total: progress.total })}
        </p>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#FF7A59] to-[#FFB36B]"
            style={{ width: `${progress.percentage}%` }}
          />
        </div>
      </div>

      {groups.map((group) => (
        <div key={group.before} className="space-y-2">
          <div className="flex items-center justify-between gap-2 px-1">
            <div className="flex items-baseline gap-2">
              <span className={`text-sm font-semibold ${group.overdue ? "text-[#A5412B] dark:text-[#F08A71]" : ""}`}>
                {t("countdown.before", { n: group.before })}
              </span>
              <span className={`text-xs ${group.overdue ? "text-[#A5412B] dark:text-[#F08A71]" : "text-muted-foreground"}`}>
                {t("countdown.due", { date: group.due })}
              </span>
            </div>
            {group.overdue && (
              <Pill>
                <span className="text-[#A5412B] dark:text-[#F08A71]">{t("countdown.overdue")}</span>
              </Pill>
            )}
          </div>
          <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
            {group.items.map((item) => (
              <CheckItem key={item.key} label={item.text} checked={item.checked} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

/** 行李清单：对齐用户端 PackingPanel */
export function PackingPanel({ report }: { report: ConsoleTripReport }) {
  const groups = packingGroups(report);
  return (
    <div className="space-y-4">
      {groups.map((group) => (
        <div key={group.code} className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
          <div className="flex items-baseline justify-between gap-2 px-4 pb-2 pt-4">
            <h3 className="text-base font-bold">{group.label}</h3>
            <span className="text-xs font-semibold tabular-nums">
              {group.done}/{group.total}
            </span>
          </div>
          <div className="px-1 pb-3">
            {group.items.map((item) => (
              <CheckItem key={item.key} label={item.text} checked={item.checked} />
            ))}
          </div>
          {group.warn && (
            <div className="mx-4 mb-4 flex items-start gap-2 rounded-lg border border-[#A5412B]/20 bg-[#A5412B]/[0.06] px-3 py-2 text-xs leading-relaxed text-[#A5412B] dark:text-[#F08A71]">
              <Info className="mt-0.5 size-3.5 shrink-0" />
              <span>{t("packing.customs", { text: group.warn })}</span>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

/** 住宿建议：对齐用户端 HotelPanel */
export function HotelPanel({ report }: { report: ConsoleTripReport }) {
  const groups = (report.kb?.hotels || []).map((group) => ({
    group,
    nights: hotelNightsUsed(group.nights, report.days.length),
  })).filter((item) => item.nights > 0);
  return (
    <div className="space-y-6">
      {groups.map(({ group, nights }, gi) => {
        const picked = report.hotel_pick?.[group.city] ?? 0;
        return (
          <div key={group.city} className="space-y-3">
            <div className="flex items-end justify-between gap-2 px-1">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                  STAY {String(gi + 1).padStart(2, "0")}
                </p>
                <h3 className="text-xl font-bold">{group.city}</h3>
              </div>
              <Pill>{t("hotel.nights", { n: nights })}</Pill>
            </div>
            {group.list.map((hotel, index) => {
              const chosen = picked === index;
              return (
                <div
                  key={hotel.name}
                  className={
                    chosen
                      ? "rounded-xl border border-foreground bg-card p-4 shadow-sm"
                      : "rounded-xl border border-border bg-card p-4 shadow-sm"
                  }
                >
                  <div className="flex items-baseline justify-between gap-3">
                    <h4 className="text-sm font-semibold">{hotel.name}</h4>
                    <span className="shrink-0 text-xs font-semibold tabular-nums">
                      {t("hotel.perNight", { price: hotel.price_cny })}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">{hotel.dist}</p>
                  <div className="mt-3 space-y-1 border-t border-border pt-3">
                    {HOTEL_DETAIL_FIELDS.map((field) => (
                      <div key={field} className="flex gap-3 text-xs">
                        <span className="w-10 shrink-0 text-muted-foreground">{t(`hotel.${field}`)}</span>
                        <span className="flex-1 leading-relaxed">{hotel[field]}</span>
                      </div>
                    ))}
                  </div>
                  <div className="mt-3 flex items-center justify-end border-t border-border pt-3">
                    {chosen && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-foreground px-3 py-1 text-[11px] font-semibold text-background">
                        <Check className="size-3" />
                        {t("hotel.chosen")}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        );
      })}
      <p className="px-1 text-[11px] text-muted-foreground">{t("hotel.priceNote")}</p>
    </div>
  );
}

/** 预算明细：对齐用户端 BudgetPanel */
export function BudgetPanel({ report }: { report: ConsoleTripReport }) {
  const budget = report.budget;
  return (
    <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
      <CardHead eyebrow={t("trip.tabs.budget")} title={t("budget.title")} />
      <div className="divide-y divide-border">
        {(budget?.rows || []).map((row) => (
          <div key={row.key} className="flex items-baseline justify-between gap-3 py-2.5 text-[13px]">
            <span className="text-muted-foreground">{t(`budget.${row.key}`)}</span>
            <span className="font-medium tabular-nums">{formatCny(row.amount_cny)}</span>
          </div>
        ))}
        <div className="flex items-baseline justify-between gap-3 border-t-2 border-foreground pt-3.5 text-sm font-semibold">
          <span>{t("budget.total")}</span>
          <span className="text-lg font-bold tabular-nums">{formatCny(budget?.total_cny ?? 0)}</span>
        </div>
      </div>
      <p className="mt-3 border-t border-dashed border-border pt-3 text-[11px] text-muted-foreground">
        {t("budget.note")}
      </p>
    </div>
  );
}

/** 生成调用记录：管理端专属，使用表格替代原始 JSON */
export function LogsPanel({ report }: { report: ConsoleTripReport }) {
  const logs = report.generation_logs || [];
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
      {logs.length === 0 ? (
        <p className="p-5 text-xs text-muted-foreground">{t("trips.report.logsEmpty")}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border bg-muted/50 text-[11px] text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5 font-medium">{t("trips.report.createdAt")}</th>
                <th className="px-4 py-2.5 font-medium">{t("trips.report.query")}</th>
                <th className="px-4 py-2.5 font-medium">{t("trips.report.provider")}</th>
                <th className="px-4 py-2.5 font-medium">{t("trips.report.model")}</th>
                <th className="px-4 py-2.5 font-medium">{t("trips.report.status")}</th>
                <th className="px-4 py-2.5 font-medium">{t("trips.report.durationMs")}</th>
                <th className="px-4 py-2.5 font-medium">{t("trips.report.errorCode")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {logs.map((log) => (
                <tr key={log.id}>
                  <td className="whitespace-nowrap px-4 py-3 tabular-nums">
                    {new Date(log.created_at).toLocaleString("zh-CN")}
                  </td>
                  <td className="max-w-xs px-4 py-3">{log.query}</td>
                  <td className="px-4 py-3">{log.provider}</td>
                  <td className="px-4 py-3">{log.model}</td>
                  <td className="px-4 py-3">
                    <Pill ink={log.status === "success"}>{log.status === "success" ? "成功" : "失败"}</Pill>
                  </td>
                  <td className="px-4 py-3 tabular-nums">{log.duration_ms}</td>
                  <td className="px-4 py-3 text-muted-foreground">{log.error_code || "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

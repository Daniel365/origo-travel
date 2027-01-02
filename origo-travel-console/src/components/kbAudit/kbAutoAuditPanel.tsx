"use client";

import { Bot, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { t } from "@/i18n";
import type { KbAutoAuditReportDto } from "@/api/globals";

export type { KbAutoAuditReportDto };

export function kbAutoAuditDecisionBadge(report: KbAutoAuditReportDto | null | undefined) {
  if (!report) return null;
  if (report.decision === "auto_approved") {
    return (
      <Badge variant="success" title={report.summary}>
        {report.mode === "rule_ai" ? t("kbAudits.autoBadgeAiApproved") : t("kbAudits.autoBadgeRuleApproved")}
      </Badge>
    );
  }
  if (report.decision === "suggested") {
    return (
      <Badge variant="info" title={report.summary}>
        {report.mode === "rule_ai" ? t("kbAudits.autoBadgeAiSuggested") : t("kbAudits.autoBadgeRuleSuggested")}
      </Badge>
    );
  }
  return (
    <Badge variant="secondary" title={report.summary}>
      {t("kbAudits.autoBadgeSkipped")}
    </Badge>
  );
}

export function KbAutoAuditPanel({ report }: { report: KbAutoAuditReportDto | null | undefined }) {
  if (!report) return null;

  const fieldMap = new Map<string, { approve: boolean; reason: string }>();
  for (const d of report.field_decisions || []) {
    fieldMap.set(d.field, { approve: d.approve, reason: d.reason });
  }
  const droppedPois = (report.poi_decisions || []).filter((p) => !p.keep);
  const keptPoiCount = (report.poi_decisions || []).length - droppedPois.length;

  return (
    <section className="space-y-3 rounded-lg border border-primary/25 bg-primary/[0.04] p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-medium">
          {report.mode === "rule_ai" ? <Bot className="size-4 text-primary" /> : <ShieldCheck className="size-4 text-primary" />}
          <span>
            {report.mode === "rule_ai" ? t("kbAudits.autoPanelTitleAi") : t("kbAudits.autoPanelTitleRule")}
          </span>
          {kbAutoAuditDecisionBadge(report)}
          {report.auto_applied && <Badge variant="outline">{t("kbAudits.autoAppliedBadge")}</Badge>}
        </div>
        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          <span>
            {t("kbAudits.autoConfidenceLabel")}：
            <strong className="text-foreground">{Math.round((report.confidence || 0) * 100)}%</strong>
          </span>
          {report.model && <span className="font-mono">{report.model}</span>}
          <span>{(report.elapsed_ms / 1000).toFixed(1)}s</span>
        </div>
      </div>

      <p className="text-xs leading-relaxed text-foreground/90">{report.summary}</p>

      {report.ai_error && (
        <div className="rounded-md border border-amber-500/30 bg-amber-500/10 px-2.5 py-2 text-xs text-amber-800 dark:text-amber-300">
          {t("kbAudits.autoAiFallbackTip", { error: report.ai_error })}
        </div>
      )}

      {(report.risks || []).length > 0 && (
        <div className="space-y-1">
          <p className="text-xs font-medium text-amber-700 dark:text-amber-400">{t("kbAudits.autoRisksTitle")}</p>
          <ul className="list-disc space-y-0.5 pl-4 text-xs text-amber-800/90 dark:text-amber-300/90">
            {report.risks.map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ul>
        </div>
      )}

      {(report.field_decisions || []).length > 0 && (
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-muted-foreground">{t("kbAudits.autoFieldDecisionsTitle")}</p>
          <div className="flex flex-wrap gap-1.5">
            {(report.field_decisions || []).map((d) => (
              <span
                key={d.field}
                title={d.reason}
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] ${
                  d.approve
                    ? "border-emerald-500/30 bg-emerald-500/5 text-emerald-700 dark:text-emerald-400"
                    : "border-border bg-muted/50 text-muted-foreground"
                }`}
              >
                {d.approve ? "✓" : "✕"} {d.field}
              </span>
            ))}
          </div>
          {(report.field_decisions || []).some((d) => d.reason) && (
            <ul className="space-y-0.5 text-[11px] text-muted-foreground">
              {(report.field_decisions || [])
                .filter((d) => !fieldMap.get(d.field)?.approve || d.reason.includes("异常") || d.reason.includes("跳变"))
                .slice(0, 6)
                .map((d) => (
                  <li key={d.field}>
                    <span className="font-mono">{d.field}</span>：{d.reason}
                  </li>
                ))}
            </ul>
          )}
        </div>
      )}

      {(report.poi_decisions || []).length > 0 && (
        <div className="space-y-1 text-xs text-muted-foreground">
          <p>
            {t("kbAudits.autoPoiSummary", { keep: keptPoiCount, drop: droppedPois.length })}
          </p>
          {droppedPois.length > 0 && (
            <details className="rounded-md bg-muted/30 px-2.5 py-1.5">
              <summary className="cursor-pointer text-foreground/80">
                {t("kbAudits.autoPoiDroppedToggle", { count: droppedPois.length })}
              </summary>
              <ul className="mt-1.5 max-h-36 space-y-1 overflow-y-auto pl-2">
                {droppedPois.slice(0, 30).map((p) => (
                  <li key={p.key}>
                    <span className="font-medium text-foreground">{p.name}</span>：{p.reason}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}
    </section>
  );
}

"use client";

import { useState } from "react";
import Link from "next/link";
import { Bot, ExternalLink, ShieldAlert, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Apis } from "@/api";
import { useConfirm } from "@/components/confirmProvider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Drawer } from "@/components/ui/drawer";
import { Textarea } from "@/components/ui/textarea";
import { t, tError } from "@/i18n";
import { KbAutoAuditPanel, type KbAutoAuditReportDto } from "./kbAutoAuditPanel";

export interface KbAuditFieldChangeView {
  field: string;
  label: string;
  current_value: unknown;
  proposed_value: unknown;
}

export interface KbAuditPoiView {
  key: string;
  code: string;
  name: string;
  category: string;
  summary: string;
  lat: number | null;
  lng: number | null;
  tags: string[];
  source_url: string;
  source_type: string;
  already_exists: boolean;
}

export interface KbAuditProvenanceView {
  source?: string;
  source_url?: string;
  fetchedAt?: string;
  note?: string;
}

export interface KbAuditReviewItem {
  id: string;
  created_at: string;
  target_type?: 'existing_destination' | 'new_destination';
  destination_id: string | null;
  destination_code: string;
  destination_name: string;
  audit_status: string;
  version: number;
  trigger_type: string;
  sources: string[];
  payload: {
    destination_draft?: { code: string; name: string; name_en: string; qid?: string };
    field_changes: KbAuditFieldChangeView[];
    poi_candidates: KbAuditPoiView[];
    provenance: Record<string, KbAuditProvenanceView>;
    reference: {
      wikivoyage_sections?: Record<string, string>;
      wikivoyage_source_url?: string;
      wikipedia_title?: string;
      wikipedia_extract?: string;
      wikipedia_source_url?: string;
    };
    errors: string[];
  };
  review_selections: { fields?: string[]; poi_keys?: string[] } | null;
  auto_audit?: KbAutoAuditReportDto | null;
  apply_result: {
    created_destination_id?: string;
    updated_fields?: string[];
    created_attractions?: number;
    skipped_attractions?: number;
    applied_at?: string;
  } | null;
  audit_by_name: string | null;
  audit_time: string | null;
  reject_reason: string | null;
  audit_remark: string | null;
}

export function kbAuditStatusBadge(status: string) {
  switch (status) {
    case "pending_review":
      return <Badge variant="warning">{t("kbAudits.statusPending")}</Badge>;
    case "approved":
      return <Badge variant="success">{t("kbAudits.statusApproved")}</Badge>;
    case "review_rejected":
      return <Badge variant="destructive">{t("kbAudits.statusRejected")}</Badge>;
    case "canceled":
      return <Badge variant="secondary">{t("kbAudits.statusCanceled")}</Badge>;
    default:
      return <Badge variant="outline">{status}</Badge>;
  }
}

function formatValue(v: unknown): string {
  if (v === undefined || v === null || v === "") return "（空）";
  if (Array.isArray(v)) return v.join("、") || "（空）";
  if (typeof v === "object") {
    const s = JSON.stringify(v);
    return s.length > 160 ? `${s.slice(0, 160)}…` : s;
  }
  return String(v);
}

function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? value : d.toLocaleString("zh-CN", { hour12: false });
}

export function KbAuditReviewDrawer(props: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  audit: KbAuditReviewItem | null;
  canWrite: boolean;
  onReviewed: () => void;
  onAuditUpdated?: (next: KbAuditReviewItem) => void;
}) {
  if (!props.audit || !props.open) {
    return <Drawer open={false} onOpenChange={props.onOpenChange} />;
  }
  return (
    <KbAuditReviewDrawerInner
      key={`${props.audit.id}:${props.audit.audit_status}:${props.audit.version}:${props.audit.auto_audit?.checked_at || ""}`}
      {...props}
      audit={props.audit}
    />
  );
}

function KbAuditReviewDrawerInner({
  open,
  onOpenChange,
  audit,
  canWrite,
  onReviewed,
  onAuditUpdated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  audit: KbAuditReviewItem;
  canWrite: boolean;
  onReviewed: () => void;
  onAuditUpdated?: (next: KbAuditReviewItem) => void;
}) {
  const confirm = useConfirm();
  const defaultFields = audit.review_selections?.fields || (audit.payload?.field_changes || []).map((c) => c.field);
  const defaultPois =
    audit.review_selections?.poi_keys ||
    (audit.payload?.poi_candidates || []).filter((p) => !p.already_exists).map((p) => p.key);
  const [selectedFields, setSelectedFields] = useState<string[]>(defaultFields);
  const [selectedPoiKeys, setSelectedPoiKeys] = useState<string[]>(defaultPois);
  const [rejectReason, setRejectReason] = useState("");
  const [remark, setRemark] = useState("");
  const [busy, setBusy] = useState(false);
  const [autoBusy, setAutoBusy] = useState<"rule_only" | "rule_ai" | null>(null);

  const isPending = audit.audit_status === "pending_review";
  const canReview = isPending && canWrite;
  const fieldChanges = audit.payload?.field_changes || [];
  const pois = audit.payload?.poi_candidates || [];
  const provenanceEntries = Object.entries(audit.payload?.provenance || {});
  const reference = audit.payload?.reference || {};
  const referenceSections = Object.entries(reference.wikivoyage_sections || {}).filter(([, v]) => Boolean(v));

  const toggleField = (field: string, checked: boolean) => {
    setSelectedFields((prev) => (checked ? Array.from(new Set([...prev, field])) : prev.filter((x) => x !== field)));
  };
  const togglePoi = (key: string, checked: boolean) => {
    setSelectedPoiKeys((prev) => (checked ? Array.from(new Set([...prev, key])) : prev.filter((x) => x !== key)));
  };


  const runAutoAudit = async (mode: "rule_only" | "rule_ai") => {
    if (autoBusy) return;
    setAutoBusy(mode);
    try {
      const updated = (await Apis.kbAudits.autoAuditRun({
        pathParams: { id: audit.id },
        data: { mode },
      })) as unknown as KbAuditReviewItem;
      onReviewed();
      if (updated.audit_status === "pending_review") {
        onAuditUpdated?.(updated);
        toast.success(t("kbAudits.autoPreauditAppliedToast"));
      } else if (updated.audit_status === "approved") {
        toast.success(t("kbAudits.autoRunAutoApprovedToast"));
        onOpenChange(false);
      } else {
        onAuditUpdated?.(updated);
      }
    } catch (error) {
      toast.error(tError({ error }));
    } finally {
      setAutoBusy(null);
    }
  };

  const approve = async () => {
    const ok = await confirm({
      title: t("kbAudits.approveConfirmTitle"),
      description: t("kbAudits.approveConfirmDesc", {
        fields: selectedFields.length,
        pois: selectedPoiKeys.length,
      }),
    });
    if (!ok) return;
    setBusy(true);
    try {
      await Apis.kbAudits.review({
        pathParams: { id: audit.id },
        data: {
          decision: "approve",
          selected_fields: selectedFields,
          selected_poi_keys: selectedPoiKeys,
          remark: remark.trim() || undefined,
        },
      });
      toast.success(t("kbAudits.reviewSuccessApprove"));
      onReviewed();
      onOpenChange(false);
    } catch (error) {
      toast.error(tError({ error }));
    } finally {
      setBusy(false);
    }
  };

  const reject = async () => {
    if (!rejectReason.trim()) {
      toast.error(t("kbAudits.rejectReasonRequired"));
      return;
    }
    setBusy(true);
    try {
      await Apis.kbAudits.review({
        pathParams: { id: audit.id },
        data: {
          decision: "reject",
          reject_reason: rejectReason.trim(),
          remark: remark.trim() || undefined,
        },
      });
      toast.success(t("kbAudits.reviewSuccessReject"));
      onReviewed();
      onOpenChange(false);
    } catch (error) {
      toast.error(tError({ error }));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      size="xl"
      closable={!busy}
      title={`${audit.destination_name} · ${t("kbAudits.versionLabel", { version: audit.version })}`}
      description={`${audit.destination_code} · ${audit.trigger_type === "cli" ? t("kbAudits.triggerCli") : t("kbAudits.triggerManual")} · ${formatDateTime(audit.created_at)}`}
      headerExtra={kbAuditStatusBadge(audit.audit_status)}
      footer={
        canReview ? (
          <div className="flex w-full flex-wrap items-center justify-between gap-2">
            <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
              {t("common.cancel")}
            </Button>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                onClick={() => runAutoAudit("rule_only")}
                disabled={busy || !!autoBusy}
                title={t("kbAudits.autoRunRuleTip")}
              >
                <ShieldAlert className="size-3.5" />
                {autoBusy === "rule_only" ? t("kbAudits.autoRunning") : t("kbAudits.autoRunRuleBtn")}
              </Button>
              <Button
                variant="outline"
                onClick={() => runAutoAudit("rule_ai")}
                disabled={busy || !!autoBusy}
                title={t("kbAudits.autoRunAiTip")}
              >
                <Bot className="size-3.5" />
                {autoBusy === "rule_ai" ? t("kbAudits.autoRunning") : t("kbAudits.autoRunAiBtn")}
              </Button>
              <Button variant="destructive" onClick={reject} disabled={busy || !!autoBusy}>
                {t("kbAudits.rejectAction")}
              </Button>
              <Button onClick={approve} disabled={busy || !!autoBusy}>
                {t("kbAudits.approveAction")}
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex w-full items-center justify-between">
            {audit.destination_id ? (
              <Link href={`/destinations/${audit.destination_id}`} className="text-xs text-primary hover:underline">
                {t("kbAudits.gotoDestination")}
              </Link>
            ) : (
              <span />
            )}
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              {t("common.confirm")}
            </Button>
          </div>
        )
      }
    >
      <div className="space-y-5 text-sm">
        {audit.destination_id && canReview && (
          <div className="flex justify-end">
            <Link
              href={`/destinations/${audit.destination_id}`}
              className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
            >
              {t("kbAudits.gotoDestination")}
              <ExternalLink className="size-3" />
            </Link>
          </div>
        )}

        {audit.target_type === "new_destination" && (
          <div className="rounded-lg border border-sky-500/30 bg-sky-500/5 p-3 text-xs text-sky-900 dark:text-sky-200">
            <p className="font-medium">{t("kbAudits.newDestTag")} · {audit.destination_name}（{audit.destination_code}）</p>
            <p className="mt-1 leading-relaxed">{t("kbAudits.newDestDrawerTip", { code: audit.destination_code })}</p>
          </div>
        )}

        <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-xs text-amber-800 dark:text-amber-300">
          <ShieldAlert className="mt-0.5 size-4 shrink-0" />
          <span>{t("kbAudits.neverTouchVisaTip")}</span>
        </div>


        <section className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <Sparkles className="size-3.5" />
              {t("kbAudits.autoPanelSectionTitle")}
            </div>
            {canReview && (
              <div className="flex items-center gap-1.5">
                <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => runAutoAudit("rule_only")} disabled={!!autoBusy}>
                  {autoBusy === "rule_only" ? t("kbAudits.autoRunning") : t("kbAudits.autoRunRuleBtn")}
                </Button>
                <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => runAutoAudit("rule_ai")} disabled={!!autoBusy}>
                  <Bot className="mr-1 size-3" />
                  {autoBusy === "rule_ai" ? t("kbAudits.autoRunning") : t("kbAudits.autoRunAiBtn")}
                </Button>
              </div>
            )}
          </div>
          <KbAutoAuditPanel report={audit.auto_audit} />
          {!audit.auto_audit && (
            <p className="rounded-lg border border-dashed p-3 text-xs text-muted-foreground">
              {t("kbAudits.autoEmptyHint")}
            </p>
          )}
        </section>

        {(audit.payload?.errors || []).length > 0 && (
          <section className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3">
            <p className="font-medium text-amber-800 dark:text-amber-300">
              {t("kbAudits.errorsTitle", { count: audit.payload.errors.length })}
            </p>
            <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-amber-900/90 dark:text-amber-200">
              {audit.payload.errors.map((err, idx) => (
                <li key={idx}>{err}</li>
              ))}
            </ul>
          </section>
        )}

        {!isPending && (
          <section className="space-y-1.5 rounded-lg border bg-muted/30 p-3 text-xs">
            <div className="flex flex-wrap gap-x-4 gap-y-1">
              <span>
                {t("kbAudits.reviewerLabel")}：{audit.audit_by_name || "—"}
              </span>
              <span>
                {t("kbAudits.auditTimeLabel")}：{formatDateTime(audit.audit_time)}
              </span>
            </div>
            {audit.reject_reason && (
              <p className="text-destructive">
                {t("kbAudits.rejectReasonView")}：{audit.reject_reason}
              </p>
            )}
            {audit.audit_remark && (
              <p className="text-muted-foreground">
                {t("kbAudits.remarkLabel")}：{audit.audit_remark}
              </p>
            )}
            {audit.apply_result && (
              <p className="font-medium text-emerald-700 dark:text-emerald-400">
                {t("kbAudits.applyResultTitle")}：
                {t("kbAudits.applyResultText", {
                  fields: audit.apply_result.updated_fields?.length || 0,
                  created: audit.apply_result.created_attractions ?? 0,
                  skipped: audit.apply_result.skipped_attractions ?? 0,
                })}
                {audit.apply_result.created_destination_id
                  ? ` · ${t("kbAudits.applyCreatedDestText", { id: audit.apply_result.created_destination_id })}`
                  : ""}
              </p>
            )}
            {audit.review_selections && audit.audit_status === "approved" && (
              <p className="text-muted-foreground">
                {t("kbAudits.selectedResultText", {
                  fields: audit.review_selections.fields?.length || 0,
                  pois: audit.review_selections.poi_keys?.length || 0,
                })}
              </p>
            )}
          </section>
        )}

        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="font-medium">
              {t("kbAudits.fieldChangesTitle", { selected: selectedFields.length, total: fieldChanges.length })}
            </h3>
            {canReview && fieldChanges.length > 0 && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() =>
                  setSelectedFields(
                    selectedFields.length === fieldChanges.length ? [] : fieldChanges.map((c) => c.field),
                  )
                }
              >
                {t("kbAudits.selectAllFields")}
              </Button>
            )}
          </div>
          {fieldChanges.length === 0 ? (
            <p className="rounded-lg border border-dashed p-3 text-xs text-muted-foreground">
              {t("kbAudits.fieldChangesEmpty")}
            </p>
          ) : (
            <div className="space-y-2">
              {fieldChanges.map((change) => (
                <label
                  key={change.field}
                  className="flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors hover:bg-muted/20"
                >
                  <Checkbox
                    checked={selectedFields.includes(change.field)}
                    disabled={!canReview}
                    onCheckedChange={(checked) => toggleField(change.field, checked === true)}
                    className="mt-0.5"
                  />
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <p className="font-medium">{change.label}</p>
                    <div className="grid gap-2 text-xs md:grid-cols-2">
                      <div className="rounded bg-muted/40 p-2">
                        <p className="text-muted-foreground">{t("kbAudits.currentValue")}</p>
                        <p className="mt-1 break-words">{formatValue(change.current_value)}</p>
                      </div>
                      <div className="rounded border border-emerald-500/20 bg-emerald-500/5 p-2">
                        <p className="text-emerald-700 dark:text-emerald-400">{t("kbAudits.proposedValue")}</p>
                        <p className="mt-1 break-words">{formatValue(change.proposed_value)}</p>
                      </div>
                    </div>
                  </div>
                </label>
              ))}
            </div>
          )}
        </section>

        <section className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-medium">
              {t("kbAudits.poiTitle", { selected: selectedPoiKeys.length, total: pois.length })}
            </h3>
            {canReview && pois.length > 0 && (
              <div className="flex items-center gap-1">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setSelectedPoiKeys(pois.filter((p) => !p.already_exists).map((p) => p.key))}
                >
                  {t("kbAudits.poiSelectAllNew")}
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setSelectedPoiKeys([])}>
                  {t("kbAudits.poiClear")}
                </Button>
              </div>
            )}
          </div>
          {pois.length === 0 ? (
            <p className="rounded-lg border border-dashed p-3 text-xs text-muted-foreground">{t("kbAudits.poiEmpty")}</p>
          ) : (
            <div className="max-h-80 space-y-1.5 overflow-y-auto rounded-lg border p-2">
              {pois.map((p) => {
                const checked = selectedPoiKeys.includes(p.key);
                return (
                  <label
                    key={p.key}
                    className={`flex items-start gap-3 rounded-md border p-2.5 transition-colors ${
                      p.already_exists ? "bg-muted/30 opacity-75" : checked ? "border-primary/30 bg-primary/5" : "hover:bg-muted/20"
                    } ${!canReview || p.already_exists ? "" : "cursor-pointer"}`}
                  >
                    <Checkbox
                      checked={checked}
                      disabled={!canReview || p.already_exists}
                      onCheckedChange={(c) => togglePoi(p.key, c === true)}
                      className="mt-0.5"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-medium">{p.name}</span>
                        <Badge variant="outline" className="text-[10px]">
                          {p.category}
                        </Badge>
                        {p.already_exists ? (
                          <Badge variant="secondary" className="text-[10px]">
                            {t("kbAudits.poiExistsTag")}
                          </Badge>
                        ) : (
                          <Badge variant="success" className="text-[10px]">
                            {t("kbAudits.poiNewTag")}
                          </Badge>
                        )}
                      </div>
                      <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{p.summary}</p>
                      <p className="mt-1 text-[11px] text-muted-foreground/80">
                        {p.lat != null && p.lng != null ? `${p.lat.toFixed(4)}, ${p.lng.toFixed(4)}` : "无坐标"} ·{" "}
                        {p.source_type === "wikidata" ? "Wikidata" : "OSM"}
                        {p.source_url && (
                          <a
                            href={p.source_url}
                            target="_blank"
                            rel="noreferrer"
                            className="ml-2 text-primary hover:underline"
                            onClick={(e) => e.stopPropagation()}
                          >
                            来源 ↗
                          </a>
                        )}
                      </p>
                    </div>
                  </label>
                );
              })}
            </div>
          )}
        </section>

        {canReview && (
          <section className="space-y-3 rounded-lg border bg-muted/20 p-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium">{t("kbAudits.rejectReasonLabel")}</label>
              <Textarea
                rows={2}
                maxLength={500}
                placeholder={t("kbAudits.rejectReasonPlaceholder")}
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium">{t("kbAudits.remarkLabel")}</label>
              <Textarea rows={2} maxLength={1000} value={remark} onChange={(e) => setRemark(e.target.value)} />
            </div>
          </section>
        )}

        {provenanceEntries.length > 0 && (
          <section className="space-y-2">
            <h3 className="font-medium">{t("kbAudits.provenanceTitle")}</h3>
            <div className="grid gap-2 md:grid-cols-2">
              {provenanceEntries.map(([key, entry]) => (
                <div key={key} className="rounded-lg border p-2.5 text-xs">
                  <p className="font-medium">
                    {entry.source || key}{" "}
                    {entry.source_url && (
                      <a href={entry.source_url} target="_blank" rel="noreferrer" className="text-primary hover:underline">
                        ↗
                      </a>
                    )}
                  </p>
                  {entry.note && <p className="mt-1 break-words text-muted-foreground">{entry.note}</p>}
                </div>
              ))}
            </div>
          </section>
        )}

        {(referenceSections.length > 0 || reference.wikipedia_extract) && (
          <section className="space-y-2">
            <h3 className="font-medium">{t("kbAudits.referenceTitle")}</h3>
            <p className="text-xs text-muted-foreground">{t("kbAudits.referenceHint")}</p>
            {reference.wikipedia_extract && (
              <details className="rounded-lg border p-3">
                <summary className="cursor-pointer text-xs font-medium">
                  Wikipedia · {reference.wikipedia_title || "词条摘要"}
                </summary>
                <p className="mt-2 whitespace-pre-wrap text-xs text-muted-foreground">{reference.wikipedia_extract}</p>
              </details>
            )}
            {referenceSections.map(([sec, text]) => (
              <details key={sec} className="rounded-lg border p-3">
                <summary className="cursor-pointer text-xs font-medium">
                  Wikivoyage · {sec}
                  {reference.wikivoyage_source_url && (
                    <a
                      href={reference.wikivoyage_source_url}
                      target="_blank"
                      rel="noreferrer"
                      className="ml-2 text-primary hover:underline"
                      onClick={(e) => e.stopPropagation()}
                    >
                      原文 ↗
                    </a>
                  )}
                </summary>
                <p className="mt-2 whitespace-pre-wrap text-xs text-muted-foreground">{text}</p>
              </details>
            ))}
          </section>
        )}
      </div>
    </Drawer>
  );
}

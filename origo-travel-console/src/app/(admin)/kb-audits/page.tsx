"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Bot, Play, Settings2, Sparkles, Trash2, WandSparkles } from "lucide-react";
import { toast } from "sonner";
import { Apis } from "@/api";
import { useConfirm } from "@/components/confirmProvider";
import { PageHeader } from "@/components/pageHeader";
import { PageAccessNotice } from "@/components/business/pageAccessNotice";
import { useProfile } from "@/components/layout/authGuard";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Modal } from "@/components/ui/dialog";
import { Drawer } from "@/components/ui/drawer";
import {
  CustomColumn,
  DateTimeColumn,
  type Column,
} from "@/components/table/columns";
import { DataTable } from "@/components/table/dataTable";
import { Pagination } from "@/components/table/pagination";
import { SearchBar } from "@/components/table/searchBar";
import {
  KbAuditReviewDrawer,
  kbAuditStatusBadge,
  type KbAuditReviewItem,
} from "@/components/kbAudit/kbAuditReviewDrawer";
import { usePagedList } from "@/hooks/usePagedList";
import { pageAccess } from "@/lib/permissions";
import { t, tError } from "@/i18n";
import type { ListQuery, PageInfo } from "@/types/common";
import { kbAutoAuditDecisionBadge } from "@/components/kbAudit/kbAutoAuditPanel";
import type { KbAutoAuditBatchStatusDto, KbAutoAuditConfigViewDto } from "@/api/globals";

interface KbSummary {
  pending_review: number;
  approved: number;
  review_rejected: number;
  canceled: number;
  total: number;
  pending_destination_ids: string[];
}

interface SourceOption {
  key: string;
  label: string;
  description: string;
  default_enabled: boolean;
}

interface CollectJobView {
  id: string;
  status: "running" | "completed" | "failed";
  total: number;
  completed: number;
  current_target: string | null;
  logs: string[];
  audit_ids: string[];
  error: string | null;
}

interface DestinationOptionRow {
  id: string;
  code: string;
  name: string;
  enabled: boolean;
}

export default function KbAuditsPage() {
  const confirm = useConfirm();
  const profile = useProfile();
  const access = pageAccess({ role: profile.role, readResource: "destinations" });
  const canWrite = access === "write";

  const fetcher = useCallback(
    async ({ query }: { query: ListQuery }) => {
      const res = await Apis.kbAudits.list({
        params: {
          page: query.page,
          page_size: query.page_size,
          keyword: query.keyword || undefined,
          status: (query.status || undefined) as "pending_review" | "approved" | "review_rejected" | "canceled" | undefined,
          destination_id: (query.destination_id as string) || undefined,
        },
      });
      return { list: res.list as KbAuditReviewItem[], page_info: res.page_info as PageInfo };
    },
    [],
  );

  const list = usePagedList<KbAuditReviewItem>({
    fetcher,
    defaultQuery: { status: "pending_review" },
    extraQueryKeys: ["destination_id"],
  });
  const { reload, rows, page_info, query, setQuery } = list;

  const [summary, setSummary] = useState<KbSummary | null>(null);
  const [active, setActive] = useState<KbAuditReviewItem | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const loadSummary = useCallback(async () => {
    try {
      const res = await Apis.kbAudits.summary();
      setSummary(res as KbSummary);
    } catch {
      // 统计角标失败不阻塞主流程
    }
  }, []);

  useEffect(() => {
    let active = true;
    Apis.kbAudits
      .summary()
      .then((res) => {
        if (active) setSummary(res as KbSummary);
      })
      .catch(() => {
        // 忽略角标加载失败
      });
    return () => {
      active = false;
    };
  }, []);

  // 发起抓取弹窗与轮询
  const [collectOpen, setCollectOpen] = useState(false);
  const [destOptions, setDestOptions] = useState<DestinationOptionRow[]>([]);
  const [sourceOptions, setSourceOptions] = useState<SourceOption[]>([]);
  const [collectMode, setCollectMode] = useState<"existing" | "discover">("existing");
  const [discoverKeyword, setDiscoverKeyword] = useState("");
  const [discoverLimit, setDiscoverLimit] = useState(3);
  const [scopeMode, setScopeMode] = useState<"all" | "selected">("all");
  const [pickedCodes, setPickedCodes] = useState<string[]>([]);
  const [pickedSources, setPickedSources] = useState<string[]>([]);
  const [job, setJob] = useState<CollectJobView | null>(null);
  const pollTimer = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopPolling = useCallback(() => {
    if (pollTimer.current) {
      clearInterval(pollTimer.current);
      pollTimer.current = null;
    }
  }, []);

  useEffect(() => stopPolling, [stopPolling]);

  const openCollectModal = useCallback(async () => {
    setCollectOpen(true);
    try {
      const [dests, sources] = await Promise.all([
        Apis.destinations.list({ params: { page: 1, page_size: 100 } }),
        Apis.kbAudits.sourceOptions(),
      ]);
      setDestOptions(((dests as { list?: DestinationOptionRow[] }).list || []) as DestinationOptionRow[]);
      const opts = sources as SourceOption[];
      setSourceOptions(opts);
      setPickedSources(opts.filter((s) => s.default_enabled).map((s) => s.key));
    } catch (error) {
      toast.error(tError({ error }));
    }
  }, []);

  const startCollect = async () => {
    if (collectMode === "discover" && !discoverKeyword.trim()) {
      toast.error(t("kbAudits.discoverKeywordRequired"));
      return;
    }
    if (collectMode === "existing" && scopeMode === "selected" && pickedCodes.length === 0) {
      toast.error(t("kbAudits.targetSelected", { count: 0 }));
      return;
    }
    try {
      const res = await Apis.kbAudits.collect({
        data: {
          mode: collectMode,
          destination_codes: collectMode === "existing" && scopeMode === "selected" ? pickedCodes : undefined,
          keyword: collectMode === "discover" ? discoverKeyword.trim() : undefined,
          limit: collectMode === "discover" ? discoverLimit : undefined,
          sources: pickedSources,
        },
      });
      const jobId = res.job_id;
      setJob(null);
      stopPolling();
      pollTimer.current = setInterval(async () => {
        try {
          const jr = await Apis.kbAudits.collectStatus({ params: { job_id: jobId } });
          const nextJob = jr as CollectJobView;
          setJob(nextJob);
          if (nextJob.status !== "running") {
            stopPolling();
            void loadSummary();
            reload();
            if (nextJob.status === "completed") {
              toast.success(t("kbAudits.collectCompleted", { count: nextJob.audit_ids.length }));
            }
          }
        } catch {
          stopPolling();
        }
      }, 1500);
    } catch (error) {
      toast.error(tError({ error }));
    }
  };

  const showGenerated = () => {
    stopPolling();
    setCollectOpen(false);
    setQuery({ patch: { status: "pending_review", destination_id: undefined, page: 1 } });
  };


  // 自动审核配置与批量审核状态
  const [autoCfgOpen, setAutoCfgOpen] = useState(false);
  const [autoCfg, setAutoCfg] = useState<KbAutoAuditConfigViewDto | null>(null);
  const [autoCfgSaving, setAutoCfgSaving] = useState(false);

  const [autoBatchOpen, setAutoBatchOpen] = useState(false);
  const [autoBatchMode, setAutoBatchMode] = useState<"rule_only" | "rule_ai">("rule_only");
  const [autoBatchLimit, setAutoBatchLimit] = useState(30);
  const [autoBatchJob, setAutoBatchJob] = useState<KbAutoAuditBatchStatusDto | null>(null);
  const autoBatchTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const [rowAutoBusyId, setRowAutoBusyId] = useState<string | null>(null);

  const stopAutoBatchPolling = useCallback(() => {
    if (autoBatchTimer.current) {
      clearInterval(autoBatchTimer.current);
      autoBatchTimer.current = null;
    }
  }, []);

  useEffect(() => stopAutoBatchPolling, [stopAutoBatchPolling]);

  const openAutoConfig = async () => {
    setAutoCfgOpen(true);
    try {
      const cfg = await Apis.kbAudits.autoAuditConfig();
      setAutoCfg(cfg);
      setAutoBatchMode(cfg.mode === "rule_ai" ? "rule_ai" : "rule_only");
    } catch (error) {
      toast.error(tError({ error }));
    }
  };

  const saveAutoConfig = async () => {
    if (!autoCfg) return;
    setAutoCfgSaving(true);
    try {
      const saved = await Apis.kbAudits.updateAutoAuditConfig({
        data: {
          mode: autoCfg.mode,
          auto_after_collect: autoCfg.auto_after_collect,
          auto_approve_existing: autoCfg.auto_approve_existing,
          auto_approve_new_destination: autoCfg.auto_approve_new_destination,
          auto_approve_threshold: autoCfg.auto_approve_threshold,
        },
      });
      setAutoCfg(saved);
      toast.success(t("kbAudits.autoConfigSaved"));
    } catch (error) {
      toast.error(tError({ error }));
    } finally {
      setAutoCfgSaving(false);
    }
  };

  const openAutoBatchModal = async () => {
    setAutoBatchJob(null);
    setAutoBatchOpen(true);
    try {
      const cfg = await Apis.kbAudits.autoAuditConfig();
      setAutoCfg(cfg);
      setAutoBatchMode(cfg.mode === "rule_ai" ? "rule_ai" : "rule_only");
    } catch {
      // 使用默认 rule_only
    }
  };

  const startAutoBatch = async () => {
    stopAutoBatchPolling();
    try {
      const { job_id: jobId } = await Apis.kbAudits.autoAuditBatch({
        data: { mode: autoBatchMode, limit: autoBatchLimit },
      });
      autoBatchTimer.current = setInterval(async () => {
        try {
          const st = await Apis.kbAudits.autoAuditBatchStatus({ params: { job_id: jobId } });
          setAutoBatchJob(st);
          reload();
          if (st.status !== "running") {
            stopAutoBatchPolling();
            void loadSummary();
            if (st.status === "completed") {
              toast.success(
                t("kbAudits.autoBatchDoneToast", {
                  approved: st.auto_approved,
                  suggested: st.suggested,
                }),
              );
            }
          }
        } catch {
          stopAutoBatchPolling();
        }
      }, 1500);
    } catch (error) {
      toast.error(tError({ error }));
    }
  };

  const runRowAutoAudit = async (row: KbAuditReviewItem) => {
    if (rowAutoBusyId) return;
    setRowAutoBusyId(row.id);
    try {
      const updated = (await Apis.kbAudits.autoAuditRun({
        pathParams: { id: row.id },
        data: {},
      })) as unknown as KbAuditReviewItem;
      if (updated.audit_status === "approved") {
        toast.success(t("kbAudits.rowAutoApprovedToast", { name: row.destination_name }));
      } else {
        toast.info(t("kbAudits.rowAutoSuggestedToast", { name: row.destination_name }));
      }
      reload();
      void loadSummary();
    } catch (error) {
      toast.error(tError({ error }));
    } finally {
      setRowAutoBusyId(null);
    }
  };

  const removeAudit = async (row: KbAuditReviewItem) => {
    const ok = await confirm({
      title: t("common.confirm"),
      description: `${row.destination_name} v${row.version}`,
      destructive: true,
    });
    if (!ok) return;
    try {
      await Apis.kbAudits.delete({ pathParams: { id: row.id } });
      toast.success(t("common.deleted"));
      void loadSummary();
      reload();
    } catch (error) {
      toast.error(tError({ error }));
    }
  };

  const statusTabs = useMemo(
    () => [
      { value: "pending_review", label: t("kbAudits.statusPending"), count: summary?.pending_review },
      { value: "approved", label: t("kbAudits.statusApproved"), count: summary?.approved },
      { value: "review_rejected", label: t("kbAudits.statusRejected"), count: summary?.review_rejected },
      { value: "canceled", label: t("kbAudits.statusCanceled"), count: summary?.canceled },
      { value: "", label: t("kbAudits.statusAll"), count: summary?.total },
    ],
    [summary],
  );

  const columns = useMemo<Column<KbAuditReviewItem>[]>(
    () => [
      new CustomColumn<KbAuditReviewItem>({
        key: "destination",
        labelKey: "kbAudits.columns.destination",
        render: ({ row }) => (
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <p className="font-medium">{row.destination_name}</p>
              {row.target_type === "new_destination" && (
                <Badge variant="info">{t("kbAudits.newDestTag")}</Badge>
              )}
            </div>
            <p className="font-mono text-xs text-muted-foreground">
              {row.destination_code} · v{row.version}
            </p>
          </div>
        ),
      }),
      new CustomColumn<KbAuditReviewItem>({
        key: "sources",
        labelKey: "kbAudits.columns.sources",
        render: ({ row }) => (
          <div className="space-y-1">
            <Badge variant={row.trigger_type === "cli" ? "info" : "outline"}>
              {row.trigger_type === "cli" ? t("kbAudits.triggerCli") : t("kbAudits.triggerManual")}
            </Badge>
            <p className="max-w-48 truncate text-xs text-muted-foreground" title={row.sources.join(", ")}>
              {row.sources.slice(0, 4).join("、")}
              {row.sources.length > 4 ? ` 等 ${row.sources.length} 项` : ""}
            </p>
          </div>
        ),
      }),
      new CustomColumn<KbAuditReviewItem>({
        key: "changes",
        labelKey: "kbAudits.columns.changes",
        render: ({ row }) => {
          const changes = row.payload?.field_changes?.length || 0;
          const pois = row.payload?.poi_candidates || [];
          const newPois = pois.filter((p) => !p.already_exists).length;
          const errCount = row.payload?.errors?.length || 0;
          return (
            <div className="space-y-1 text-xs">
              <p>
                字段变更 <span className="font-semibold">{changes}</span> · 新增候选景点{" "}
                <span className="font-semibold">{newPois}</span>
                {pois.length > newPois ? <span className="text-muted-foreground">（{pois.length - newPois} 已存在）</span> : null}
              </p>
              {errCount > 0 && <Badge variant="warning">{errCount} 条源异常提示</Badge>}
            </div>
          );
        },
      }),
      new CustomColumn<KbAuditReviewItem>({
        key: "auditStatus",
        labelKey: "kbAudits.columns.status",
        render: ({ row }) => (
          <div className="flex flex-col items-start gap-1">
            {kbAuditStatusBadge(row.audit_status)}
            {row.auto_audit && kbAutoAuditDecisionBadge(row.auto_audit)}
          </div>
        ),
      }),
      new DateTimeColumn<KbAuditReviewItem>({
        key: "createdAt",
        labelKey: "kbAudits.columns.createdAt",
        get: (row) => row.created_at,
      }),
      new CustomColumn<KbAuditReviewItem>({
        key: "reviewInfo",
        labelKey: "kbAudits.columns.reviewInfo",
        render: ({ row }) =>
          row.audit_by_name ? (
            <div className="text-xs">
              <p>{row.audit_by_name}</p>
              {row.reject_reason && <p className="max-w-40 truncate text-destructive" title={row.reject_reason}>{row.reject_reason}</p>}
              {row.audit_status === "canceled" && row.audit_remark && (
                <p className="max-w-40 truncate text-muted-foreground">{row.audit_remark}</p>
              )}
            </div>
          ) : (
            <span className="text-xs text-muted-foreground">—</span>
          ),
      }),
      new CustomColumn<KbAuditReviewItem>({
        key: "actions",
        labelKey: "kbAudits.columns.actions",
        className: "w-48",
        render: ({ row }) => (
          <div className="flex items-center gap-1">
            <Button
              variant={row.audit_status === "pending_review" && canWrite ? "default" : "outline"}
              size="sm"
              onClick={() => {
                setActive(row);
                setDrawerOpen(true);
              }}
            >
              {row.audit_status === "pending_review" && canWrite ? t("kbAudits.reviewAction") : t("kbAudits.viewAction")}
            </Button>
            {row.audit_status === "pending_review" && canWrite && (
              <Button
                variant="outline"
                size="sm"
                disabled={rowAutoBusyId === row.id}
                title={t("kbAudits.rowAutoRunTip")}
                onClick={() => runRowAutoAudit(row)}
              >
                <Bot className="size-3.5" />
                {rowAutoBusyId === row.id ? "…" : t("kbAudits.rowAutoBtn")}
              </Button>
            )}
            {row.audit_status !== "pending_review" && profile.role === "admin" && (
              <Button variant="ghost" size="icon-sm" title={t("common.delete")} onClick={() => removeAudit(row)}>
                <Trash2 className="text-destructive" />
              </Button>
            )}
          </div>
        ),
      }),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [canWrite, profile.role, rowAutoBusyId],
  );

  const currentStatus = query.status ?? "pending_review";
  const filteredDestId = (query.destination_id as string) || "";
  const filteredDestLabel =
    destOptions.find((d) => d.id === filteredDestId)?.name ||
    rows.find((r) => r.destination_id === filteredDestId)?.destination_code ||
    filteredDestId;

  return (
    <div className="space-y-3">
      <PageHeader
        title={t("kbAudits.title")}
        subtitle={t("kbAudits.subtitle")}
        actions={
          canWrite ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" onClick={openAutoConfig}>
                <Settings2 />
                {t("kbAudits.autoConfigBtn")}
              </Button>
              <Button variant="outline" onClick={openAutoBatchModal}>
                <WandSparkles />
                {t("kbAudits.autoBatchBtn")}
              </Button>
              <Button onClick={openCollectModal}>
                <Sparkles />
                {t("kbAudits.collectAction")}
              </Button>
            </div>
          ) : undefined
        }
      />
      {access === "read" && <PageAccessNotice access={access} pageTitle={t("kbAudits.title")} />}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {statusTabs.map((tab) => {
            const activeTab = currentStatus === tab.value;
            return (
              <button
                key={tab.value || "all"}
                type="button"
                onClick={() => setQuery({ patch: { status: tab.value, page: 1 } })}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                  activeTab
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-background text-muted-foreground hover:text-foreground"
                }`}
              >
                <span>{tab.label}</span>
                {tab.count !== undefined && (
                  <span
                    className={`rounded-full px-1.5 text-[10px] ${
                      activeTab ? "bg-primary-foreground/20" : "bg-muted"
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {filteredDestId && (
        <div className="flex items-center gap-2 rounded-md border bg-muted/30 px-3 py-2 text-xs">
          <span>
            {t("kbAudits.filterDestinationLabel", { code: filteredDestLabel })}
          </span>
          <Button
            variant="ghost"
            size="sm"
            className="h-6 px-2"
            onClick={() => setQuery({ patch: { destination_id: undefined, page: 1 } })}
          >
            {t("kbAudits.clearDestinationFilter")}
          </Button>
        </div>
      )}

      <SearchBar
        placeholderKey="kbAudits.searchPlaceholder"
        value={query.keyword ?? ""}
        onSearch={({ keyword }) => setQuery({ patch: { keyword, page: 1 } })}
      />
      <DataTable
        columns={columns}
        rows={rows}
        rowKey={(row) => row.id}
        loading={list.loading}
        error={list.error}
        onRetry={reload}
      />
      <Pagination
        page_info={page_info}
        onChange={({ page, page_size }) => setQuery({ patch: { page, page_size } })}
      />

      <KbAuditReviewDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        audit={active}
        canWrite={canWrite}
        onReviewed={() => {
          reload();
          void loadSummary();
        }}
        onAuditUpdated={(next) => {
          setActive(next);
          reload();
        }}
      />

      <Modal
        open={collectOpen}
        onOpenChange={(next) => {
          if (!next) {
            stopPolling();
          }
          setCollectOpen(next);
        }}
        closable={job?.status !== "running"}
        title={t("kbAudits.collectTitle")}
        description={t("kbAudits.collectDesc")}
        className="sm:max-w-xl"
        footer={
          <div className="flex w-full items-center justify-between gap-2">
            <Button
              variant="outline"
              onClick={() => {
                stopPolling();
                setCollectOpen(false);
              }}
            >
              {t("common.close")}
            </Button>
            <div className="flex items-center gap-2">
              {job?.status === "completed" && job.audit_ids.length > 0 && (
                <Button variant="outline" onClick={showGenerated}>
                  {t("kbAudits.viewGenerated")}
                </Button>
              )}
              <Button onClick={startCollect} disabled={job?.status === "running"}>
                <Play />
                {job?.status === "running" ? t("kbAudits.collecting") : t("kbAudits.startCollect")}
              </Button>
            </div>
          </div>
        }
      >
        <div className="space-y-4 text-sm">
          <div className="space-y-2">
            <p className="font-medium">{t("kbAudits.collectModeLabel")}</p>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                variant={collectMode === "existing" ? "default" : "outline"}
                disabled={job?.status === "running"}
                onClick={() => setCollectMode("existing")}
              >
                {t("kbAudits.modeExisting")}
              </Button>
              <Button
                type="button"
                size="sm"
                variant={collectMode === "discover" ? "default" : "outline"}
                disabled={job?.status === "running"}
                onClick={() => setCollectMode("discover")}
              >
                {t("kbAudits.modeDiscover")}
              </Button>
            </div>
          </div>

          {collectMode === "discover" ? (
            <div className="space-y-3 rounded-lg border border-sky-500/30 bg-sky-500/5 p-3">
              <p className="text-xs leading-relaxed text-muted-foreground">{t("kbAudits.discoverPoolHint")}</p>
              <div className="space-y-1.5">
                <p className="font-medium">{t("kbAudits.discoverKeywordLabel")}</p>
                <Input
                  value={discoverKeyword}
                  onChange={(e) => setDiscoverKeyword(e.target.value)}
                  placeholder={t("kbAudits.discoverKeywordPlaceholder")}
                  disabled={job?.status === "running"}
                />
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium">{t("kbAudits.discoverLimitLabel")}</span>
                {[3, 5, 8].map((n) => (
                  <Button
                    key={n}
                    type="button"
                    size="sm"
                    variant={discoverLimit === n ? "default" : "outline"}
                    disabled={job?.status === "running"}
                    onClick={() => setDiscoverLimit(n)}
                  >
                    {n}
                  </Button>
                ))}
              </div>
            </div>
          ) : (
          <div className="space-y-2">
            <p className="font-medium">{t("kbAudits.targetScope")}</p>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                variant={scopeMode === "all" ? "default" : "outline"}
                disabled={job?.status === "running"}
                onClick={() => setScopeMode("all")}
              >
                {t("kbAudits.targetAll")}
              </Button>
              <Button
                type="button"
                size="sm"
                variant={scopeMode === "selected" ? "default" : "outline"}
                disabled={job?.status === "running"}
                onClick={() => setScopeMode("selected")}
              >
                {t("kbAudits.targetSelected", { count: pickedCodes.length })}
              </Button>
            </div>
            {scopeMode === "selected" && (
              <div className="max-h-40 space-y-1 overflow-y-auto rounded-lg border p-2">
                {destOptions
                  .filter((d) => d.enabled)
                  .map((d) => (
                    <label key={d.id} className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 text-xs hover:bg-muted/40">
                      <Checkbox
                        checked={pickedCodes.includes(d.code)}
                        onCheckedChange={(c) =>
                          setPickedCodes((prev) =>
                            c === true ? Array.from(new Set([...prev, d.code])) : prev.filter((x) => x !== d.code),
                          )
                        }
                      />
                      <span>{d.name}</span>
                      <span className="font-mono text-muted-foreground">{d.code}</span>
                    </label>
                  ))}
              </div>
            )}
          </div>
          )}

          <div className="space-y-2">
            <p className="font-medium">{t("kbAudits.sourcesLabel")}</p>
            <div className="space-y-1.5">
              {sourceOptions.map((s) => (
                <label key={s.key} className="flex cursor-pointer items-start gap-2 rounded-md border p-2 hover:bg-muted/20">
                  <Checkbox
                    className="mt-0.5"
                    checked={pickedSources.includes(s.key)}
                    disabled={job?.status === "running"}
                    onCheckedChange={(c) =>
                      setPickedSources((prev) =>
                        c === true ? Array.from(new Set([...prev, s.key])) : prev.filter((x) => x !== s.key),
                      )
                    }
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-medium">{s.label}</p>
                    <p className="text-[11px] text-muted-foreground">{s.description}</p>
                  </div>
                </label>
              ))}
            </div>
          </div>

          {job && (
            <div className="space-y-2 rounded-lg border bg-muted/20 p-3">
              <div className="flex items-center justify-between text-xs font-medium">
                <span>
                  {job.status === "running"
                    ? t("kbAudits.collectProgress", { completed: job.completed, total: job.total })
                    : job.status === "completed"
                      ? t("kbAudits.collectCompleted", { count: job.audit_ids.length })
                      : t("kbAudits.collectFailed")}
                </span>
                {job.current_target && <span className="text-muted-foreground">当前：{job.current_target}</span>}
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full bg-primary transition-all"
                  style={{ width: `${job.total ? Math.round((job.completed / job.total) * 100) : 0}%` }}
                />
              </div>
              <pre className="max-h-36 overflow-y-auto rounded bg-background/70 p-2 font-mono text-[11px] leading-relaxed whitespace-pre-wrap text-muted-foreground">
                {job.logs.slice(-18).join("\n")}
              </pre>
            </div>
          )}
        </div>
      </Modal>

      <Drawer
        open={autoCfgOpen}
        onOpenChange={setAutoCfgOpen}
        size="md"
        title={t("kbAudits.autoConfigTitle")}
        description={t("kbAudits.autoConfigDesc")}
        footer={
          <div className="flex w-full justify-end gap-2">
            <Button variant="outline" onClick={() => setAutoCfgOpen(false)}>{t("common.cancel")}</Button>
            <Button onClick={saveAutoConfig} disabled={autoCfgSaving || !autoCfg}>
              {autoCfgSaving ? t("kbAudits.autoSaving") : t("common.save")}
            </Button>
          </div>
        }
      >
        {autoCfg ? (
          <div className="space-y-5 text-sm">
            <section className="space-y-2">
              <p className="font-medium">{t("kbAudits.autoModeLabel")}</p>
              <div className="space-y-2">
                {([
                  { key: "rule_only", title: t("kbAudits.autoModeRule"), desc: t("kbAudits.autoModeRuleDesc") },
                  { key: "rule_ai", title: t("kbAudits.autoModeAi"), desc: t("kbAudits.autoModeAiDesc") },
                  { key: "off", title: t("kbAudits.autoModeOff"), desc: t("kbAudits.autoModeOffDesc") },
                ] as const).map((m) => (
                  <label
                    key={m.key}
                    className={`flex cursor-pointer items-start gap-2.5 rounded-lg border p-3 transition-colors ${
                      autoCfg.mode === m.key ? "border-primary bg-primary/5" : "hover:bg-muted/30"
                    }`}
                  >
                    <input
                      type="radio"
                      name="auto-mode"
                      className="mt-1"
                      checked={autoCfg.mode === m.key}
                      onChange={() => setAutoCfg({ ...autoCfg, mode: m.key })}
                    />
                    <div>
                      <p className="font-medium">{m.title}</p>
                      <p className="text-xs text-muted-foreground">{m.desc}</p>
                    </div>
                  </label>
                ))}
              </div>
            </section>

            <section className="space-y-2.5">
              <p className="font-medium">{t("kbAudits.autoRulesLabel")}</p>
              <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border p-2.5">
                <Checkbox
                  className="mt-0.5"
                  checked={autoCfg.auto_after_collect}
                  onCheckedChange={(c) => setAutoCfg({ ...autoCfg, auto_after_collect: c === true })}
                />
                <div>
                  <p className="text-xs font-medium">{t("kbAudits.autoAfterCollectLabel")}</p>
                  <p className="text-[11px] text-muted-foreground">{t("kbAudits.autoAfterCollectHint")}</p>
                </div>
              </label>
              <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border p-2.5">
                <Checkbox
                  className="mt-0.5"
                  checked={autoCfg.auto_approve_existing}
                  onCheckedChange={(c) => setAutoCfg({ ...autoCfg, auto_approve_existing: c === true })}
                />
                <div>
                  <p className="text-xs font-medium">{t("kbAudits.autoApproveExistingLabel")}</p>
                  <p className="text-[11px] text-muted-foreground">{t("kbAudits.autoApproveExistingHint")}</p>
                </div>
              </label>
              <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border p-2.5">
                <Checkbox
                  className="mt-0.5"
                  checked={autoCfg.auto_approve_new_destination}
                  onCheckedChange={(c) => setAutoCfg({ ...autoCfg, auto_approve_new_destination: c === true })}
                />
                <div>
                  <p className="text-xs font-medium">{t("kbAudits.autoApproveNewLabel")}</p>
                  <p className="text-[11px] text-muted-foreground">{t("kbAudits.autoApproveNewHint")}</p>
                </div>
              </label>

              <div className="flex items-center justify-between rounded-lg border p-2.5 text-xs">
                <div>
                  <p className="font-medium">{t("kbAudits.autoThresholdLabel")}</p>
                  <p className="text-muted-foreground">{t("kbAudits.autoThresholdHint")}</p>
                </div>
                <input
                  type="number"
                  min={0.5}
                  max={1}
                  step={0.05}
                  value={autoCfg.auto_approve_threshold}
                  onChange={(e) => {
                    const v = Math.min(1, Math.max(0.5, Number(e.target.value) || 0.85));
                    setAutoCfg({ ...autoCfg, auto_approve_threshold: v });
                  }}
                  className="h-8 w-24 rounded-md border bg-background px-2 text-right text-sm"
                />
              </div>
            </section>

            <section className={`rounded-lg border p-3 text-xs ${autoCfg.ai_configured ? "border-emerald-500/30 bg-emerald-500/5" : "border-amber-500/30 bg-amber-500/5"}`}>
              <p className="font-medium">
                {autoCfg.ai_configured ? t("kbAudits.aiReadyYes") : t("kbAudits.aiReadyNo")}
              </p>
              <p className="mt-1 text-muted-foreground">{t("kbAudits.aiReadyHint")}</p>
            </section>
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">{t("kbAudits.autoLoading")}</p>
        )}
      </Drawer>

      <Modal
        open={autoBatchOpen}
        onOpenChange={(next) => {
          if (!next && autoBatchJob?.status !== "running") stopAutoBatchPolling();
          if (!next && autoBatchJob?.status === "running") return;
          setAutoBatchOpen(next);
        }}
        closable={autoBatchJob?.status !== "running"}
        title={t("kbAudits.autoBatchTitle")}
        description={t("kbAudits.autoBatchDesc")}
        className="sm:max-w-xl"
        footer={
          <div className="flex w-full items-center justify-between gap-2">
            <Button
              variant="outline"
              onClick={() => {
                if (autoBatchJob?.status === "running") return;
                stopAutoBatchPolling();
                setAutoBatchOpen(false);
              }}
              disabled={autoBatchJob?.status === "running"}
            >
              {t("common.close")}
            </Button>
            <Button onClick={startAutoBatch} disabled={autoBatchJob?.status === "running"}>
              <Bot />
              {autoBatchJob?.status === "running" ? t("kbAudits.autoBatchRunning") : t("kbAudits.autoBatchStart")}
            </Button>
          </div>
        }
      >
        <div className="space-y-4 text-sm">
          <div className="space-y-2">
            <p className="font-medium">{t("kbAudits.autoBatchModeLabel")}</p>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant={autoBatchMode === "rule_only" ? "default" : "outline"}
                disabled={autoBatchJob?.status === "running"}
                onClick={() => setAutoBatchMode("rule_only")}
              >
                {t("kbAudits.autoRunRuleBtn")}
              </Button>
              <Button
                size="sm"
                variant={autoBatchMode === "rule_ai" ? "default" : "outline"}
                disabled={autoBatchJob?.status === "running"}
                onClick={() => setAutoBatchMode("rule_ai")}
              >
                {t("kbAudits.autoRunAiBtn")}
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">{t("kbAudits.autoBatchModeHint")}</p>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span className="font-medium">{t("kbAudits.autoBatchLimitLabel")}</span>
            {[10, 30, 50].map((n) => (
              <Button
                key={n}
                size="sm"
                variant={autoBatchLimit === n ? "default" : "outline"}
                disabled={autoBatchJob?.status === "running"}
                onClick={() => setAutoBatchLimit(n)}
              >
                {n}
              </Button>
            ))}
          </div>

          {autoBatchJob && (
            <div className="space-y-2 rounded-lg border bg-muted/20 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium">
                <span>
                  {autoBatchJob.status === "running"
                    ? t("kbAudits.autoBatchProgress", { completed: autoBatchJob.completed, total: autoBatchJob.total })
                    : t("kbAudits.autoBatchSummaryText", {
                        completed: autoBatchJob.completed,
                        approved: autoBatchJob.auto_approved,
                        suggested: autoBatchJob.suggested,
                      })}
                </span>
                {autoBatchJob.current_name && <span className="text-muted-foreground">{autoBatchJob.current_name}</span>}
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full bg-primary transition-all"
                  style={{
                    width: `${autoBatchJob.total ? Math.round((autoBatchJob.completed / autoBatchJob.total) * 100) : 0}%`,
                  }}
                />
              </div>
              <pre className="max-h-40 overflow-y-auto whitespace-pre-wrap rounded bg-background/70 p-2 font-mono text-[11px] leading-relaxed text-muted-foreground">
                {autoBatchJob.logs.slice(-20).join("\n")}
              </pre>
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}

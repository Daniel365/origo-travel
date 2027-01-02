"use client";

import { useCallback, useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Apis } from "@/api";
import { OptionSelect } from "@/components/optionSelect";
import { PageHeader } from "@/components/pageHeader";
import { PagedCrudPanel, textCol, type CrudFieldDef } from "@/components/pagedCrudPanel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Drawer } from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CustomColumn } from "@/components/table/columns";
import { DataTable } from "@/components/table/dataTable";
import { Pagination } from "@/components/table/pagination";
import { SearchBar } from "@/components/table/searchBar";
import { usePagedList } from "@/hooks/usePagedList";
import { t, tError } from "@/i18n";
import type { ListQuery } from "@/types/common";

interface Overview {
  countries: number;
  cities: number;
  dict_groups: number;
  dict_items: number;
  region_mappings: number;
  pending_unresolved: number;
  destinations: number;
  attractions: number;
  routes: number;
}

interface StatsData {
  summary: Record<string, number>;
  by_continent: Array<Record<string, string | number>>;
  by_country: Array<Record<string, string | number>>;
  by_category: Array<{ code: string; label: string; count: number }>;
  by_theme: Array<{ code: string; label: string; count: number }>;
}

interface MappingRow extends Record<string, unknown> {
  id: string;
  source_key: string;
  source_type?: string;
  target_kind: string;
  target_code: string;
  enabled: boolean;
  remark?: string;
}

interface UnresolvedRow {
  id: string;
  biz_type: string;
  raw_value: string;
  context?: string;
  hit_count: number;
  status: string;
  created_at?: string;
  updated_at?: string;
}

type TabKey = "overview" | "stats" | "mappings" | "unresolved";

export default function CodeGovernancePage() {
  const [tab, setTab] = useState<TabKey>("overview");
  const [overview, setOverview] = useState<Overview | null>(null);
  const [stats, setStats] = useState<StatsData | null>(null);
  const [statsView, setStatsView] = useState<"continent" | "country" | "category" | "theme">("continent");
  const [syncOpen, setSyncOpen] = useState(false);
  const [syncAll, setSyncAll] = useState(false);
  const [syncIso2, setSyncIso2] = useState("MY,TH,JP,KR,SG,VN,ID,PH,CN,HK,MO,TW");
  const [syncing, setSyncing] = useState(false);
  const [rescanning, setRescanning] = useState(false);
  const [seeding, setSeeding] = useState(false);

  const loadOverview = useCallback(async () => {
    try {
      setOverview((await Apis.codeGovernance.overview()) as unknown as Overview);
    } catch {
      /* ignore */
    }
  }, []);
  const loadStats = useCallback(async () => {
    try {
      setStats((await Apis.codeGovernance.stats({ params: {} })) as unknown as StatsData);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => {
      void loadOverview();
      if (tab === "stats") void loadStats();
    });
  }, [loadOverview, loadStats, tab]);

  async function runRescan() {
    setRescanning(true);
    try {
      const res = await Apis.codeGovernance.rescan({ data: {} });
      toast.success(`存量重扫完成：${JSON.stringify(res ?? {})}`);
      void loadOverview();
      void loadStats();
    } catch (err) {
      toast.error(tError({ error: err }));
    } finally {
      setRescanning(false);
    }
  }

  async function runSeed() {
    setSeeding(true);
    try {
      const res = await Apis.codeGovernance.seed();
      toast.success(`种子已补齐：${JSON.stringify(res ?? {})}`);
      void loadOverview();
    } catch (err) {
      toast.error(tError({ error: err }));
    } finally {
      setSeeding(false);
    }
  }

  async function runSyncGeoNames() {
    setSyncing(true);
    try {
      const iso2List = syncIso2.split(/[,，\s]+/).map((s) => s.trim().toUpperCase()).filter(Boolean);
      const res = await Apis.codeGovernance.syncGeoNames({
        data: {
          all: syncAll,
          include_cities: true,
          include_countries: true,
          ...(syncAll ? {} : { iso2_list: iso2List }),
        },
      });
      toast.success(`GeoNames 同步完成：${JSON.stringify(res ?? {})}`);
      setSyncOpen(false);
      void loadOverview();
    } catch (err) {
      toast.error(tError({ error: err }));
    } finally {
      setSyncing(false);
    }
  }

  const mappingFields: readonly CrudFieldDef[] = [
    { key: "source_key", label: "原始标识 / 别名", type: "text", required: true, hint: "历史 region 值（如 my-north-borneo）、旧英文大小写（如 Penang）或外部别名，忽略大小写与空格匹配" },
    { key: "source_type", label: "来源类型", type: "select", options: [{ value: "manual", label: "人工映射 (manual)" }, { value: "legacy_region", label: "历史区域码 (legacy_region)" }, { value: "alias", label: "别名 (alias)" }], defaultValue: "manual" },
    { key: "target_kind", label: "目标类型", type: "select", required: true, options: [{ value: "country", label: "国家 country" }, { value: "city", label: "城市 city" }], defaultValue: "country" },
    { key: "target_code", label: "目标标准 code", type: "text", required: true, hint: "国家填国家 code（如 malaysia），城市填城市 code（如 kuala-lumpur）" },
    { key: "enabled", label: "启用", type: "boolean", defaultValue: true },
    { key: "remark", label: "备注", type: "textarea" },
  ];

  const [resolveTarget, setResolveTarget] = useState<UnresolvedRow | null>(null);
  const [targetCode, setTargetCode] = useState("");
  const [applyRows, setApplyRows] = useState(true);
  const [createMapping, setCreateMapping] = useState(true);
  const [remark, setRemark] = useState("");
  const [resolving, setResolving] = useState(false);

  const [unresolvedResolved, setUnresolvedResolved] = useState("pending");
  const fetchUnresolved = useCallback(async ({ query }: { query: ListQuery }) => {
    return (await Apis.codeGovernance.unresolvedList({
      params: {
        page: query.page,
        page_size: query.page_size,
        keyword: query.keyword,
        ...(unresolvedResolved === "" ? {} : { resolved: unresolvedResolved === "resolved" }),
      } as never,
    })) as unknown as { list: UnresolvedRow[]; page_info: { total: number; page: number; page_size: number } };
  }, [unresolvedResolved]);
  const unresolvedList = usePagedList<UnresolvedRow>({ fetcher: fetchUnresolved, urlSync: false });
  useEffect(() => {
    unresolvedList.reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unresolvedResolved]);

  async function submitResolve() {
    if (!resolveTarget) return;
    if (!targetCode.trim()) {
      toast.error("请填写目标标准 code");
      return;
    }
    setResolving(true);
    try {
      const res = await Apis.codeGovernance.resolveUnresolved({
        pathParams: { id: resolveTarget.id },
        data: {
          target_code: targetCode.trim(),
          create_mapping: createMapping,
          apply_to_rows: applyRows,
          remark: remark.trim(),
        },
      });
      toast.success(`已归一完成：影响行数 ${JSON.stringify((res as unknown as { affected?: Record<string, number> })?.affected ?? {})}`);
      setResolveTarget(null);
      unresolvedList.reload();
      void loadOverview();
    } catch (err) {
      toast.error(tError({ error: err }));
    } finally {
      setResolving(false);
    }
  }

  const tabs: { key: TabKey; label: string }[] = [
    { key: "overview", label: "总览与运维动作" },
    { key: "stats", label: "标准编码统计（报表数据源）" },
    { key: "mappings", label: "别名 / 历史区域码映射中心" },
    { key: "unresolved", label: `未识别编码治理${overview ? ` (${overview.pending_unresolved.toLocaleString()})` : ""}` },
  ];

  const statColumns: Record<string, { key: string; label: string }[]> = {
    continent: [
      { key: "continent_code", label: "大洲 code" },
      { key: "continent_name", label: "大洲名称" },
      { key: "destinations", label: "目的地数" },
      { key: "attractions", label: "景点数" },
      { key: "routes", label: "路线数" },
      { key: "cities", label: "覆盖城市数" },
    ],
    country: [
      { key: "country_code", label: "国家 code" },
      { key: "iso2", label: "ISO2" },
      { key: "country_name", label: "国家名" },
      { key: "continent_name", label: "大洲" },
      { key: "destinations", label: "目的地" },
      { key: "attractions", label: "景点" },
      { key: "routes", label: "路线" },
      { key: "cities", label: "城市库数" },
    ],
    category: [
      { key: "code", label: "类别 code" },
      { key: "label", label: "中文 label" },
      { key: "count", label: "景点数量" },
    ],
    theme: [
      { key: "code", label: "主题 code" },
      { key: "label", label: "中文 label" },
      { key: "count", label: "路线数量" },
    ],
  };
  const statRows: Record<string, Record<string, unknown>[]> = {
    continent: (stats?.by_continent || []) as Record<string, unknown>[],
    country: (stats?.by_country || []) as Record<string, unknown>[],
    category: (stats?.by_category || []) as unknown as Record<string, unknown>[],
    theme: (stats?.by_theme || []) as unknown as Record<string, unknown>[],
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="编码治理"
        subtitle="参考源弈行字典治理：业务只认标准 code，老值经映射中心收敛；未知值统一进未识别队列，确认后自动写映射并回刷存量。"
        actions={
          <Button variant="outline" size="sm" onClick={() => { void loadOverview(); void loadStats(); unresolvedList.reload(); }}>
            <RefreshCw className="mr-1 size-3.5" />
            刷新
          </Button>
        }
      />

      <div className="flex flex-wrap gap-2 border-b pb-3">
        {tabs.map((item) => (
          <Button key={item.key} size="sm" variant={tab === item.key ? "default" : "outline"} onClick={() => setTab(item.key)}>
            {item.label}
          </Button>
        ))}
      </div>

      {tab === "overview" && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {[
              { key: "countries", label: "国家编码库", hint: "ISO2 / 大洲 / 亚区 / 别名" },
              { key: "cities", label: "城市编码库", hint: "城市 code + GeoNames ID" },
              { key: "dict_items", label: "字典项", hint: `共 ${overview?.dict_groups ?? 0} 个分组` },
              { key: "region_mappings", label: "别名映射", hint: "历史区域码与别名归一" },
              { key: "pending_unresolved", label: "待处理未知编码", hint: "需人工确认归一" },
            ].map((card) => (
              <Card key={card.key}>
                <CardHeader className="pb-1">
                  <CardTitle className="text-xs font-normal text-muted-foreground">{card.label}</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-semibold tabular-nums">{overview ? overview[card.key as keyof Overview].toLocaleString() : "—"}</div>
                  <p className="mt-1 text-xs text-muted-foreground">{card.hint}</p>
                </CardContent>
              </Card>
            ))}
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">运维与治理动作</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap gap-3">
                <Button variant="outline" onClick={() => setSyncOpen(true)}>
                  从 GeoNames 同步国家/城市库
                </Button>
                <Button variant="outline" onClick={runSeed} disabled={seeding}>
                  {seeding ? "补种子中…" : "幂等补齐字典种子与内置映射"}
                </Button>
                <Button onClick={runRescan} disabled={rescanning}>
                  {rescanning ? "重扫归一中…" : "重扫存量业务数据并归一编码"}
                </Button>
              </div>
              <ul className="list-disc space-y-1 pl-5 text-xs text-muted-foreground">
                <li>从 GeoNames 同步：支持指定国家 ISO2 列表或全球全部主权国家，自动写入标准中文名、亚区、别名（旧值不会覆盖人工修改的中文名与备注）。</li>
                <li>幂等补种子：新增字典分组/字典项，补齐常用国家城市别名（如 KL / 吉隆坡 / 马六甲 / Penang），不会覆盖你在页面上改过的启用状态与标签。</li>
                <li>重扫存量：把 destinations、attractions、routes 上的历史国家/区域码/中文名/别名统一收敛为 code，景点补齐 city_code，无法识别的值写入「未识别编码治理」。</li>
                <li>当前业务样本量：目的地 {overview?.destinations ?? 0} · 景点 {overview?.attractions ?? 0} · 路线 {overview?.routes ?? 0}。</li>
              </ul>
            </CardContent>
          </Card>
        </div>
      )}

      {tab === "stats" && (
        <Card>
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 space-y-0">
            <CardTitle className="text-base">按标准 code 聚合统计（可直接用于报表、图表与导出）</CardTitle>
            <div className="flex flex-wrap gap-2">
              {([
                { k: "continent", label: "按大洲" },
                { k: "country", label: "按国家" },
                { k: "category", label: "按景点类别" },
                { k: "theme", label: "按路线主题" },
              ] as const).map((s) => (
                <Button key={s.k} size="xs" variant={statsView === s.k ? "default" : "outline"} onClick={() => setStatsView(s.k)}>
                  {s.label}
                </Button>
              ))}
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="overflow-x-auto rounded-md border">
              <table className="w-full text-left text-sm">
                <thead className="bg-muted/50 text-xs text-muted-foreground">
                  <tr>
                    {statColumns[statsView].map((c) => (
                      <th key={c.key} className="px-3 py-2 font-medium">{c.label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {statRows[statsView].length ? (
                    statRows[statsView].slice(0, 100).map((row, idx) => (
                      <tr key={idx} className="border-t">
                        {statColumns[statsView].map((c) => (
                          <td key={c.key} className="px-3 py-2">
                            {c.key.endsWith("_code") || c.key === "code" || c.key === "iso2" ? (
                              <code className="rounded bg-muted px-1.5 py-0.5 text-xs">{String(row[c.key] || "—")}</code>
                            ) : (
                              String(row[c.key] ?? 0)
                            )}
                          </td>
                        ))}
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={statColumns[statsView].length} className="px-3 py-8 text-center text-muted-foreground">暂无统计数据</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-muted-foreground">说明：country_code 关联 geo_country.code，category 关联字典 poi_category.code，theme 关联字典 destination_category.code；label 由字典实时解析，新增语言只需扩字典列，不影响统计键。</p>
          </CardContent>
        </Card>
      )}

      {tab === "mappings" && (
        <Card>
          <CardContent className="pt-6">
            <PagedCrudPanel<MappingRow>
              createLabel="新建映射"
              fields={mappingFields}
              fetcher={({ query }) =>
                Apis.regionMappings.list({
                  params: { page: query.page, page_size: query.page_size, keyword: query.keyword } as never,
                }) as unknown as Promise<never>
              }
              create={({ body }) => Apis.regionMappings.create({ data: body as never })}
              update={({ id, body }) => Apis.regionMappings.update({ pathParams: { id }, data: body as never })}
              remove={({ id }) => Apis.regionMappings.delete({ pathParams: { id } })}
              columns={() => [
                textCol("source_key", "原始值 / 别名", { render: (r) => <span className="font-medium">{r.source_key}</span> }),
                textCol("source_type", "来源类型"),
                textCol("target_kind", "目标类型", { render: (r) => <Badge variant="outline">{r.target_kind}</Badge> }),
                textCol("target_code", "目标标准 code", { render: (r) => <code className="rounded bg-muted px-1.5 py-0.5 text-xs">{r.target_code}</code> }),
                textCol("enabled", "状态", { render: (r) => (r.enabled ? <Badge>启用</Badge> : <Badge variant="outline">停用</Badge>) }),
                textCol("remark", "备注", { className: "text-xs text-muted-foreground" }),
              ]}
            />
          </CardContent>
        </Card>
      )}

      {tab === "unresolved" && (
        <Card>
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 space-y-0">
            <CardTitle className="text-base">未识别编码队列</CardTitle>
            <div className="w-44">
              <OptionSelect
                value={unresolvedResolved}
                options={[
                  { value: "pending", label: "待处理 (pending)" },
                  { value: "resolved", label: "已解决 (resolved)" },
                  { value: "", label: "全部状态" },
                ]}
                onChange={({ value }) => setUnresolvedResolved(value)}
              />
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            <SearchBar
              placeholderKey="common.search"
              value={unresolvedList.query.keyword ?? ""}
              onSearch={({ keyword }) => unresolvedList.setQuery({ patch: { keyword, page: 1 } })}
            />
            <DataTable<UnresolvedRow>
              rowKey={(r) => r.id}
              loading={unresolvedList.loading}
              error={unresolvedList.error}
              onRetry={unresolvedList.reload}
              rows={unresolvedList.rows}
              columns={[
                new CustomColumn<UnresolvedRow>({ key: "raw", labelKey: "原始值", render: ({ row }) => <code className="rounded bg-muted px-1.5 py-0.5 text-xs">{row.raw_value}</code> }),
                new CustomColumn<UnresolvedRow>({ key: "biz", labelKey: "字段类型 (biz_type)", render: ({ row }) => <Badge variant="outline">{row.biz_type}</Badge> }),
                new CustomColumn<UnresolvedRow>({ key: "ctx", labelKey: "出现上下文", render: ({ row }) => <span className="text-xs text-muted-foreground">{row.context || "—"}</span> }),
                new CustomColumn<UnresolvedRow>({ key: "hits", labelKey: "命中次数", render: ({ row }) => row.hit_count }),
                new CustomColumn<UnresolvedRow>({
                  key: "status",
                  labelKey: "状态",
                  render: ({ row }) => (row.status === "resolved" ? <Badge>已解决</Badge> : <Badge variant="secondary">待处理</Badge>),
                }),
                new CustomColumn<UnresolvedRow>({
                  key: "action",
                  labelKey: "操作",
                  render: ({ row }) =>
                    row.status !== "resolved" ? (
                      <Button
                        size="xs"
                        variant="outline"
                        onClick={() => {
                          setResolveTarget(row);
                          setTargetCode("");
                          setRemark("");
                        }}
                      >
                        归一到标准 code
                      </Button>
                    ) : (
                      <span className="text-xs text-muted-foreground">已完成</span>
                    ),
                }),
              ]}
            />
            <Pagination
              page_info={unresolvedList.page_info}
              onChange={({ page, page_size }) => unresolvedList.setQuery({ patch: { page, page_size } })}
            />
          </CardContent>
        </Card>
      )}

      <Drawer
        open={syncOpen}
        onOpenChange={(nextOpen) => { if (!syncing || nextOpen) setSyncOpen(nextOpen); }}
        title="从 GeoNames 同步全球国家与城市"
        description="国家库用 restcountries 多语言名称 + GeoNames 洲/亚区信息，城市库下载 GeoNames 官方国家 zip 全量入库。"
        size="lg"
        closable={!syncing}
        footer={
          <>
            <Button variant="outline" onClick={() => setSyncOpen(false)} disabled={syncing}>{t("common.cancel")}</Button>
            <Button onClick={runSyncGeoNames} disabled={syncing}>{syncing ? "同步中（全量约需数分钟）…" : "开始同步"}</Button>
          </>
        }
      >
        <div className="grid gap-4">
          <div className="flex items-center gap-2">
            <Checkbox id="sync-all" checked={syncAll} onCheckedChange={(v) => setSyncAll(v === true)} />
            <Label htmlFor="sync-all">同步全部国家城市（all=true，约 1.5 万城市，拉取所有国家 zip）</Label>
          </div>
          {!syncAll && (
            <div className="grid gap-1.5">
              <Label>指定国家 ISO2 列表</Label>
              <Input value={syncIso2} onChange={(e) => setSyncIso2(e.target.value)} placeholder="MY,TH,JP" />
              <p className="text-xs text-muted-foreground">逗号分隔两字母码。重点国家已内置中文名与别名补丁。</p>
            </div>
          )}
        </div>
      </Drawer>

      <Drawer
        open={resolveTarget !== null}
        onOpenChange={(nextOpen) => { if (!nextOpen && !resolving) setResolveTarget(null); }}
        title={resolveTarget ? `归一未识别编码：${resolveTarget.raw_value}` : "归一未识别编码"}
        description={`字段类型 ${resolveTarget?.biz_type || ""} · 出现上下文 ${resolveTarget?.context || "—"}`}
        size="lg"
        closable={!resolving}
        footer={
          <>
            <Button variant="outline" onClick={() => setResolveTarget(null)} disabled={resolving}>{t("common.cancel")}</Button>
            <Button onClick={submitResolve} disabled={resolving}>{resolving ? "处理中…" : "确认归一"}</Button>
          </>
        }
      >
        <div className="grid gap-4">
          <div className="grid gap-1.5">
            <Label>目标标准 code（国家 code 或城市 code）</Label>
            <Input value={targetCode} onChange={(e) => setTargetCode(e.target.value)} placeholder="如 malaysia 或 kuala-lumpur" />
          </div>
          <div className="flex items-center gap-2">
            <Checkbox id="um-create" checked={createMapping} onCheckedChange={(v) => setCreateMapping(v === true)} />
            <Label htmlFor="um-create">自动写入别名映射（下次再出现同名自动归一）</Label>
          </div>
          <div className="flex items-center gap-2">
            <Checkbox id="um-apply" checked={applyRows} onCheckedChange={(v) => setApplyRows(v === true)} />
            <Label htmlFor="um-apply">立即回刷存量业务表中该原始值所在行</Label>
          </div>
          <div className="grid gap-1.5">
            <Label>备注</Label>
            <Input value={remark} onChange={(e) => setRemark(e.target.value)} placeholder="可选，记录确认依据" />
          </div>
        </div>
      </Drawer>
    </div>
  );
}

"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ClipboardCheck, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Apis } from "@/api";
import { useConfirm } from "@/components/confirmProvider";
import { PageHeader } from "@/components/pageHeader";
import { PageAccessNotice } from "@/components/business/pageAccessNotice";
import { useProfile } from "@/components/layout/authGuard";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  CustomColumn,
  DateTimeColumn,
  MonoColumn,
  TagsColumn,
  TextColumn,
  type Column,
} from "@/components/table/columns";
import { DataTable } from "@/components/table/dataTable";
import { Pagination } from "@/components/table/pagination";
import { SearchBar } from "@/components/table/searchBar";
import { OptionSelect } from "@/components/optionSelect";
import { usePagedList } from "@/hooks/usePagedList";
import { pageAccess } from "@/lib/permissions";
import { t, tError } from "@/i18n";
import { cn } from "@/lib/utils";
import type { ListQuery } from "@/types/common";
import type { Destination } from "@/types/destination";

export default function DestinationsPage() {
  const confirm = useConfirm();
  const profile = useProfile();
  const access = pageAccess({ role: profile.role, readResource: "destinations" });
  const canWrite = access === "write";
  const [continent, setContinent] = useState("");
  const [continents, setContinents] = useState<{ value: string; label: string }[]>([]);
  useEffect(() => {
    Apis.dictGroups
      .options({ params: { groups: "continent" } })
      .then((res) => {
        const data = res as unknown as { groups?: Record<string, { value: string; label: string }[]> };
        setContinents(data.groups?.continent || []);
      })
      .catch(() => {});
  }, []);
  const fetcher = useCallback(
    ({ query }: { query: ListQuery }) =>
      Apis.destinations.list({ params: { ...query, continent_code: continent || undefined } }),
    [continent],
  );
  const list = usePagedList<Destination>({ fetcher });
  const { reload, replaceRow, rows, page_info, query, setQuery } = list;
  const [busyId, setBusyId] = useState<string | null>(null);
  const [pendingCount, setPendingCount] = useState(0);
  const [pendingDestIds, setPendingDestIds] = useState<string[]>([]);

  useEffect(() => {
    Apis.kbAudits
      .summary()
      .then((res) => {
        setPendingCount(res.pending_review);
        setPendingDestIds(res.pending_destination_ids);
      })
      .catch(() => {
        // 待审角标获取失败不影响目的地列表
      });
  }, []);

  const toggle = useCallback(
    async ({ row, enabled }: { row: Destination; enabled: boolean }) => {
      setBusyId(row.id);
      try {
        const next = await Apis.destinations.update({
          pathParams: { id: row.id },
          data: {
            code: row.code,
            name: row.name,
            keywords: row.keywords,
            geo_rule: row.geo_rule,
            rainy_months: row.rainy_months,
            budget_base: row.budget_base,
            visa: row.visa,
            landing: row.landing,
            tips: row.tips,
            hotels: row.hotels,
            packing: row.packing,
            countdown: row.countdown,
            enabled,
          },
        });
        replaceRow({ match: (item) => item.id === row.id, next });
        let key = "destinations.toggled.off";
        if (enabled) {
          key = "destinations.toggled.on";
        }
        toast.success(t(key, { name: row.name }));
      } catch (error) {
        toast.error(tError({ error }));
      } finally {
        setBusyId(null);
      }
    },
    [replaceRow],
  );

  const remove = useCallback(
    async ({ row }: { row: Destination }) => {
      const ok = await confirm({
        title: t("destinations.deleteConfirm.title"),
        description: t("destinations.deleteConfirm.description", { name: row.name }),
        destructive: true,
      });
      if (!ok) {
        return;
      }
      try {
        await Apis.destinations.delete({ pathParams: { id: row.id } });
        toast.success(t("common.deleted"));
        if (rows.length === 1 && query.page > 1) {
          setQuery({ patch: { page: query.page - 1 } });
          return;
        }
        reload();
      } catch (error) {
        toast.error(tError({ error }));
      }
    },
    [confirm, query.page, reload, rows.length, setQuery],
  );

  const columns = useMemo<Column<Destination>[]>(
    () => [
      new MonoColumn<Destination>({ key: "code", labelKey: "destinations.columns.code", get: (row) => row.code }),
      new TextColumn<Destination>({ key: "name", labelKey: "destinations.columns.name", get: (row) => row.name }),
      new TagsColumn<Destination>({
        key: "keywords",
        labelKey: "destinations.columns.keywords",
        get: (row) => row.keywords,
      }),
      new TextColumn<Destination>({
        key: "iso2",
        labelKey: "ISO2",
        get: (row) => row.iso2 || "—",
      }),
      new TextColumn<Destination>({
        key: "continent",
        labelKey: "大洲",
        get: (row) => row.continent_name || row.continent_code || "—",
      }),
      new CustomColumn<Destination>({
        key: "enabled",
        labelKey: "destinations.columns.enabled",
        render: ({ row }) => (
          <Switch
            size="sm"
            checked={row.enabled}
            disabled={!canWrite || busyId === row.id}
            onCheckedChange={(checked) => toggle({ row, enabled: checked })}
          />
        ),
      }),
      new DateTimeColumn<Destination>({
        key: "updatedAt",
        labelKey: "destinations.columns.updatedAt",
        get: (row) => row.updated_at,
      }),
      new CustomColumn<Destination>({
        key: "actions",
        labelKey: "common.actions",
        className: "w-36",
        render: ({ row }) => (
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon-sm"
              className="relative"
              title={t("destinations.kbAuditHistoryAction")}
              render={<Link href={`/kb-audits?destination_id=${row.id}`} />}
              nativeButton={false}
            >
              <ClipboardCheck />
              {pendingDestIds.includes(row.id) && (
                <span className="absolute -right-0.5 -top-0.5 size-2 rounded-full bg-amber-500" />
              )}
            </Button>
            {canWrite && (
              <>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  title={t("common.edit")}
                  render={<Link href={`/destinations/${row.id}`} />}
                  nativeButton={false}
                >
                  <Pencil />
                </Button>
                <Button variant="ghost" size="icon-sm" title={t("common.delete")} onClick={() => remove({ row })}>
                  <Trash2 className="text-destructive" />
                </Button>
              </>
            )}
          </div>
        ),
      }),
    ],
    [busyId, canWrite, pendingDestIds, remove, toggle],
  );

  return (
    <div className="space-y-3">
      <PageHeader
        title={t("destinations.title")}
        subtitle={t("destinations.subtitle")}
        actions={
          <>
            <Link href="/kb-audits" className={cn(buttonVariants({ variant: "outline" }))}>
              <ClipboardCheck />
              {t("nav.kbAudits")}
              {pendingCount > 0 && <Badge variant="warning" className="ml-1">{pendingCount}</Badge>}
            </Link>
            {canWrite ? (
              <Link href="/destinations/new" className={cn(buttonVariants({ variant: "default" }))}>
                <Plus />
                {t("destinations.create")}
              </Link>
            ) : null}
          </>
        }
      />
      {access === "read" && <PageAccessNotice access={access} pageTitle={t("destinations.title")} />}
      <div className="flex flex-wrap items-center gap-3">
        <SearchBar
          placeholderKey="destinations.searchPlaceholder"
          value={query.keyword ?? ""}
          onSearch={({ keyword }) => setQuery({ patch: { keyword, page: 1 } })}
        />
        <OptionSelect
          value={continent || "__all__"}
          options={[{ value: "__all__", label: "全部大洲" }, ...continents]}
          onChange={({ value }) => setContinent(value === "__all__" ? "" : value)}
        />
      </div>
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
    </div>
  );
}

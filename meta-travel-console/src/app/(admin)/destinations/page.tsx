"use client";

import { useCallback, useMemo, useState } from "react";
import Link from "next/link";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Apis } from "@/api";
import { useConfirm } from "@/components/confirmProvider";
import { PageHeader } from "@/components/pageHeader";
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
import { usePagedList } from "@/hooks/usePagedList";
import { t, tError } from "@/i18n";
import { cn } from "@/lib/utils";
import type { ListQuery } from "@/types/common";
import type { Destination } from "@/types/destination";

export default function DestinationsPage() {
  const confirm = useConfirm();
  const fetcher = useCallback(({ query }: { query: ListQuery }) => Apis.destinations.list({ params: query }), []);
  const list = usePagedList<Destination>({ fetcher });
  const { reload, replaceRow, rows, pageInfo, query, setQuery } = list;
  const [busyId, setBusyId] = useState<string | null>(null);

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
            regionGroups: row.regionGroups,
            geoRule: row.geoRule,
            rainyMonths: row.rainyMonths,
            budgetBase: row.budgetBase,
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
      new TagsColumn<Destination>({
        key: "regionGroups",
        labelKey: "destinations.columns.regionGroups",
        get: (row) => row.regionGroups.map((group) => group.code),
      }),
      new CustomColumn<Destination>({
        key: "enabled",
        labelKey: "destinations.columns.enabled",
        render: ({ row }) => (
          <Switch
            size="sm"
            checked={row.enabled}
            disabled={busyId === row.id}
            onCheckedChange={(checked) => toggle({ row, enabled: checked })}
          />
        ),
      }),
      new DateTimeColumn<Destination>({
        key: "updatedAt",
        labelKey: "destinations.columns.updatedAt",
        get: (row) => row.updatedAt,
      }),
      new CustomColumn<Destination>({
        key: "actions",
        labelKey: "common.actions",
        className: "w-28",
        render: ({ row }) => (
          <div className="flex gap-1">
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
          </div>
        ),
      }),
    ],
    [busyId, remove, toggle],
  );

  return (
    <div className="space-y-3">
      <PageHeader
        title={t("destinations.title")}
        subtitle={t("destinations.subtitle")}
        actions={
          <Link href="/destinations/new" className={cn(buttonVariants({ variant: "default" }))}>
            <Plus />
            {t("destinations.create")}
          </Link>
        }
      />
      <SearchBar
        placeholderKey="destinations.searchPlaceholder"
        onSearch={({ keyword }) => setQuery({ patch: { keyword, page: 1 } })}
      />
      <DataTable columns={columns} rows={rows} rowKey={(row) => row.id} loading={list.loading} />
      <Pagination pageInfo={pageInfo} onChange={({ page }) => setQuery({ patch: { page } })} />
    </div>
  );
}

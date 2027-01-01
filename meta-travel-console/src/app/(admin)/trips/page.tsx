"use client";

import { useCallback, useMemo } from "react";
import Link from "next/link";
import { Apis } from "@/api";
import { DataTable } from "@/components/table/dataTable";
import { Pagination } from "@/components/table/pagination";
import { SearchBar } from "@/components/table/searchBar";
import { PageHeader } from "@/components/pageHeader";
import { BoolColumn, CustomColumn, DateTimeColumn, MonoColumn, NumberColumn, TextColumn, type Column } from "@/components/table/columns";
import { usePagedList } from "@/hooks/usePagedList";
import { t } from "@/i18n";
import type { ListQuery } from "@/types/common";
import type { ConsoleTrip } from "@/types/console";

export default function TripsPage() {
  const fetcher = useCallback(({ query }: { query: ListQuery }) => Apis.trips.list({ params: query }), []);
  const list = usePagedList<ConsoleTrip>({ fetcher });

  const columns = useMemo<Column<ConsoleTrip>[]>(
    () => [
      new TextColumn<ConsoleTrip>({ key: "title", labelKey: "trips.columns.title", get: (row) => row.title }),
      new TextColumn<ConsoleTrip>({ key: "userEmail", labelKey: "trips.columns.userEmail", get: (row) => row.userEmail }),
      new MonoColumn<ConsoleTrip>({
        key: "destinationCode",
        labelKey: "trips.columns.destinationCode",
        get: (row) => row.destinationCode,
      }),
      new NumberColumn<ConsoleTrip>({ key: "days", labelKey: "trips.columns.days", get: (row) => row.days }),
      new TextColumn<ConsoleTrip>({ key: "startDate", labelKey: "trips.columns.startDate", get: (row) => row.startDate }),
      new BoolColumn<ConsoleTrip>({ key: "wedding", labelKey: "trips.columns.wedding", get: (row) => row.wedding }),
      new NumberColumn<ConsoleTrip>({
        key: "totalCny",
        labelKey: "trips.columns.totalCny",
        className: "text-right",
        get: (row) => row.totalCny,
      }),
      new DateTimeColumn<ConsoleTrip>({ key: "createdAt", labelKey: "trips.columns.createdAt", get: (row) => row.createdAt }),
      new CustomColumn<ConsoleTrip>({
        key: "action",
        labelKey: "trips.columns.action",
        render: ({ row }) => (
          <Link
            href={`/trips/details/${row.id}`}
            className="whitespace-nowrap text-sm font-medium text-primary hover:underline"
          >
            {t("trips.columns.report")}
          </Link>
        ),
      }),
    ],
    [],
  );

  return (
    <div className="space-y-3">
      <PageHeader title={t("trips.title")} subtitle={t("trips.subtitle")} />
      <SearchBar
        placeholderKey="trips.searchPlaceholder"
        onSearch={({ keyword }) => list.setQuery({ patch: { keyword, page: 1 } })}
      />
      <DataTable columns={columns} rows={list.rows} rowKey={(row) => row.id} loading={list.loading} />
      <Pagination pageInfo={list.pageInfo} onChange={({ page }) => list.setQuery({ patch: { page } })} />
    </div>
  );
}

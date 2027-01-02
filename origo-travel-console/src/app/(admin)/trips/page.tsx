"use client";

import { useCallback, useMemo, useState } from "react";
import { ExternalLink } from "lucide-react";
import Link from "next/link";
import { Apis } from "@/api";
import { DataTable } from "@/components/table/dataTable";
import { Pagination } from "@/components/table/pagination";
import { SearchBar } from "@/components/table/searchBar";
import { PageHeader } from "@/components/pageHeader";
import { Button } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";
import { BoolColumn, CustomColumn, DateTimeColumn, MonoColumn, NumberColumn, TextColumn, type Column } from "@/components/table/columns";
import { TripReportBody } from "./details/[id]/tripsReportClient";
import { usePagedList } from "@/hooks/usePagedList";
import { t } from "@/i18n";
import type { ListQuery } from "@/types/common";
import type { ConsoleTrip } from "@/types/console";

export default function TripsPage() {
  const fetcher = useCallback(({ query }: { query: ListQuery }) => Apis.trips.list({ params: query }), []);
  const list = usePagedList<ConsoleTrip>({ fetcher });
  const [reportTripId, setReportTripId] = useState<string | null>(null);
  const [reportTitle, setReportTitle] = useState("");

  const columns = useMemo<Column<ConsoleTrip>[]>(
    () => [
      new TextColumn<ConsoleTrip>({ key: "title", labelKey: "trips.columns.title", get: (row) => row.title }),
      new TextColumn<ConsoleTrip>({ key: "userEmail", labelKey: "trips.columns.userEmail", get: (row) => row.user_email }),
      new MonoColumn<ConsoleTrip>({
        key: "destinationCode",
        labelKey: "trips.columns.destinationCode",
        get: (row) => row.destination_code,
      }),
      new NumberColumn<ConsoleTrip>({ key: "days", labelKey: "trips.columns.days", get: (row) => row.days }),
      new TextColumn<ConsoleTrip>({ key: "startDate", labelKey: "trips.columns.startDate", get: (row) => row.start_date }),
      new BoolColumn<ConsoleTrip>({ key: "wedding", labelKey: "trips.columns.wedding", get: (row) => row.wedding }),
      new NumberColumn<ConsoleTrip>({
        key: "totalCny",
        labelKey: "trips.columns.totalCny",
        className: "text-right",
        get: (row) => row.total_cny,
      }),
      new DateTimeColumn<ConsoleTrip>({ key: "createdAt", labelKey: "trips.columns.createdAt", get: (row) => row.created_at }),
      new CustomColumn<ConsoleTrip>({
        key: "action",
        labelKey: "trips.columns.action",
        render: ({ row }) => (
          <Button
            variant="ghost"
            size="xs"
            className="whitespace-nowrap text-primary"
            onClick={() => {
              setReportTitle(row.title);
              setReportTripId(row.id);
            }}
          >
            {t("trips.columns.report")}
          </Button>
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
        value={list.query.keyword ?? ""}
        onSearch={({ keyword }) => list.setQuery({ patch: { keyword, page: 1 } })}
      />
      <DataTable
        columns={columns}
        rows={list.rows}
        rowKey={(row) => row.id}
        loading={list.loading}
        error={list.error}
        onRetry={list.reload}
      />
      <Pagination
        page_info={list.page_info}
        onChange={({ page, page_size }) => list.setQuery({ patch: { page, page_size } })}
      />
      <Drawer
        open={reportTripId !== null}
        onOpenChange={(open) => {
          if (!open) setReportTripId(null);
        }}
        size="xl"
        title={reportTitle || t("trips.columns.report")}
        description={t("trips.report.subtitle")}
        headerExtra={
          reportTripId ? (
            <Link
              href={`/trips/details/${reportTripId}`}
              target="_blank"
              rel="noreferrer"
              title="在新窗口打开完整页"
              className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <ExternalLink className="size-4" />
            </Link>
          ) : undefined
        }
      >
        {reportTripId && (
          <TripReportBody
            key={reportTripId}
            id={reportTripId}
            embedded
            onReportLoaded={(report) => {
              if (report) setReportTitle(report.title);
            }}
          />
        )}
      </Drawer>
    </div>
  );
}

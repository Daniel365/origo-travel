"use client";

import { useCallback, useMemo } from "react";
import { toast } from "sonner";
import { Apis } from "@/api";
import type { GuestAdminItemResponseDto } from "@/api/globals";
import { PageHeader } from "@/components/pageHeader";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { CustomColumn, DateTimeColumn, TextColumn, type Column } from "@/components/table/columns";
import { DataTable } from "@/components/table/dataTable";
import { Pagination } from "@/components/table/pagination";
import { SearchBar } from "@/components/table/searchBar";
import { useProfile } from "@/components/layout/authGuard";
import { usePagedList } from "@/hooks/usePagedList";
import type { ListQuery } from "@/types/common";
import { t, tError } from "@/i18n";

type GuestAdminRow = GuestAdminItemResponseDto & {
  fingerprint_hash?: string | null;
  same_fingerprint_count?: number | null;
  first_ip?: string | null;
};

export default function GuestsAdminPage() {
  const profile = useProfile();
  const isAdmin = profile.role === "admin";
  const fetcher = useCallback(({ query }: { query: ListQuery }) =>
      Apis.guests.list({
        params: {
          page: query.page,
          pageSize: query.page_size,
          keyword: query.keyword,
          status: query.status === "active" || query.status === "disabled" || query.status === "converted" ? query.status : undefined,
        },
      }), []);
  const list = usePagedList<GuestAdminRow>({ fetcher });

  const statusOptions = [
    { value: "", label: t("guests.statusAll") },
    { value: "active", label: t("guests.statusActive") },
    { value: "disabled", label: t("guests.statusDisabled") },
    { value: "converted", label: t("guests.statusConverted") },
  ];

  const changeStatus = async (row: GuestAdminItemResponseDto) => {
    const nextStatus = row.status === "disabled" ? "active" : "disabled";
    try {
      await Apis.guests.updateStatus({
        pathParams: { id: row.id },
        data: { status: nextStatus },
      });
      toast.success(t("common.updated"));
      list.reload();
    } catch (error) {
      toast.error(tError({ error }));
    }
  };

  const columns = useMemo<Column<GuestAdminRow>[]>(() => {
    return [
      new TextColumn<GuestAdminRow>({ key: "nickname", labelKey: "guests.columns.nickname", get: (row) => row.nickname }),
      new CustomColumn<GuestAdminRow>({
        key: "deviceIdHash",
        labelKey: "guests.columns.deviceHash",
        render: ({ row }) => (
          <span className="font-mono text-xs">{(row.device_id_hash || "").slice(0, 16) || "—"}</span>
        ),
      }),
      new CustomColumn<GuestAdminRow>({
        key: "fingerprintHash",
        labelKey: "guests.columns.fingerprintHash",
        render: ({ row }) => {
          const hash = typeof row.fingerprint_hash === "string" && row.fingerprint_hash ? row.fingerprint_hash : null;
          const count = row.same_fingerprint_count ?? 0;
          return (
            <div className="flex flex-col items-start gap-1">
              {hash ? (
                <span className="font-mono text-xs" title={hash}>
                  {hash.slice(0, 8)}
                </span>
              ) : (
                <span className="text-xs text-muted-foreground">—</span>
              )}
              {count > 1 && (
                <Badge variant="warning" title={t("guests.sameFingerprintTip", { count })}>
                  {t("guests.sameFingerprintBadge", { count })}
                </Badge>
              )}
            </div>
          );
        },
      }),
      new TextColumn<GuestAdminRow>({
        key: "trialUsedCount",
        labelKey: "guests.columns.trialUsed",
        get: (row) => `${row.trial_used_count}`,
      }),
      new CustomColumn<GuestAdminRow>({
        key: "firstIp",
        labelKey: "guests.columns.firstIp",
        render: ({ row }) => <span className="font-mono text-xs">{row.first_ip || "—"}</span>,
      }),
      new CustomColumn<GuestAdminRow>({
        key: "lastIp",
        labelKey: "guests.columns.lastIp",
        render: ({ row }) => <span className="font-mono text-xs">{row.last_ip || "—"}</span>,
      }),
      new CustomColumn<GuestAdminRow>({
        key: "status",
        labelKey: "guests.columns.status",
        render: ({ row }) => {
          const variant = row.status === "active" ? "secondary" : row.status === "disabled" ? "destructive" : "outline";
          const label =
            row.status === "active"
              ? t("guests.statusActive")
              : row.status === "disabled"
                ? t("guests.statusDisabled")
                : t("guests.statusConverted");
          return <Badge variant={variant}>{label}</Badge>;
        },
      }),
      new DateTimeColumn<GuestAdminRow>({ key: "lastActiveAt", labelKey: "guests.columns.lastActiveAt", get: (row) => row.last_active_at }),
      new CustomColumn<GuestAdminRow>({
        key: "actions",
        labelKey: "guests.columns.actions",
        render: ({ row }) =>
          isAdmin && row.status !== "converted" ? (
            <Button variant="ghost" size="xs" onClick={() => void changeStatus(row)}>
              {row.status === "disabled" ? t("guests.enable") : t("guests.disable")}
            </Button>
          ) : (
            <span className="text-xs text-muted-foreground">—</span>
          ),
      }),
    ];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin]);

  return (
    <div className="space-y-3">
      <PageHeader title={t("guests.title")} subtitle={t("guests.subtitle")} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SearchBar
          placeholderKey="guests.searchPlaceholder"
          value={list.query.keyword ?? ""}
          onSearch={({ keyword }) => list.setQuery({ patch: { keyword, page: 1 } })}
        />
        <div className="flex gap-1">
          {statusOptions.map((opt) => (
            <Button
              key={opt.value || "all"}
              variant={(list.query.status || "") === opt.value ? "default" : "outline"}
              size="xs"
              onClick={() => list.setQuery({ patch: { status: opt.value || undefined, page: 1 } })}
            >
              {opt.label}
            </Button>
          ))}
        </div>
      </div>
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
    </div>
  );
}

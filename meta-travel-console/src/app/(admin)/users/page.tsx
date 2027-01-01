"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Apis } from "@/api";
import { useConfirm } from "@/components/confirmProvider";
import { OptionSelect } from "@/components/optionSelect";
import { PageHeader } from "@/components/pageHeader";
import { CustomColumn, DateTimeColumn, TextColumn, type Column } from "@/components/table/columns";
import { DataTable } from "@/components/table/dataTable";
import { Pagination } from "@/components/table/pagination";
import { SearchBar } from "@/components/table/searchBar";
import { EnumOptions, type Option } from "@/config/options";
import { usePagedList } from "@/hooks/usePagedList";
import { t, tEnum, tError } from "@/i18n";
import type { ListQuery } from "@/types/common";
import type { ConsoleUser } from "@/types/console";
import { accountStatuses, userPlans, type EnumName } from "@/types/enums";

interface InlineFieldDef {
  key: "plan" | "status";
  labelKey: string;
  enumName: EnumName;
  confirmKey: string;
  apply: (input: { user: ConsoleUser; value: string }) => Promise<ConsoleUser> | null;
}

const inlineFields: readonly InlineFieldDef[] = [
  {
    key: "plan",
    labelKey: "users.columns.plan",
    enumName: "userPlan",
    confirmKey: "users.planConfirm",
    apply: ({ user, value }) => {
      const plan = EnumOptions.pick({ list: userPlans, value });
      if (!plan) {
        return null;
      }
      return Apis.users.updatePlan({ pathParams: { id: user.id }, data: { plan } });
    },
  },
  {
    key: "status",
    labelKey: "users.columns.status",
    enumName: "accountStatus",
    confirmKey: "users.statusConfirm",
    apply: ({ user, value }) => {
      const status = EnumOptions.pick({ list: accountStatuses, value });
      if (!status) {
        return null;
      }
      return Apis.users.updateStatus({ pathParams: { id: user.id }, data: { status } });
    },
  },
];

export default function UsersPage() {
  const confirm = useConfirm();
  const fetcher = useCallback(({ query }: { query: ListQuery }) => Apis.users.list({ params: query }), []);
  const list = usePagedList<ConsoleUser>({ fetcher });
  const { replaceRow } = list;
  const [busyId, setBusyId] = useState<string | null>(null);
  const [specOptions, setSpecOptions] = useState<Option[]>([]);
  const [defaultSpecCode, setDefaultSpecCode] = useState("free");

  useEffect(() => {
    let active = true;
    Apis.membershipPlans
      .list()
      .then((plans: import("@/api/globals").ConsoleMembershipPlanViewResponseDto[]) => {
        if (active) {
          const fallback = plans.find((plan) => plan.enabled && plan.isDefault)?.code ?? "free";
          setDefaultSpecCode(fallback);
          setSpecOptions(
            plans
              .filter((plan) => plan.enabled)
              .map((plan) => ({ value: plan.code, label: `${plan.name} · ${plan.code}` })),
          );
        }
      })
      .catch(() => {
        // 规格列表加载失败时保留空选项，页面其余操作仍可用
      });
    return () => {
      active = false;
    };
  }, []);

  const change = useCallback(
    async ({ field, user, value }: { field: InlineFieldDef; user: ConsoleUser; value: string }) => {
      const ok = await confirm({
        title: t(`${field.confirmKey}.title`),
        description: t(`${field.confirmKey}.description`, {
          email: user.email,
          value: tEnum({ name: field.enumName, value }),
        }),
      });
      if (!ok) {
        return;
      }
      const request = field.apply({ user, value });
      if (!request) {
        return;
      }
      setBusyId(user.id);
      try {
        const next = await request;
        replaceRow({ match: (row) => row.id === user.id, next });
        toast.success(t("common.updated"));
      } catch (error) {
        toast.error(tError({ error }));
      } finally {
        setBusyId(null);
      }
    },
    [confirm, replaceRow],
  );

  const columns = useMemo<Column<ConsoleUser>[]>(() => {
    const base: Column<ConsoleUser>[] = [
      new TextColumn<ConsoleUser>({ key: "email", labelKey: "users.columns.email", get: (row) => row.email }),
      new TextColumn<ConsoleUser>({ key: "nickname", labelKey: "users.columns.nickname", get: (row) => row.nickname }),
    ];
    const editable = inlineFields.map(
      (field) =>
        new CustomColumn<ConsoleUser>({
          key: field.key,
          labelKey: field.labelKey,
          render: ({ row }) => (
            <OptionSelect
              value={row[field.key]}
              options={EnumOptions.of({ name: field.enumName })}
              disabled={busyId === row.id}
              onChange={({ value }) => change({ field, user: row, value })}
            />
          ),
        }),
    );
    const tail = new DateTimeColumn<ConsoleUser>({
      key: "createdAt",
      labelKey: "users.columns.createdAt",
      get: (row) => row.createdAt,
    });
    const specColumn = new CustomColumn<ConsoleUser>({
      key: "planCode",
      labelKey: "users.columns.planSpec",
      render: ({ row }) => (
        <OptionSelect
          value={row.planCode ?? (row.plan === "member" ? defaultSpecCode : "free")}
          options={specOptions}
          disabled={busyId === row.id || specOptions.length === 0}
          onChange={async ({ value }) => {
            const label = specOptions.find((option) => option.value === value)?.label ?? value;
            const ok = await confirm({
              title: t("users.planSpecConfirm.title"),
              description: t("users.planSpecConfirm.description", { email: row.email, value: label }),
            });
            if (!ok) {
              return;
            }
            setBusyId(row.id);
            try {
              const next = await Apis.users.updatePlan({ pathParams: { id: row.id }, data: { planCode: value } });
              replaceRow({ match: (item) => item.id === row.id, next });
              toast.success(t("common.updated"));
            } catch (error) {
              toast.error(tError({ error }));
            } finally {
              setBusyId(null);
            }
          }}
        />
      ),
    });
    return [...base, editable[0], specColumn, editable[1], tail];
  }, [busyId, change, confirm, defaultSpecCode, replaceRow, specOptions]);

  return (
    <div className="space-y-3">
      <PageHeader title={t("users.title")} subtitle={t("users.subtitle")} />
      <SearchBar
        placeholderKey="users.searchPlaceholder"
        onSearch={({ keyword }) => list.setQuery({ patch: { keyword, page: 1 } })}
      />
      <DataTable columns={columns} rows={list.rows} rowKey={(row) => row.id} loading={list.loading} />
      <Pagination pageInfo={list.pageInfo} onChange={({ page }) => list.setQuery({ patch: { page } })} />
    </div>
  );
}

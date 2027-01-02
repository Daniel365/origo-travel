"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Apis, alovaInstance } from "@/api";
import { handleApiResults } from "@/api/requestUtils";
import { useConfirm } from "@/components/confirmProvider";
import { OptionSelect } from "@/components/optionSelect";
import { PageHeader } from "@/components/pageHeader";
import { CustomColumn, DateTimeColumn, TextColumn, type Column } from "@/components/table/columns";
import { DataTable } from "@/components/table/dataTable";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Drawer } from "@/components/ui/drawer";
import type { AppRoleItemResponseDto } from "@/api/globals";
import { PageAccessNotice } from "@/components/business/pageAccessNotice";
import { useProfile } from "@/components/layout/authGuard";
import { Pagination } from "@/components/table/pagination";
import { SearchBar } from "@/components/table/searchBar";
import { EnumOptions, type Option } from "@/config/options";
import { usePagedList } from "@/hooks/usePagedList";
import { pageAccess } from "@/lib/permissions";
import { t, tEnum, tError } from "@/i18n";
import type { ListQuery } from "@/types/common";
import type { ConsoleUser } from "@/types/console";
import { accountStatuses, userPlans, type EnumName } from "@/types/enums";

interface UserRiskFields {
  register_ip?: string | null;
  risk_flag?: "normal" | "restricted";
}

function riskFlagOf(user: ConsoleUser): "normal" | "restricted" {
  return (user as ConsoleUser & UserRiskFields).risk_flag === "restricted" ? "restricted" : "normal";
}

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
  const profile = useProfile();
  const access = pageAccess({ role: profile.role, readResource: "users" });
  const canWrite = access === "write";
  const isAdmin = profile.role === "admin";
  const fetcher = useCallback(
    ({ query }: { query: ListQuery }) =>
      Apis.users.list({
        params: {
          page: query.page,
          page_size: query.page_size,
          keyword: query.keyword,
          status: query.status === "active" || query.status === "disabled" ? query.status : undefined,
          role_id: typeof query.role_id === "string" && query.role_id ? query.role_id : undefined,
        },
      }),
    [],
  );
  const list = usePagedList<ConsoleUser>({ fetcher, extraQueryKeys: ["role_id"] });
  const [allRoles, setAllRoles] = useState<AppRoleItemResponseDto[]>([]);
  const [roleTarget, setRoleTarget] = useState<ConsoleUser | null>(null);
  const [selectedRoleIds, setSelectedRoleIds] = useState<string[]>([]);
  const [savingRoles, setSavingRoles] = useState(false);

  useEffect(() => {
    let active = true;
    Apis.appRoles
      .list({ params: { page: 1, page_size: 100 } })
      .then((res) => {
        if (active) setAllRoles(res.list);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const roleFilterOptions = useMemo(
    () => [{ value: "", label: t("users.filterRoleAll") }, ...allRoles.filter((r) => r.code !== "GUEST").map((r) => ({ value: r.id, label: r.name }))],
    [allRoles],
  );

  const saveUserRoles = async () => {
    if (!roleTarget) return;
    setSavingRoles(true);
    try {
      const next = await Apis.users.updateRoles({
        pathParams: { id: roleTarget.id },
        data: { role_ids: selectedRoleIds },
      });
      replaceRow({ match: (row) => row.id === next.id, next });
      toast.success(t("users.rolesSaved"));
      setRoleTarget(null);
    } catch (error) {
      toast.error(tError({ error }));
    } finally {
      setSavingRoles(false);
    }
  };
  const { replaceRow } = list;
  const [busyId, setBusyId] = useState<string | null>(null);

  const changeRiskFlag = async (row: ConsoleUser) => {
    const next = riskFlagOf(row) === "restricted" ? "normal" : "restricted";
    const ok = await confirm({
      title: next === "restricted" ? t("users.riskConfirm.restrictTitle") : t("users.riskConfirm.unrestrictTitle"),
      description:
        next === "restricted"
          ? t("users.riskConfirm.restrictDescription", { email: row.email })
          : t("users.riskConfirm.unrestrictDescription", { email: row.email }),
      destructive: next === "restricted",
    });
    if (!ok) {
      return;
    }
    await handleApiResults<unknown>({
      api: () =>
        alovaInstance.Patch<unknown>(`/users/update-risk/${encodeURIComponent(row.id)}`, {
          riskFlag: next,
        }),
      successMessage: t("users.riskUpdated"),
      showLoading: (loading) => setBusyId(loading ? row.id : null),
      onSuccess: () => list.reload(),
    });
  };
  const [specOptions, setSpecOptions] = useState<Option[]>([]);
  const [defaultSpecCode, setDefaultSpecCode] = useState("free");

  useEffect(() => {
    let active = true;
    Apis.membershipPlans
      .list()
      .then((plans: import("@/api/globals").ConsoleMembershipPlanViewResponseDto[]) => {
        if (active) {
          const fallback = plans.find((plan) => plan.enabled && plan.is_default)?.code ?? "free";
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
              disabled={!canWrite || busyId === row.id}
              onChange={({ value }) => change({ field, user: row, value })}
            />
          ),
        }),
    );
    const tail = new DateTimeColumn<ConsoleUser>({
      key: "createdAt",
      labelKey: "users.columns.createdAt",
      get: (row) => row.created_at,
    });
    const specColumn = new CustomColumn<ConsoleUser>({
      key: "planCode",
      labelKey: "users.columns.planSpec",
      render: ({ row }) => (
        <OptionSelect
          value={row.plan_code ?? (row.plan === "member" ? defaultSpecCode : "free")}
          options={specOptions}
          disabled={!canWrite || busyId === row.id || specOptions.length === 0}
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
              const next = await Apis.users.updatePlan({ pathParams: { id: row.id }, data: { plan_code: value } });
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
    const rolesColumn = new CustomColumn<ConsoleUser>({
      key: "roles",
      labelKey: "users.columns.roles",
      render: ({ row }) => (
        <div className="flex flex-wrap items-center gap-1">
          {(row.roles || []).length === 0 ? (
            <span className="text-xs text-muted-foreground">—</span>
          ) : (
            (row.roles || []).map((role) => (
              <Badge key={role.id} variant="outline">
                {role.name}
              </Badge>
            ))
          )}
          {isAdmin && (
            <Button
              variant="ghost"
              size="xs"
              onClick={() => {
                setRoleTarget(row);
                setSelectedRoleIds(row.role_ids || []);
              }}
            >
              {t("users.assignRoles")}
            </Button>
          )}
        </div>
      ),
    });
    const registerIpColumn = new CustomColumn<ConsoleUser>({
      key: "registerIp",
      labelKey: "users.columns.registerIp",
      render: ({ row }) => (
        <span className="font-mono text-xs">{(row as ConsoleUser & UserRiskFields).register_ip || "—"}</span>
      ),
    });
    const riskFlagColumn = new CustomColumn<ConsoleUser>({
      key: "riskFlag",
      labelKey: "users.columns.riskFlag",
      render: ({ row }) => {
        const riskFlag = riskFlagOf(row);
        return (
          <Badge variant={riskFlag === "restricted" ? "destructive" : "success"}>
            {riskFlag === "restricted" ? t("users.riskRestricted") : t("users.riskNormal")}
          </Badge>
        );
      },
    });
    const actionsColumn = new CustomColumn<ConsoleUser>({
      key: "actions",
      labelKey: "users.columns.actions",
      render: ({ row }) => {
        const restricted = riskFlagOf(row) === "restricted";
        return (
          <Button
            variant="ghost"
            size="xs"
            disabled={!canWrite || busyId === row.id}
            className={restricted ? "" : "text-amber-700 dark:text-amber-400"}
            onClick={() => void changeRiskFlag(row)}
          >
            {restricted ? t("users.unrestrictGeneration") : t("users.restrictGeneration")}
          </Button>
        );
      },
    });
    return [...base, rolesColumn, editable[0], specColumn, editable[1], registerIpColumn, riskFlagColumn, tail, actionsColumn];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busyId, canWrite, change, confirm, defaultSpecCode, isAdmin, replaceRow, specOptions]);

  return (
    <div className="space-y-3">
      <PageHeader title={t("users.title")} subtitle={t("users.subtitle")} />
      {access === "read" && <PageAccessNotice access={access} pageTitle={t("users.title")} />}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SearchBar
          placeholderKey="users.searchPlaceholder"
          value={list.query.keyword ?? ""}
          onSearch={({ keyword }) => list.setQuery({ patch: { keyword, page: 1 } })}
        />
        <div className="w-48">
          <OptionSelect
            value={String(list.query.role_id ?? "")}
            options={roleFilterOptions}
            onChange={({ value }) => list.setQuery({ patch: { role_id: value || undefined, page: 1 } })}
          />
        </div>
      </div>
      <p className="text-xs text-muted-foreground">{t("users.rolesColumnNote")}</p>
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
        open={Boolean(roleTarget)}
        onOpenChange={(open) => {
          if (!open) setRoleTarget(null);
        }}
        title={t("users.rolesTitle", { name: roleTarget?.nickname || roleTarget?.email || "" })}
        description={t("users.rolesHint")}
        size="sm"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setRoleTarget(null)} disabled={savingRoles}>
              {t("common.cancel")}
            </Button>
            <Button onClick={() => void saveUserRoles()} disabled={savingRoles}>
              {t("common.save")}
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
          {allRoles
            .filter((role) => role.code !== "GUEST" && role.status === "active")
            .map((role) => {
              const checked = selectedRoleIds.includes(role.id);
              return (
                <label key={role.id} className="flex cursor-pointer items-start gap-3 rounded-md border p-3">
                  <Checkbox
                    checked={checked}
                    onCheckedChange={(next) =>
                      setSelectedRoleIds((prev) =>
                        next ? [...prev, role.id] : prev.filter((id) => id !== role.id),
                      )
                    }
                  />
                  <div className="space-y-0.5">
                    <div className="text-sm font-medium">
                      {role.name} <span className="font-mono text-xs text-muted-foreground">{role.code}</span>
                    </div>
                    {role.description && <div className="text-xs text-muted-foreground">{role.description}</div>}
                  </div>
                </label>
              );
            })}
        </div>
      </Drawer>
    </div>
  );
}

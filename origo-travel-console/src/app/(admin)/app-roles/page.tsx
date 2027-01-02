"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Apis, alovaInstance } from "@/api";
import { handleApiResults } from "@/api/requestUtils";
import type { AppRoleItemResponseDto } from "@/api/globals";
import { useConfirm } from "@/components/confirmProvider";
import { PageHeader } from "@/components/pageHeader";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Drawer } from "@/components/ui/drawer";
import { OptionSelect } from "@/components/optionSelect";
import { CustomColumn, DateTimeColumn, TextColumn, type Column } from "@/components/table/columns";
import { DataTable } from "@/components/table/dataTable";
import { Pagination } from "@/components/table/pagination";
import { SearchBar } from "@/components/table/searchBar";
import { useProfile } from "@/components/layout/authGuard";
import { usePagedList } from "@/hooks/usePagedList";
import type { ListQuery } from "@/types/common";
import { t, tError } from "@/i18n";

interface PermissionOption {
  code: string;
  label: string;
  group: string;
}

const FALLBACK_PERMISSION_OPTIONS: PermissionOption[] = [
  { code: "content:read", label: "浏览公开内容", group: "内容与行程" },
  { code: "trip:generate", label: "生成行程（入口权限，配额另算）", group: "内容与行程" },
  { code: "trip:read-own", label: "查看自己的行程", group: "内容与行程" },
  { code: "trip:manage", label: "管理自己的行程（优化/清单/删除）", group: "内容与行程" },
  { code: "circle:write", label: "社区发帖", group: "社区互动" },
  { code: "circle:comment", label: "社区评论", group: "社区互动" },
  { code: "circle:interact", label: "点赞 / 收藏", group: "社区互动" },
  { code: "circle:upload", label: "发帖上传图片", group: "社区互动" },
  { code: "member:purchase", label: "购买会员", group: "会员权益" },
];

interface RoleFormState {
  id?: string;
  code: string;
  type: "normal" | "guest";
  name: string;
  description: string;
  permissions: string[];
  status: "active" | "disabled";
  built_in: boolean;
}

export default function AppRolesPage() {
  const confirm = useConfirm();
  const profile = useProfile();
  const isAdmin = profile.role === "admin";
  const fetcher = useCallback(
    ({ query }: { query: ListQuery }) =>
      Apis.appRoles.list({
        params: {
          page: query.page,
          pageSize: query.page_size,
          keyword: query.keyword,
          status: query.status === "active" || query.status === "disabled" ? query.status : undefined,
        },
      }),
    [],
  );
  const list = usePagedList<AppRoleItemResponseDto>({ fetcher });

  const [editor, setEditor] = useState<RoleFormState | null>(null);
  const [saving, setSaving] = useState(false);
  const [permissionOptions, setPermissionOptions] = useState<PermissionOption[]>(FALLBACK_PERMISSION_OPTIONS);

  useEffect(() => {
    let active = true;
    void handleApiResults<PermissionOption[]>({
      api: () => alovaInstance.Get<PermissionOption[]>("/app-roles/permission-options"),
      showErrorToast: false,
    }).then((result) => {
      if (!active || !result.success || !Array.isArray(result.data) || result.data.length === 0) {
        return;
      }
      const normalized: PermissionOption[] = [];
      const seen = new Set<string>();
      for (const item of result.data) {
        if (!item || typeof item.code !== "string" || !item.code || seen.has(item.code)) {
          continue;
        }
        seen.add(item.code);
        normalized.push({
          code: item.code,
          label: typeof item.label === "string" && item.label ? item.label : item.code,
          group: typeof item.group === "string" && item.group ? item.group : t("appRoles.otherPermissionGroup"),
        });
      }
      if (normalized.length > 0) {
        setPermissionOptions(normalized);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const permissionGroups = useMemo(() => {
    const groups = new Map<string, PermissionOption[]>();
    for (const option of permissionOptions) {
      const bucket = groups.get(option.group);
      if (bucket) {
        bucket.push(option);
      } else {
        groups.set(option.group, [option]);
      }
    }
    return Array.from(groups.entries());
  }, [permissionOptions]);

  const openCreate = () => {
    setEditor({
      code: "",
      type: "normal",
      name: "",
      description: "",
      permissions: [],
      status: "active",
      built_in: false,
    });
  };

  const openEdit = (row: AppRoleItemResponseDto) => {
    setEditor({
      id: row.id,
      code: row.code,
      type: row.type === "guest" ? "guest" : "normal",
      name: row.name,
      description: row.description ?? "",
      permissions: Array.from(new Set(row.permissions || [])),
      status: row.status === "disabled" ? "disabled" : "active",
      built_in: row.built_in,
    });
  };

  const togglePermission = (code: string, checked: boolean) => {
    setEditor((prev) => {
      if (!prev) return prev;
      const next = checked
        ? Array.from(new Set([...prev.permissions, code]))
        : prev.permissions.filter((item) => item !== code);
      return { ...prev, permissions: next };
    });
  };

  const togglePermissionGroup = (codes: string[], checked: boolean) => {
    setEditor((prev) => {
      if (!prev) return prev;
      const next = checked
        ? Array.from(new Set([...prev.permissions, ...codes]))
        : prev.permissions.filter((item) => !codes.includes(item));
      return { ...prev, permissions: next };
    });
  };

  const save = async () => {
    if (!editor) return;
    if (!editor.name.trim()) {
      toast.error(t("appRoles.nameRequired"));
      return;
    }
    if (!editor.id && !/^[A-Z][A-Z0-9_]{1,31}$/.test(editor.code.trim())) {
      toast.error(t("appRoles.codeInvalid"));
      return;
    }
    setSaving(true);
    try {
      const permissions = Array.from(new Set(editor.permissions));
      if (editor.id) {
        await Apis.appRoles.update({
          pathParams: { id: editor.id },
          data: {
            name: editor.name.trim(),
            description: editor.description.trim() || undefined,
            permissions,
            ...(editor.built_in ? {} : { status: editor.status }),
          },
        });
      } else {
        await Apis.appRoles.create({
          data: { code: editor.code.trim(), name: editor.name.trim(), description: editor.description.trim() || undefined, permissions },
        });
      }
      toast.success(t("common.updated"));
      setEditor(null);
      list.reload();
    } catch (error) {
      toast.error(tError({ error }));
    } finally {
      setSaving(false);
    }
  };

  const remove = async (row: AppRoleItemResponseDto) => {
    const ok = await confirm({
      title: t("appRoles.deleteTitle"),
      description: t("appRoles.deleteConfirm", { name: row.name, count: row.user_count }),
    });
    if (!ok) return;
    try {
      await Apis.appRoles.delete({ pathParams: { id: row.id } });
      toast.success(t("common.deleted"));
      list.reload();
    } catch (error) {
      toast.error(tError({ error }));
    }
  };

  const columns = useMemo<Column<AppRoleItemResponseDto>[]>(() => {
    const codeCol = new CustomColumn<AppRoleItemResponseDto>({
      key: "code",
      labelKey: "appRoles.columns.code",
      render: ({ row }) => (
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs font-medium">{row.code}</span>
          {row.built_in && <Badge variant="secondary">{t("appRoles.builtIn")}</Badge>}
          {row.code === "GUEST" && <Badge variant="outline">{t("appRoles.guestOnlyBadge")}</Badge>}
        </div>
      ),
    });
    const permCol = new CustomColumn<AppRoleItemResponseDto>({
      key: "permissions",
      labelKey: "appRoles.columns.permissions",
      render: ({ row }) => (
        <div className="flex max-w-[320px] flex-wrap gap-1">
          {(row.permissions || []).length === 0 ? (
            <span className="text-xs text-muted-foreground">—</span>
          ) : (
            (row.permissions || []).slice(0, 6).map((perm) => (
              <Badge key={perm} variant="outline" className="font-mono text-[11px]">
                {perm}
              </Badge>
            ))
          )}
          {(row.permissions || []).length > 6 && (
            <Badge variant="outline">+{(row.permissions || []).length - 6}</Badge>
          )}
        </div>
      ),
    });
    const actionCol = new CustomColumn<AppRoleItemResponseDto>({
      key: "actions",
      labelKey: "appRoles.columns.actions",
      render: ({ row }) => (
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="xs" onClick={() => openEdit(row)}>
            {t("common.edit")}
          </Button>
          {isAdmin && !row.built_in && (
            <Button variant="ghost" size="xs" className="text-destructive" onClick={() => void remove(row)}>
              {t("common.delete")}
            </Button>
          )}
        </div>
      ),
    });
    return [
      codeCol,
      new TextColumn<AppRoleItemResponseDto>({ key: "name", labelKey: "appRoles.columns.name", get: (row) => row.name }),
      new CustomColumn<AppRoleItemResponseDto>({
        key: "status",
        labelKey: "appRoles.columns.status",
        render: ({ row }) => (
          <Badge variant={row.status === "active" ? "secondary" : "outline"}>
            {row.status === "active" ? t("appRoles.statusActive") : t("appRoles.statusDisabled")}
          </Badge>
        ),
      }),
      permCol,
      new TextColumn<AppRoleItemResponseDto>({ key: "userCount", labelKey: "appRoles.columns.userCount", get: (row) => String(row.user_count) }),
      new DateTimeColumn<AppRoleItemResponseDto>({ key: "updatedAt", labelKey: "appRoles.columns.updatedAt", get: (row) => row.updated_at }),
      actionCol,
    ];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin]);

  return (
    <div className="space-y-3">
      <PageHeader
        title={t("appRoles.title")}
        subtitle={t("appRoles.subtitle")}
        actions={isAdmin ? <Button onClick={openCreate}>{t("appRoles.create")}</Button> : undefined}
      />
      <SearchBar
        placeholderKey="appRoles.searchPlaceholder"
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
        open={Boolean(editor)}
        onOpenChange={(open) => {
          if (!open) setEditor(null);
        }}
        title={editor?.id ? t("appRoles.editTitle", { name: editor.name }) : t("appRoles.createTitle")}
        size="md"
        footer={
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setEditor(null)} disabled={saving}>
              {t("common.cancel")}
            </Button>
            <Button type="button" onClick={() => void save()} disabled={saving}>
              {t("common.save")}
            </Button>
          </div>
        }
      >
        {editor && (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>{t("appRoles.columns.code")}</Label>
                <Input
                  value={editor.code}
                  disabled={Boolean(editor.id) || editor.built_in}
                  placeholder="TRAVEL_PARTNER"
                  onChange={(e) => setEditor({ ...editor, code: e.target.value.toUpperCase() })}
                />
              </div>
              <div className="space-y-2">
                <Label>{t("appRoles.typeLabel")}</Label>
                <Input
                  value={editor.type === "guest" ? t("appRoles.typeGuest") : t("appRoles.typeNormal")}
                  disabled
                  readOnly
                />
              </div>
            </div>
            <p className="text-xs text-muted-foreground">{t("appRoles.codeHint")}</p>
            <div className="space-y-2">
              <Label>{t("appRoles.columns.name")}</Label>
              <Input value={editor.name} onChange={(e) => setEditor({ ...editor, name: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>{t("appRoles.descriptionLabel")}</Label>
              <Input value={editor.description} onChange={(e) => setEditor({ ...editor, description: e.target.value })} />
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <Label>{t("appRoles.columns.permissions")}</Label>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-muted-foreground">
                    {t("appRoles.permissionsSelected", { count: editor.permissions.length })}
                  </span>
                  {editor.permissions.length > 0 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      onClick={() => setEditor({ ...editor, permissions: [] })}
                    >
                      {t("appRoles.permissionsClear")}
                    </Button>
                  )}
                </div>
              </div>
              <div className="space-y-2.5">
                {permissionGroups.map(([group, options]) => {
                  const codes = options.map((option) => option.code);
                  const selectedInGroup = codes.filter((code) => editor.permissions.includes(code)).length;
                  const allSelected = selectedInGroup === codes.length && codes.length > 0;
                  return (
                    <div key={group} className="space-y-2 rounded-md border p-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-medium">{group}</span>
                          <span className="text-[11px] text-muted-foreground">
                            {selectedInGroup}/{codes.length}
                          </span>
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="xs"
                          onClick={() => togglePermissionGroup(codes, !allSelected)}
                        >
                          {allSelected ? t("appRoles.permissionsClear") : t("appRoles.permissionsSelectAll")}
                        </Button>
                      </div>
                      <div className="grid gap-1.5 sm:grid-cols-2">
                        {options.map((option) => {
                          const checked = editor.permissions.includes(option.code);
                          return (
                            <label
                              key={option.code}
                              className={`flex cursor-pointer items-start gap-2 rounded-md border p-2 transition-colors ${
                                checked ? "border-primary/40 bg-primary/5" : "border-transparent hover:bg-muted/50"
                              }`}
                            >
                              <Checkbox
                                className="mt-0.5"
                                checked={checked}
                                onCheckedChange={(next) => togglePermission(option.code, Boolean(next))}
                              />
                              <div className="min-w-0 space-y-0.5">
                                <div className="text-xs font-medium leading-snug">{option.label}</div>
                                <div className="break-all font-mono text-[11px] text-muted-foreground">{option.code}</div>
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
                {(() => {
                  const catalogCodes = new Set(permissionOptions.map((option) => option.code));
                  const extras = editor.permissions.filter((code) => !catalogCodes.has(code));
                  if (extras.length === 0) return null;
                  return (
                    <div className="space-y-2 rounded-md border border-dashed p-3">
                      <span className="text-xs font-medium">{t("appRoles.otherPermissionGroup")}</span>
                      <div className="flex flex-wrap gap-1.5">
                        {extras.map((code) => (
                          <Badge
                            key={code}
                            variant="secondary"
                            className="cursor-pointer font-mono text-[11px]"
                            title={t("appRoles.permissionsRemoveExtra")}
                            onClick={() => togglePermission(code, false)}
                          >
                            {code} ×
                          </Badge>
                        ))}
                      </div>
                    </div>
                  );
                })()}
              </div>
              <p className="text-xs text-muted-foreground">{t("appRoles.permissionsHint")}</p>
            </div>
            {editor.id && !editor.built_in && (
              <div className="space-y-2">
                <Label>{t("appRoles.columns.status")}</Label>
                <OptionSelect
                  value={editor.status}
                  options={[
                    { value: "active", label: t("appRoles.statusActive") },
                    { value: "disabled", label: t("appRoles.statusDisabled") },
                  ]}
                  onChange={({ value }) => setEditor({ ...editor, status: value === "disabled" ? "disabled" : "active" })}
                />
              </div>
            )}
            {editor.built_in && <p className="text-xs text-muted-foreground">{t("appRoles.builtInProtectedTip")}</p>}
            {editor.code === "GUEST" && <p className="text-xs text-amber-600">{t("appRoles.guestProtectedTip")}</p>}
          </div>
        )}
      </Drawer>
    </div>
  );
}

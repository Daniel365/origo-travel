"use client";

import { useCallback, useMemo, useState } from "react";
import { toast } from "sonner";
import { Apis } from "@/api";
import { useConfirm } from "@/components/confirmProvider";
import { OptionSelect } from "@/components/optionSelect";
import { PageHeader } from "@/components/pageHeader";
import { PageAccessNotice } from "@/components/business/pageAccessNotice";
import { Button } from "@/components/ui/button";
import { CustomColumn, DateTimeColumn, TextColumn, type Column } from "@/components/table/columns";
import { DataTable } from "@/components/table/dataTable";
import { Modal } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";
import { Pagination } from "@/components/table/pagination";
import { SearchBar } from "@/components/table/searchBar";
import { EnumOptions } from "@/config/options";
import { useProfile } from "@/components/layout/authGuard";
import { usePagedList } from "@/hooks/usePagedList";
import { pageAccess } from "@/lib/permissions";
import { t, tEnum, tError } from "@/i18n";
import type { ListQuery } from "@/types/common";
import type { SystemUser, SystemUserInput, SystemUserUpdate } from "@/types/console";
import { accountStatuses, consoleRoles, type AccountStatus, type ConsoleRole } from "@/types/enums";

interface EditorState {
  id: string | null;
  username: string;
  email: string;
  password: string;
  role: ConsoleRole;
}

const USERNAME_PATTERN = /^[a-zA-Z0-9_]{3,32}$/;

export default function SystemUsersPage() {
  const confirm = useConfirm();
  const profile = useProfile();
  const access = pageAccess({ role: profile.role, readResource: "system-users" });
  const isAdmin = access === "write";
  const fetcher = useCallback(({ query }: { query: ListQuery }) => Apis.systemUsers.list({ params: query }), []);
  const list = usePagedList<SystemUser>({ fetcher, enabled: access !== "denied" });
  const { replaceRow, removeRow, reload } = list;
  const [busyId, setBusyId] = useState<string | null>(null);
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  function openCreate() {
    setFormError(null);
    setEditor({ id: null, username: "", email: "", password: "", role: "operator" });
  }

  function openEdit(row: SystemUser) {
    setFormError(null);
    setEditor({ id: row.id, username: row.username, email: row.email ?? "", password: "", role: row.role as ConsoleRole });
  }

  async function submitEditor() {
    if (!editor) {
      return;
    }
    if (!USERNAME_PATTERN.test(editor.username)) {
      setFormError(t("systemUsers.validation.usernamePattern"));
      return;
    }
    if (!editor.id && editor.password.length < 8) {
      setFormError(t("systemUsers.validation.passwordMin"));
      return;
    }
    if (editor.id && editor.password && editor.password.length < 8) {
      setFormError(t("systemUsers.validation.passwordMin"));
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      if (editor.id) {
        const body: SystemUserUpdate = {
          username: editor.username,
          role: editor.role,
          ...(editor.email.trim() ? { email: editor.email.trim() } : {}),
          ...(editor.password ? { password: editor.password } : {}),
        };
        const next = await Apis.systemUsers.update({ pathParams: { id: editor.id }, data: body });
        replaceRow({ match: (row) => row.id === next.id, next });
        toast.success(t("systemUsers.updated"));
      } else {
        const body: SystemUserInput = {
          username: editor.username,
          password: editor.password,
          role: editor.role,
          ...(editor.email.trim() ? { email: editor.email.trim() } : {}),
        };
        await Apis.systemUsers.create({ data: body });
        toast.success(t("systemUsers.created"));
        await reload();
      }
      setEditor(null);
    } catch (error) {
      setFormError(tError({ error }));
    } finally {
      setSaving(false);
    }
  }

  const changeStatus = useCallback(
    async ({ row, status }: { row: SystemUser; status: string }) => {
    const nextStatus = accountStatuses.find((item) => item === status);
    if (!nextStatus) {
      return;
    }
    const ok = await confirm({
      title: t("systemUsers.statusConfirm.title"),
      description: t("systemUsers.statusConfirm.description", {
        username: row.username,
        value: tEnum({ name: "accountStatus", value: nextStatus }),
      }),
    });
    if (!ok) {
      return;
    }
    setBusyId(row.id);
    try {
      const next = await Apis.systemUsers.update({ pathParams: { id: row.id }, data: { status: nextStatus as AccountStatus } });
      replaceRow({ match: (item) => item.id === next.id, next });
      toast.success(t("common.updated"));
    } catch (error) {
      toast.error(tError({ error }));
    } finally {
      setBusyId(null);
    }
    },
    [confirm, replaceRow],
  );

  const remove = useCallback(
    async (row: SystemUser) => {
    const ok = await confirm({
      title: t("systemUsers.deleteConfirm.title"),
      description: t("systemUsers.deleteConfirm.description", { username: row.username }),
    });
    if (!ok) {
      return;
    }
    setBusyId(row.id);
    try {
      await Apis.systemUsers.delete({ pathParams: { id: row.id } });
      removeRow({ match: (item) => item.id === row.id });
      toast.success(t("systemUsers.deleted"));
    } catch (error) {
      toast.error(tError({ error }));
    } finally {
      setBusyId(null);
    }
    },
    [confirm, removeRow],
  );

  const columns = useMemo<Column<SystemUser>[]>(
    () => [
      new TextColumn<SystemUser>({ key: "username", labelKey: "systemUsers.columns.username", get: (row) => row.username }),
      new CustomColumn<SystemUser>({
        key: "email",
        labelKey: "systemUsers.columns.email",
        render: ({ row }) =>
          row.email ? (
            <span>{row.email}</span>
          ) : (
            <span className="text-xs text-muted-foreground">{t("auth.emailUnbound")}</span>
          ),
      }),
      new CustomColumn<SystemUser>({
        key: "role",
        labelKey: "systemUsers.columns.role",
        render: ({ row }) => (
          <OptionSelect
            value={row.role}
            options={EnumOptions.of({ name: "consoleRole" })}
            disabled={!isAdmin || busyId === row.id || row.id === profile.id}
            onChange={async ({ value }) => {
              const role = consoleRoles.find((item) => item === value);
              if (!role) {
                return;
              }
              setBusyId(row.id);
              try {
                const next = await Apis.systemUsers.update({ pathParams: { id: row.id }, data: { role } });
                replaceRow({ match: (item) => item.id === next.id, next });
                toast.success(t("common.updated"));
              } catch (error) {
                toast.error(tError({ error }));
              } finally {
                setBusyId(null);
              }
            }}
          />
        ),
      }),
      new CustomColumn<SystemUser>({
        key: "status",
        labelKey: "systemUsers.columns.status",
        render: ({ row }) => (
          <OptionSelect
            value={row.status}
            options={EnumOptions.of({ name: "accountStatus" })}
            disabled={!isAdmin || busyId === row.id || row.id === profile.id}
            onChange={({ value }) => void changeStatus({ row, status: value })}
          />
        ),
      }),
      new DateTimeColumn<SystemUser>({
        key: "createdAt",
        labelKey: "systemUsers.columns.createdAt",
        get: (row) => row.created_at,
      }),
      new CustomColumn<SystemUser>({
        key: "actions",
        labelKey: "common.actions",
        render: ({ row }) => (
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="xs" disabled={!isAdmin} onClick={() => openEdit(row)}>
              {t("common.edit")}
            </Button>
            <Button
              variant="ghost"
              size="xs"
              className="text-destructive"
              disabled={!isAdmin || busyId === row.id || row.id === profile.id}
              onClick={() => void remove(row)}
            >
              {t("common.delete")}
            </Button>
          </div>
        ),
      }),
    ],
    [busyId, changeStatus, isAdmin, profile.id, remove, replaceRow],
  );

  if (access === "denied") {
    return (
      <div className="space-y-3">
        <PageHeader title={t("systemUsers.title")} subtitle={t("systemUsers.subtitle")} />
        <PageAccessNotice
          access={access}
          pageTitle={t("systemUsers.title")}
          requirement={tEnum({ name: "consoleRole", value: "admin" })}
        />
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <PageHeader
        title={t("systemUsers.title")}
        subtitle={t("systemUsers.subtitle")}
        actions={
          isAdmin ? (
            <Button size="sm" onClick={openCreate}>
              {t("systemUsers.create")}
            </Button>
          ) : null
        }
      />
      <SearchBar
        placeholderKey="systemUsers.searchPlaceholder"
        value={list.query.keyword ?? ""}
        onSearch={({ keyword }) => list.setQuery({ patch: { keyword, page: 1 } })}
      />
      <DataTable
        columns={columns}
        rows={list.rows}
        rowKey={(row) => row.id}
        loading={list.loading}
        error={list.error}
        onRetry={reload}
      />
      <Pagination
        page_info={list.page_info}
        onChange={({ page, page_size }) => list.setQuery({ patch: { page, page_size } })}
      />

      <Modal
        open={editor !== null}
        onOpenChange={(open) => {
          if (!open) {
            setEditor(null);
          }
        }}
        title={editor?.id ? t("systemUsers.editTitle", { username: editor.username }) : t("systemUsers.createTitle")}
        description={t("systemUsers.hints.role")}
        footer={
          <>
            <Button type="button" variant="outline" onClick={() => setEditor(null)} disabled={saving}>
              {t("common.cancel")}
            </Button>
            <Button type="submit" form="system-user-editor-form" disabled={saving}>
              {editor?.id ? t("systemUsers.submitEdit") : t("systemUsers.submitCreate")}
            </Button>
          </>
        }
      >
        <form
          id="system-user-editor-form"
          noValidate
          autoComplete="off"
          className="grid gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            void submitEditor();
          }}
        >
            {formError && (
              <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive">
                {formError}
              </div>
            )}
            <div className="grid gap-1.5">
              <Label htmlFor="system-user-username">{t("systemUsers.fields.username")}</Label>
              <Input
                id="system-user-username"
                value={editor?.username ?? ""}
                onChange={(event) => setEditor((prev) => (prev ? { ...prev, username: event.target.value } : prev))}
                placeholder="operator_01"
              />
              <p className="text-xs text-muted-foreground">{t("systemUsers.hints.username")}</p>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="system-user-email">{t("systemUsers.fields.email")}</Label>
              <Input
                id="system-user-email"
                type="email"
                autoComplete="email"
                value={editor?.email ?? ""}
                onChange={(event) => setEditor((prev) => (prev ? { ...prev, email: event.target.value } : prev))}
                placeholder="admin@example.com"
              />
              <p className="text-xs text-muted-foreground">{t("systemUsers.hints.email")}</p>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="system-user-password">{t("systemUsers.fields.password")}</Label>
              <PasswordInput
                id="system-user-password"
                autoComplete="new-password"
                value={editor?.password ?? ""}
                onChange={(event) => setEditor((prev) => (prev ? { ...prev, password: event.target.value } : prev))}
                placeholder="••••••••"
              />
              <p className="text-xs text-muted-foreground">{t("systemUsers.fields.passwordHint")}</p>
            </div>
            <div className="grid gap-1.5">
              <Label>{t("systemUsers.fields.role")}</Label>
              <OptionSelect
                value={editor?.role ?? "operator"}
                options={EnumOptions.of({ name: "consoleRole" })}
                onChange={({ value }) => {
                  const role = consoleRoles.find((item) => item === value);
                  if (role) {
                    setEditor((prev) => (prev ? { ...prev, role } : prev));
                  }
                }}
              />
            </div>
        </form>
      </Modal>
    </div>
  );
}

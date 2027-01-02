"use client";

import { useCallback, useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { useConfirm } from "@/components/confirmProvider";
import { OptionSelect } from "@/components/optionSelect";
import { PageHeader } from "@/components/pageHeader";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Drawer } from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { CustomColumn, type Column } from "@/components/table/columns";
import { DataTable } from "@/components/table/dataTable";
import { Pagination } from "@/components/table/pagination";
import { SearchBar } from "@/components/table/searchBar";
import { usePagedList } from "@/hooks/usePagedList";
import { t, tError } from "@/i18n";
import type { ListQuery } from "@/types/common";

export interface CrudFieldDef {
  key: string;
  label: string;
  type: "text" | "textarea" | "number" | "boolean" | "list" | "select";
  required?: boolean;
  options?: readonly { value: string; label: string }[];
  placeholder?: string;
  hint?: string;
  defaultValue?: unknown;
  read?: (row: Record<string, unknown>) => unknown;
  write?: (value: unknown) => unknown;
}

interface PagedCrudPanelProps<T extends { id: string }> {
  title?: string;
  subtitle?: string;
  createLabel: string;
  canWrite?: boolean;
  fields: readonly CrudFieldDef[];
  columns: (actions: { edit: (row: T) => void; remove: (row: T) => void }) => Column<T>[];
  fetcher: (input: { query: ListQuery }) => Promise<{ list: T[]; page_info: { total: number; page: number; page_size: number } }>;
  create?: (input: { body: Record<string, unknown> }) => Promise<unknown>;
  update?: (input: { id: string; body: Record<string, unknown> }) => Promise<unknown>;
  remove?: (input: { id: string }) => Promise<unknown>;
  beforeSubmit?: (input: { id: string | null; body: Record<string, unknown> }) => Record<string, unknown>;
  toolbarExtra?: ReactNode;
  headerActions?: ReactNode;
  showHeader?: boolean;
}

export function PagedCrudPanel<T extends { id: string }>({
  title,
  subtitle,
  createLabel,
  canWrite = true,
  fields,
  columns: buildColumns,
  fetcher,
  create,
  update,
  remove,
  beforeSubmit,
  toolbarExtra,
  headerActions,
  showHeader = false,
}: PagedCrudPanelProps<T>) {
  const confirm = useConfirm();
  const [editor, setEditor] = useState<{ id: string | null; values: Record<string, unknown> } | null>(null);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const list = usePagedList<T>({ fetcher, urlSync: false });
  const { rows, loading, error, page_info, query, setQuery, reload, replaceRow, removeRow } = list;

  const openEditor = useCallback((row?: T) => {
    setFormError(null);
    const values: Record<string, unknown> = {};
    const record = (row || {}) as Record<string, unknown>;
    for (const field of fields) {
      const raw = field.read ? field.read(record) : record[field.key];
      if (raw === undefined) {
        if (field.defaultValue !== undefined) {
          values[field.key] = field.defaultValue;
        } else if (field.type === "boolean") {
          values[field.key] = true;
        } else if (field.type === "list") {
          values[field.key] = "";
        } else if (field.type === "select") {
          values[field.key] = field.required ? field.options?.[0]?.value || "" : "__none__";
        } else {
          values[field.key] = "";
        }
      } else if (field.type === "list" && Array.isArray(raw)) {
        values[field.key] = raw.join(", ");
      } else if (field.type === "select") {
        values[field.key] = String(raw || "__none__");
      } else {
        values[field.key] = raw;
      }
    }
    setEditor({ id: row?.id ?? null, values });
  }, [fields]);

  const handleRemove = useCallback(async (row: T) => {
    if (!remove) return;
    const ok = await confirm({
      title: t("common.delete"),
      description: "确定删除这条记录吗？此操作不可撤销。",
      destructive: true,
    });
    if (!ok) return;
    setBusyId(row.id);
    try {
      await remove({ id: row.id });
      removeRow({ match: (item) => item.id === row.id });
      toast.success(t("common.deleted"));
    } catch (err) {
      toast.error(tError({ error: err }));
    } finally {
      setBusyId(null);
    }
  }, [confirm, remove, removeRow]);

  const tableColumns = useMemo(() => {
    const cols = buildColumns({ edit: openEditor, remove: (row) => void handleRemove(row) });
    return cols.map((col) => col);
  }, [buildColumns, handleRemove, openEditor]);

  async function submitEditor() {
    if (!editor) return;
    const body: Record<string, unknown> = {};
    for (const field of fields) {
      const raw = editor.values[field.key];
      if (field.type === "boolean") {
        body[field.key] = Boolean(raw);
        continue;
      }
      const text = String(raw ?? "");
      if (field.required && !text.trim()) {
        setFormError(`请填写「${field.label}」`);
        return;
      }
      if (field.write) {
        body[field.key] = field.write(raw);
      } else if (field.type === "list") {
        body[field.key] = text.split(/[,，\n]/).map((s) => s.trim()).filter(Boolean);
      } else if (field.type === "number") {
        body[field.key] = text.trim() === "" ? 0 : Number(text);
      } else if (field.type === "select") {
        body[field.key] = text === "__none__" ? "" : text.trim();
      } else {
        body[field.key] = text.trim();
      }
    }
    const payload = beforeSubmit ? beforeSubmit({ id: editor.id, body }) : body;
    setSaving(true);
    setFormError(null);
    try {
      if (editor.id && update) {
        const next = (await update({ id: editor.id, body: payload })) as T | undefined;
        if (next && next.id) replaceRow({ match: (item) => item.id === editor.id, next });
        toast.success(t("common.updated"));
      } else if (create) {
        await create({ body: payload });
        toast.success(t("common.saved"));
      }
      setEditor(null);
      reload();
    } catch (err) {
      setFormError(tError({ error: err }));
    } finally {
      setSaving(false);
    }
  }

  const actionColumn: Column<T> = new CustomColumn<T>({
    key: "actions",
    labelKey: t("common.actions"),
    className: "w-32",
    render: ({ row }) => (
      <div className="flex items-center gap-1">
        {canWrite && (update || create) && (
          <Button variant="ghost" size="xs" onClick={() => openEditor(row)}>
            {t("common.edit")}
          </Button>
        )}
        {canWrite && remove && (
          <Button
            variant="ghost"
            size="xs"
            className="text-destructive"
            disabled={busyId === row.id}
            onClick={() => void handleRemove(row)}
          >
            {t("common.delete")}
          </Button>
        )}
      </div>
    ),
  });

  return (
    <div className="space-y-3">
      {(showHeader || headerActions) && (
        <div className="flex flex-wrap items-start justify-between gap-3">
          {showHeader && title ? <PageHeader title={title} subtitle={subtitle || ""} /> : <div />}
          <div className="flex flex-wrap items-center gap-2">{headerActions}</div>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <SearchBar
          placeholderKey="common.search"
          value={query.keyword ?? ""}
          onSearch={({ keyword }) => setQuery({ patch: { keyword, page: 1 } })}
        />
        {toolbarExtra}
        {canWrite && create && (
          <Button size="sm" onClick={() => openEditor()} className="ml-auto">
            {createLabel}
          </Button>
        )}
      </div>
      <DataTable
        columns={[...tableColumns, actionColumn]}
        rows={rows}
        rowKey={(row) => row.id}
        loading={loading}
        error={error}
        onRetry={reload}
      />
      <Pagination
        page_info={page_info}
        onChange={({ page, page_size }) => setQuery({ patch: { page, page_size } })}
      />

      <Drawer
        open={editor !== null}
        onOpenChange={(open) => {
          if (!open && !saving) setEditor(null);
        }}
        title={editor?.id ? `编辑 · ${createLabel.replace(/^新建/, "")}` : createLabel}
        description={subtitle}
        size="lg"
        closable={!saving}
        footer={
          <>
            <Button type="button" variant="outline" onClick={() => setEditor(null)} disabled={saving}>
              {t("common.cancel")}
            </Button>
            <Button type="submit" form="paged-crud-form" disabled={saving}>
              {t("common.save")}
            </Button>
          </>
        }
      >
        <form
          id="paged-crud-form"
          noValidate
          autoComplete="off"
          className="grid gap-3.5"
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
          {fields.map((field) => {
            const value = editor?.values[field.key];
            const inputId = `crud-${field.key}`;
            return (
              <div className="grid gap-1.5" key={field.key}>
                <Label htmlFor={inputId}>
                  {field.label}
                  {field.required ? <span className="ml-1 text-destructive">*</span> : null}
                </Label>
                {field.type === "boolean" ? (
                  <div className="flex items-center gap-2">
                    <Checkbox
                      id={inputId}
                      checked={Boolean(value)}
                      onCheckedChange={(checked) =>
                        setEditor((prev) =>
                          prev ? { ...prev, values: { ...prev.values, [field.key]: checked === true } } : prev,
                        )
                      }
                    />
                    <span className="text-xs text-muted-foreground">启用 / 生效</span>
                  </div>
                ) : field.type === "select" ? (
                  <div className="[&_[data-slot=select-trigger]]:w-full">
                    <OptionSelect
                      value={String(value || "__none__")}
                      options={
                        field.required
                          ? field.options || []
                          : [{ value: "__none__", label: "（未设置）" }, ...(field.options || [])]
                      }
                      onChange={({ value: next }) =>
                        setEditor((prev) => (prev ? { ...prev, values: { ...prev.values, [field.key]: next } } : prev))
                      }
                    />
                  </div>
                ) : field.type === "textarea" ? (
                  <Textarea
                    id={inputId}
                    rows={3}
                    value={String(value ?? "")}
                    placeholder={field.placeholder}
                    onChange={(event) =>
                      setEditor((prev) => (prev ? { ...prev, values: { ...prev.values, [field.key]: event.target.value } } : prev))
                    }
                  />
                ) : (
                  <Input
                    id={inputId}
                    type={field.type === "number" ? "number" : "text"}
                    value={String(value ?? "")}
                    placeholder={field.placeholder}
                    onChange={(event) =>
                      setEditor((prev) => (prev ? { ...prev, values: { ...prev.values, [field.key]: event.target.value } } : prev))
                    }
                  />
                )}
                {field.hint && <p className="text-xs text-muted-foreground">{field.hint}</p>}
              </div>
            );
          })}
        </form>
      </Drawer>
    </div>
  );
}

export function textCol<T extends object>(
  key: string,
  label: string,
  options?: { className?: string; render?: (row: T) => ReactNode },
): Column<T> {
  return new CustomColumn<T>({
    key,
    labelKey: label,
    className: options?.className,
    render: ({ row }) =>
      options?.render ? (
        options.render(row)
      ) : (
        <span className="text-sm">{String((row as Record<string, unknown>)[key] ?? "—") || "—"}</span>
      ),
  });
}

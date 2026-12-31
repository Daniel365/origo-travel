"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { useConfirm } from "@/components/confirmProvider";
import { PageHeader } from "@/components/pageHeader";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  BoolColumn,
  CustomColumn,
  NumberColumn,
  TextColumn,
  type Column,
} from "@/components/table/columns";
import { DataTable } from "@/components/table/dataTable";
import { SearchBar } from "@/components/table/searchBar";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { t, tError } from "@/i18n";

export interface ContentField {
  key: string;
  label: string;
  type: "text" | "textarea" | "number" | "boolean" | "list" | "nullableText";
  required?: boolean;
  placeholder?: string;
  hint?: string;
}

interface ContentManagerProps<T extends { id: string; enabled?: boolean }> {
  title: string;
  subtitle: string;
  fields: readonly ContentField[];
  fetchList: () => Promise<T[]>;
  create: (input: { body: Record<string, unknown> }) => Promise<T>;
  update: (input: { id: string; body: Record<string, unknown> }) => Promise<T>;
  remove: (input: { id: string }) => Promise<unknown>;
  createLabel: string;
}

function toInputValue(value: unknown, type: ContentField["type"]): string {
  if (type === "list") {
    return Array.isArray(value) ? value.join(", ") : "";
  }
  if (value === null || value === undefined) {
    return "";
  }
  return String(value);
}

function toPayloadValue(raw: string, type: ContentField["type"]): unknown {
  if (type === "list") {
    return raw
      .split(/[,，\n]/)
      .map((item) => item.trim())
      .filter(Boolean);
  }
  if (type === "number") {
    return raw.trim() === "" ? 0 : Number(raw);
  }
  if (type === "nullableText") {
    return raw.trim() === "" ? null : raw.trim();
  }
  return raw.trim();
}

export function ContentManager<T extends { id: string; enabled?: boolean }>({
  title,
  subtitle,
  fields,
  fetchList,
  create,
  update,
  remove,
  createLabel,
}: ContentManagerProps<T>) {
  const confirm = useConfirm();
  const [rows, setRows] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  const [keyword, setKeyword] = useState("");
  const [editor, setEditor] = useState<{ id: string | null; values: Record<string, unknown> } | null>(null);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      setRows(await fetchList());
    } catch (error) {
      toast.error(tError({ error }));
    } finally {
      setLoading(false);
    }
  }, [fetchList]);

  useEffect(() => {
    let active = true;
    fetchList()
      .then((data) => {
        if (active) setRows(data);
      })
      .catch((error: unknown) => {
        if (active) toast.error(tError({ error }));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchList]);

  const visibleRows = useMemo(() => {
    const kw = keyword.trim().toLowerCase();
    if (!kw) return rows;
    return rows.filter((row) => JSON.stringify(row).toLowerCase().includes(kw));
  }, [keyword, rows]);

  const columns = useMemo<Column<T>[]>(() => {
    const base = fields
      .filter((field) => field.type !== "textarea")
      .slice(0, 5)
      .map<Column<T>>((field) => {
        if (field.type === "boolean") {
          return new BoolColumn<T>({
            key: field.key,
            labelKey: field.label,
            get: (row) => Boolean((row as unknown as Record<string, unknown>)[field.key]),
          });
        }
        if (field.type === "number") {
          return new NumberColumn<T>({
            key: field.key,
            labelKey: field.label,
            get: (row) => Number((row as unknown as Record<string, unknown>)[field.key]),
          });
        }
        return new TextColumn<T>({
          key: field.key,
          labelKey: field.label,
          get: (row) => {
            const value = (row as unknown as Record<string, unknown>)[field.key];
            return Array.isArray(value) ? value.join("、") : value == null ? "" : String(value);
          },
        });
      });
    return [
      ...base,
      new CustomColumn<T>({
        key: "actions",
        labelKey: t("common.actions"),
        render: ({ row }) => (
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="xs" onClick={() => openEditor(row)}>
              {t("common.edit")}
            </Button>
            <Button
              variant="ghost"
              size="xs"
              className="text-destructive"
              disabled={busyId === row.id}
              onClick={() => void handleRemove(row)}
            >
              {t("common.delete")}
            </Button>
          </div>
        ),
      }),
    ];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fields, busyId]);

  function openEditor(row?: T) {
    setFormError(null);
    const values: Record<string, unknown> = {};
    for (const field of fields) {
      const raw = row ? (row as unknown as Record<string, unknown>)[field.key] : undefined;
      values[field.key] =
        field.type === "boolean"
          ? raw === undefined
            ? true
            : Boolean(raw)
          : toInputValue(raw, field.type);
    }
    setEditor({ id: row?.id ?? null, values });
  }

  async function submitEditor() {
    if (!editor) return;
    const body: Record<string, unknown> = {};
    for (const field of fields) {
      const raw = editor.values[field.key];
      if (field.type === "boolean") {
        body[field.key] = Boolean(raw);
      } else {
        const text = String(raw ?? "");
        if (field.required && !text.trim()) {
          setFormError(`请填写「${field.label}」`);
          return;
        }
        body[field.key] = toPayloadValue(text, field.type);
      }
    }
    setSaving(true);
    setFormError(null);
    try {
      if (editor.id) {
        await update({ id: editor.id, body });
        toast.success(t("common.updated"));
      } else {
        await create({ body });
        toast.success(t("common.saved"));
      }
      setEditor(null);
      await reload();
    } catch (error) {
      setFormError(tError({ error }));
    } finally {
      setSaving(false);
    }
  }

  async function handleRemove(row: T) {
    const ok = await confirm({
      title: t("common.delete"),
      description: `确定删除这条内容吗？此操作不可撤销。`,
    });
    if (!ok) return;
    setBusyId(row.id);
    try {
      await remove({ id: row.id });
      setRows((prev) => prev.filter((item) => item.id !== row.id));
      toast.success(t("common.deleted"));
    } catch (error) {
      toast.error(tError({ error }));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-3">
      <PageHeader
        title={title}
        subtitle={subtitle}
        actions={
          <Button size="sm" onClick={() => openEditor()}>
            {createLabel}
          </Button>
        }
      />
      <SearchBar
        placeholderKey="common.search"
        onSearch={({ keyword: value }) => setKeyword(value)}
      />
      <DataTable columns={columns} rows={visibleRows} rowKey={(row) => row.id} loading={loading} />

      <Dialog
        open={editor !== null}
        onOpenChange={(open) => {
          if (!open) setEditor(null);
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editor?.id ? t("common.edit") : createLabel}</DialogTitle>
            <DialogDescription>{subtitle}</DialogDescription>
          </DialogHeader>
          <form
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
            {fields.map((field) => {
              const value = editor?.values[field.key];
              const inputId = `content-${field.key}`;
              return (
                <div className="grid gap-1.5" key={field.key}>
                  <Label htmlFor={inputId}>{field.label}</Label>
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
                      <span className="text-xs text-muted-foreground">启用后展示在用户端</span>
                    </div>
                  ) : field.type === "textarea" ? (
                    <Textarea
                      id={inputId}
                      rows={4}
                      value={String(value ?? "")}
                      placeholder={field.placeholder}
                      onChange={(event) =>
                        setEditor((prev) =>
                          prev ? { ...prev, values: { ...prev.values, [field.key]: event.target.value } } : prev,
                        )
                      }
                    />
                  ) : (
                    <Input
                      id={inputId}
                      type={field.type === "number" ? "number" : "text"}
                      value={String(value ?? "")}
                      placeholder={field.placeholder}
                      onChange={(event) =>
                        setEditor((prev) =>
                          prev ? { ...prev, values: { ...prev.values, [field.key]: event.target.value } } : prev,
                        )
                      }
                    />
                  )}
                  {field.hint && <p className="text-xs text-muted-foreground">{field.hint}</p>}
                </div>
              );
            })}
            <DialogFooter className="-mx-4 -mb-4 mt-1">
              <Button type="button" variant="outline" onClick={() => setEditor(null)} disabled={saving}>
                {t("common.cancel")}
              </Button>
              <Button type="submit" disabled={saving}>
                {t("common.save")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

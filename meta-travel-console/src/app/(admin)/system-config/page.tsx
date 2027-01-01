"use client";

import { useCallback, useMemo, useState } from "react";
import { toast } from "sonner";
import { Apis } from "@/api";
import { useConfirm } from "@/components/confirmProvider";
import { PageHeader } from "@/components/pageHeader";
import { useProfile } from "@/components/layout/authGuard";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Modal } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CustomColumn, DateTimeColumn, TextColumn, type Column } from "@/components/table/columns";
import { DataTable } from "@/components/table/dataTable";
import { Pagination } from "@/components/table/pagination";
import { SearchBar } from "@/components/table/searchBar";
import { usePagedList } from "@/hooks/usePagedList";
import { t, tError } from "@/i18n";
import type { SystemConfig } from "@/types/console";
import type { ListQuery } from "@/types/common";

interface SmtpForm {
  provider: string;
  smtp_host: string;
  smtp_port: string;
  smtp_secure: boolean;
  smtp_user: string;
  smtp_pass: string;
  from_name: string;
}

interface VerificationForm {
  register: boolean;
  reset_password: boolean;
  bind_email: boolean;
  login: boolean;
  codeLength: string;
  codeTtlSeconds: string;
  sendIntervalSeconds: string;
  maxSendsPerHour: string;
  maxVerifyAttempts: string;
}

interface CircleAccessForm {
  guestPostLimit: string;
}

interface EditorState {
  id: string | null;
  key: string;
  name: string;
  description: string;
  type: "string" | "number" | "boolean" | "json";
  value: string;
  status: number;
}

const KEY_EMAIL_CONFIG = "email_config";
const KEY_EMAIL_VERIFICATION = "email_verification";
const KEY_CIRCLE_ACCESS = "circle_access";
const CONFIG_KEY_PATTERN = /^[a-z0-9._]+$/;

function parseJsonObject(raw?: string): Record<string, unknown> {
  if (!raw) {
    return {};
  }
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

function asString(value: unknown, fallback = ""): string {
  return value === undefined || value === null ? fallback : String(value);
}

function asBool(value: unknown, fallback = false): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function deriveSmtp(raw?: string): SmtpForm {
  const parsed = parseJsonObject(raw);
  return {
    provider: asString(parsed.provider, "local"),
    smtp_host: asString(parsed.smtp_host),
    smtp_port: asString(parsed.smtp_port, "465"),
    smtp_secure: asBool(parsed.smtp_secure, true),
    smtp_user: asString(parsed.smtp_user),
    smtp_pass: "",
    from_name: asString(parsed.from_name, "沅弈游 MetaTravel"),
  };
}

function deriveVerification(raw?: string): VerificationForm {
  const parsed = parseJsonObject(raw);
  return {
    register: asBool(parsed.register, false),
    reset_password: asBool(parsed.reset_password, true),
    bind_email: asBool(parsed.bind_email, true),
    login: asBool(parsed.login, false),
    codeLength: asString(parsed.codeLength, "6"),
    codeTtlSeconds: asString(parsed.codeTtlSeconds, "300"),
    sendIntervalSeconds: asString(parsed.sendIntervalSeconds, "60"),
    maxSendsPerHour: asString(parsed.maxSendsPerHour, "10"),
    maxVerifyAttempts: asString(parsed.maxVerifyAttempts, "5"),
  };
}

function deriveCircleAccess(raw?: string): CircleAccessForm {
  return {
    guestPostLimit: asString(parseJsonObject(raw).guestPostLimit, "3"),
  };
}

export default function SystemConfigPage() {
  const confirm = useConfirm();
  const profile = useProfile();
  const isAdmin = profile.role === "admin";
  const fetcher = useCallback(({ query }: { query: ListQuery }) => {
    return Apis.systemConfig.list({
      params: {
        page: query.page,
        pageSize: 100,
        keyword: query.keyword,
        ...(query.status ? { status: Number(query.status) } : {}),
      },
    });
  }, []);
  const list = usePagedList<SystemConfig>({ fetcher });
  const { rows, replaceRow, removeRow, reload } = list;

  const emailConfigRow = useMemo(() => rows.find((row) => row.key === KEY_EMAIL_CONFIG), [rows]);
  const verificationRow = useMemo(() => rows.find((row) => row.key === KEY_EMAIL_VERIFICATION), [rows]);
  const circleAccessRow = useMemo(() => rows.find((row) => row.key === KEY_CIRCLE_ACCESS), [rows]);

  const [smtpDraft, setSmtpDraft] = useState<SmtpForm | null>(null);
  const [verificationDraft, setVerificationDraft] = useState<VerificationForm | null>(null);
  const [circleAccessDraft, setCircleAccessDraft] = useState<CircleAccessForm | null>(null);
  const [savingSmtp, setSavingSmtp] = useState(false);
  const [savingVerification, setSavingVerification] = useState(false);
  const [savingCircleAccess, setSavingCircleAccess] = useState(false);
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [savingEditor, setSavingEditor] = useState(false);
  const [revealRow, setRevealRow] = useState<SystemConfig | null>(null);
  const [revealPath, setRevealPath] = useState("");
  const [revealValue, setRevealValue] = useState<string | null>(null);
  const [revealError, setRevealError] = useState<string | null>(null);
  const [revealing, setRevealing] = useState(false);

  const smtp = smtpDraft ?? deriveSmtp(emailConfigRow?.value);
  const verification = verificationDraft ?? deriveVerification(verificationRow?.value);
  const circleAccess = circleAccessDraft ?? deriveCircleAccess(circleAccessRow?.value);
  const setSmtp: React.Dispatch<React.SetStateAction<SmtpForm>> = (update) => {
    setSmtpDraft((prev) => {
      const base = prev ?? deriveSmtp(emailConfigRow?.value);
      return typeof update === "function" ? update(base) : update;
    });
  };
  const setVerification: React.Dispatch<React.SetStateAction<VerificationForm>> = (update) => {
    setVerificationDraft((prev) => {
      const base = prev ?? deriveVerification(verificationRow?.value);
      return typeof update === "function" ? update(base) : update;
    });
  };
  const setCircleAccess: React.Dispatch<React.SetStateAction<CircleAccessForm>> = (update) => {
    setCircleAccessDraft((prev) => {
      const base = prev ?? deriveCircleAccess(circleAccessRow?.value);
      return typeof update === "function" ? update(base) : update;
    });
  };

  async function saveJsonConfig({ key, nameKey, row, payload, successKey }: { key: string; nameKey: string; row?: SystemConfig; payload: Record<string, unknown>; successKey: string }) {
    const value = JSON.stringify(payload);
    if (row) {
      const next = await Apis.systemConfig.update({ pathParams: { id: row.id }, data: { value } });
      replaceRow({ match: (item) => item.id === next.id, next });
    } else {
      await Apis.systemConfig.create({
        data: { key, name: t(nameKey), type: "json", value },
      });
      await reload();
    }
    toast.success(t(successKey));
  }

  async function submitSmtp() {
    if (!isAdmin) {
      return;
    }
    setSavingSmtp(true);
    try {
      const current = parseJsonObject(emailConfigRow?.value);
      const payload: Record<string, unknown> = {
        ...current,
        provider: smtp.provider,
        smtp_host: smtp.smtp_host.trim(),
        smtp_port: Number(smtp.smtp_port) || 465,
        smtp_secure: smtp.smtp_secure,
        smtp_user: smtp.smtp_user.trim(),
        from_name: smtp.from_name.trim(),
      };
      if (smtp.smtp_pass && smtp.smtp_pass !== "******") {
        payload.smtp_pass = smtp.smtp_pass;
      } else {
        payload.smtp_pass = asString(current.smtp_pass);
      }
      await saveJsonConfig({ key: KEY_EMAIL_CONFIG, nameKey: "systemConfig.tabs.smtp", row: emailConfigRow, payload, successKey: "systemConfig.smtp.saved" });
      setSmtpDraft(null);
    } catch (error) {
      toast.error(tError({ error }));
    } finally {
      setSavingSmtp(false);
    }
  }

  async function submitVerification() {
    if (!isAdmin) {
      return;
    }
    setSavingVerification(true);
    try {
      const current = parseJsonObject(verificationRow?.value);
      const payload: Record<string, unknown> = {
        ...current,
        register: verification.register,
        reset_password: verification.reset_password,
        bind_email: verification.bind_email,
        login: verification.login,
        codeLength: Number(verification.codeLength) || 6,
        codeTtlSeconds: Number(verification.codeTtlSeconds) || 300,
        sendIntervalSeconds: Number(verification.sendIntervalSeconds) || 60,
        maxSendsPerHour: Number(verification.maxSendsPerHour) || 10,
        maxVerifyAttempts: Number(verification.maxVerifyAttempts) || 5,
      };
      await saveJsonConfig({ key: KEY_EMAIL_VERIFICATION, nameKey: "systemConfig.tabs.verification", row: verificationRow, payload, successKey: "systemConfig.verification.saved" });
      setVerificationDraft(null);
    } catch (error) {
      toast.error(tError({ error }));
    } finally {
      setSavingVerification(false);
    }
  }

  async function submitCircleAccess() {
    if (!isAdmin) {
      return;
    }
    setSavingCircleAccess(true);
    try {
      const rawLimit = Number(circleAccess.guestPostLimit);
      const guestPostLimit = Number.isFinite(rawLimit) ? Math.min(50, Math.max(1, Math.floor(rawLimit))) : 3;
      await saveJsonConfig({
        key: KEY_CIRCLE_ACCESS,
        nameKey: "systemConfig.tabs.circle",
        row: circleAccessRow,
        payload: { guestPostLimit },
        successKey: "systemConfig.circle.saved",
      });
      setCircleAccessDraft(null);
    } catch (error) {
      toast.error(tError({ error }));
    } finally {
      setSavingCircleAccess(false);
    }
  }

  function openCreate() {
    setFormError(null);
    setEditor({ id: null, key: "", name: "", description: "", type: "json", value: "{}", status: 1 });
  }

  function openEdit(row: SystemConfig) {
    setFormError(null);
    setEditor({
      id: row.id,
      key: row.key,
      name: row.name ?? "",
      description: row.description ?? "",
      type: row.type,
      value: "",
      status: row.status,
    });
  }

  async function submitEditor() {
    if (!editor || !isAdmin) {
      return;
    }
    if (!CONFIG_KEY_PATTERN.test(editor.key)) {
      setFormError(t("systemConfig.raw.validation.keyPattern"));
      return;
    }
    let parsedValue: string | undefined;
    if (editor.value.trim()) {
      if (editor.type === "json") {
        try {
          JSON.parse(editor.value);
        } catch {
          setFormError(t("systemConfig.raw.validation.jsonInvalid"));
          return;
        }
      }
      parsedValue = editor.value;
    } else if (!editor.id) {
      parsedValue = editor.type === "json" ? "{}" : "";
    }
    setSavingEditor(true);
    setFormError(null);
    try {
      if (editor.id) {
        const next = await Apis.systemConfig.update({
          pathParams: { id: editor.id },
          data: {
            name: editor.name.trim(),
            description: editor.description.trim(),
            type: editor.type,
            status: editor.status,
            ...(parsedValue !== undefined ? { value: parsedValue } : {}),
          },
        });
        replaceRow({ match: (item) => item.id === next.id, next });
        toast.success(t("systemConfig.raw.updated"));
      } else {
        await Apis.systemConfig.create({
          data: {
            key: editor.key,
            name: editor.name.trim(),
            description: editor.description.trim(),
            type: editor.type,
            value: parsedValue ?? "",
            status: editor.status,
          },
        });
        toast.success(t("systemConfig.raw.created"));
        await reload();
      }
      setEditor(null);
    } catch (error) {
      setFormError(tError({ error }));
    } finally {
      setSavingEditor(false);
    }
  }

  const remove = useCallback(
    async (row: SystemConfig) => {
      const ok = await confirm({
        title: t("systemConfig.raw.deleteConfirm.title"),
        description: t("systemConfig.raw.deleteConfirm.description", { key: row.key }),
      });
      if (!ok) {
        return;
      }
      try {
        await Apis.systemConfig.delete({ pathParams: { id: row.id } });
        removeRow({ match: (item) => item.id === row.id });
        toast.success(t("common.deleted"));
      } catch (error) {
        toast.error(tError({ error }));
      }
    },
    [confirm, removeRow],
  );

  function openReveal(row: SystemConfig) {
    setRevealRow(row);
    setRevealPath(row.type === "json" ? "smtp_pass" : "value");
    setRevealValue(null);
    setRevealError(null);
  }

  async function submitReveal() {
    if (!revealRow || !isAdmin) {
      return;
    }
    setRevealing(true);
    setRevealError(null);
    setRevealValue(null);
    try {
      const result = await Apis.systemConfig.revealSecret({
        pathParams: { id: revealRow.id },
        data: { path: revealPath.trim() },
      });
      setRevealValue(result.value);
    } catch (error) {
      setRevealError(tError({ error }));
    } finally {
      setRevealing(false);
    }
  }

  const columns = useMemo<Column<SystemConfig>[]>(
    () => [
      new TextColumn<SystemConfig>({ key: "key", labelKey: "systemConfig.raw.columns.key", get: (row) => row.key }),
      new TextColumn<SystemConfig>({ key: "name", labelKey: "systemConfig.raw.columns.name", get: (row) => row.name ?? "—" }),
      new TextColumn<SystemConfig>({ key: "type", labelKey: "systemConfig.raw.columns.type", get: (row) => row.type }),
      new CustomColumn<SystemConfig>({
        key: "value",
        labelKey: "systemConfig.raw.columns.value",
        render: ({ row }) => (
          <span className="block max-w-[260px] truncate font-mono text-xs text-muted-foreground" title={row.value}>
            {row.value}
          </span>
        ),
      }),
      new CustomColumn<SystemConfig>({
        key: "status",
        labelKey: "systemConfig.raw.columns.status",
        render: ({ row }) => (row.status === 1 ? t("common.yes") : t("common.no")),
      }),
      new DateTimeColumn<SystemConfig>({
        key: "updatedAt",
        labelKey: "systemConfig.raw.columns.updatedAt",
        get: (row) => row.updatedAt,
      }),
      new CustomColumn<SystemConfig>({
        key: "actions",
        labelKey: "common.actions",
        render: ({ row }) => (
          <div className="flex items-center gap-1">
            {isAdmin ? (
              <>
                <Button variant="ghost" size="xs" onClick={() => openReveal(row)}>
                  {t("systemConfig.raw.reveal")}
                </Button>
                <Button variant="ghost" size="xs" onClick={() => openEdit(row)}>
                  {t("common.edit")}
                </Button>
                <Button variant="ghost" size="xs" className="text-destructive" onClick={() => void remove(row)}>
                  {t("common.delete")}
                </Button>
              </>
            ) : (
              <span className="text-xs text-muted-foreground">{t("systemConfig.adminOnly")}</span>
            )}
          </div>
        ),
      }),
    ],
    [isAdmin, remove],
  );

  return (
    <div className="space-y-3">
      <PageHeader title={t("systemConfig.title")} subtitle={t("systemConfig.subtitle")} />
      {!isAdmin && (
        <div className="rounded-lg border border-muted bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
          {t("systemConfig.adminOnly")}
        </div>
      )}
      <Tabs defaultValue="smtp">
        <TabsList>
          <TabsTrigger value="smtp">{t("systemConfig.tabs.smtp")}</TabsTrigger>
          <TabsTrigger value="verification">{t("systemConfig.tabs.verification")}</TabsTrigger>
          <TabsTrigger value="circle">{t("systemConfig.tabs.circle")}</TabsTrigger>
          <TabsTrigger value="raw">{t("systemConfig.tabs.raw")}</TabsTrigger>
        </TabsList>

        <TabsContent value="smtp" className="mt-3">
          <Card className="max-w-2xl">
            <CardHeader>
              <CardTitle className="text-sm">{t("systemConfig.smtp.title")}</CardTitle>
              <CardDescription>{t("systemConfig.smtp.description")}</CardDescription>
            </CardHeader>
            <CardContent>
              <form
                className="grid gap-3"
                onSubmit={(event) => {
                  event.preventDefault();
                  void submitSmtp();
                }}
              >
                <div className="grid gap-1.5">
                  <Label htmlFor="config-smtp-provider">{t("systemConfig.smtp.provider")}</Label>
                  <Input
                    id="config-smtp-provider"
                    value={smtp.provider}
                    disabled={!isAdmin}
                    onChange={(event) => setSmtp((prev) => ({ ...prev, provider: event.target.value }))}
                    placeholder="local / smtp"
                  />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="grid gap-1.5">
                    <Label htmlFor="config-smtp-host">{t("systemConfig.smtp.smtpHost")}</Label>
                    <Input
                      id="config-smtp-host"
                      value={smtp.smtp_host}
                      disabled={!isAdmin}
                      onChange={(event) => setSmtp((prev) => ({ ...prev, smtp_host: event.target.value }))}
                      placeholder="smtp.example.com"
                    />
                  </div>
                  <div className="grid gap-1.5">
                    <Label htmlFor="config-smtp-port">{t("systemConfig.smtp.smtpPort")}</Label>
                    <Input
                      id="config-smtp-port"
                      type="number"
                      value={smtp.smtp_port}
                      disabled={!isAdmin}
                      onChange={(event) => setSmtp((prev) => ({ ...prev, smtp_port: event.target.value }))}
                    />
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Switch
                    id="config-smtp-secure"
                    checked={smtp.smtp_secure}
                    disabled={!isAdmin}
                    onCheckedChange={(checked) => setSmtp((prev) => ({ ...prev, smtp_secure: checked }))}
                  />
                  <Label htmlFor="config-smtp-secure">{t("systemConfig.smtp.smtpSecure")}</Label>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="grid gap-1.5">
                    <Label htmlFor="config-smtp-user">{t("systemConfig.smtp.smtpUser")}</Label>
                    <Input
                      id="config-smtp-user"
                      value={smtp.smtp_user}
                      disabled={!isAdmin}
                      onChange={(event) => setSmtp((prev) => ({ ...prev, smtp_user: event.target.value }))}
                    />
                  </div>
                  <div className="grid gap-1.5">
                    <Label htmlFor="config-smtp-pass">{t("systemConfig.smtp.smtpPass")}</Label>
                    <PasswordInput
                      id="config-smtp-pass"
                      value={smtp.smtp_pass}
                      disabled={!isAdmin}
                      autoComplete="new-password"
                      placeholder={t("systemConfig.smtp.maskHint")}
                      onChange={(event) => setSmtp((prev) => ({ ...prev, smtp_pass: event.target.value }))}
                    />
                  </div>
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="config-smtp-from">{t("systemConfig.smtp.fromName")}</Label>
                  <Input
                    id="config-smtp-from"
                    value={smtp.from_name}
                    disabled={!isAdmin}
                    onChange={(event) => setSmtp((prev) => ({ ...prev, from_name: event.target.value }))}
                  />
                </div>
                <div>
                  <Button type="submit" size="sm" disabled={!isAdmin || savingSmtp}>
                    {savingSmtp ? t("common.saving") : t("common.save")}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="verification" className="mt-3">
          <Card className="max-w-2xl">
            <CardHeader>
              <CardTitle className="text-sm">{t("systemConfig.verification.title")}</CardTitle>
              <CardDescription>{t("systemConfig.verification.description")}</CardDescription>
            </CardHeader>
            <CardContent>
              <form
                className="grid gap-3"
                onSubmit={(event) => {
                  event.preventDefault();
                  void submitVerification();
                }}
              >
                {(
                  [
                    ["register", "systemConfig.verification.register"],
                    ["reset_password", "systemConfig.verification.resetPassword"],
                    ["bind_email", "systemConfig.verification.bindEmail"],
                    ["login", "systemConfig.verification.login"],
                  ] as const
                ).map(([field, labelKey]) => (
                  <div key={field} className="flex items-center gap-2">
                    <Switch
                      id={`config-verify-${field}`}
                      checked={verification[field]}
                      disabled={!isAdmin}
                      onCheckedChange={(checked) => setVerification((prev) => ({ ...prev, [field]: checked }))}
                    />
                    <Label htmlFor={`config-verify-${field}`}>{t(labelKey)}</Label>
                  </div>
                ))}
                <div className="grid gap-3 sm:grid-cols-2">
                  {(
                    [
                      ["codeLength", "systemConfig.verification.codeLength"],
                      ["codeTtlSeconds", "systemConfig.verification.codeTtlSeconds"],
                      ["sendIntervalSeconds", "systemConfig.verification.sendIntervalSeconds"],
                      ["maxSendsPerHour", "systemConfig.verification.maxSendsPerHour"],
                      ["maxVerifyAttempts", "systemConfig.verification.maxVerifyAttempts"],
                    ] as const
                  ).map(([field, labelKey]) => (
                    <div key={field} className="grid gap-1.5">
                      <Label htmlFor={`config-verify-${field}`}>{t(labelKey)}</Label>
                      <Input
                        id={`config-verify-${field}`}
                        type="number"
                        value={verification[field]}
                        disabled={!isAdmin}
                        onChange={(event) => setVerification((prev) => ({ ...prev, [field]: event.target.value }))}
                      />
                    </div>
                  ))}
                </div>
                <div>
                  <Button type="submit" size="sm" disabled={!isAdmin || savingVerification}>
                    {savingVerification ? t("common.saving") : t("common.save")}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="circle" className="mt-3">
          <Card className="max-w-2xl">
            <CardHeader>
              <CardTitle className="text-sm">{t("systemConfig.circle.title")}</CardTitle>
              <CardDescription>{t("systemConfig.circle.description")}</CardDescription>
            </CardHeader>
            <CardContent>
              <form
                className="grid gap-3"
                onSubmit={(event) => {
                  event.preventDefault();
                  void submitCircleAccess();
                }}
              >
                <div className="grid gap-1.5">
                  <Label htmlFor="config-circle-guest-limit">{t("systemConfig.circle.guestPostLimit")}</Label>
                  <Input
                    id="config-circle-guest-limit"
                    type="number"
                    min={1}
                    max={50}
                    value={circleAccess.guestPostLimit}
                    disabled={!isAdmin}
                    onChange={(event) => setCircleAccess((prev) => ({ ...prev, guestPostLimit: event.target.value }))}
                  />
                  <p className="text-xs text-muted-foreground">{t("systemConfig.circle.guestPostLimitHint")}</p>
                </div>
                <div>
                  <Button type="submit" size="sm" disabled={!isAdmin || savingCircleAccess}>
                    {savingCircleAccess ? t("common.saving") : t("common.save")}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="raw" className="mt-3 space-y-3">
          <SearchBar
            placeholderKey="systemConfig.raw.searchPlaceholder"
            onSearch={({ keyword }) => list.setQuery({ patch: { keyword, page: 1 } })}
          />
          <DataTable columns={columns} rows={rows} rowKey={(row) => row.id} loading={list.loading} />
          <Pagination pageInfo={list.pageInfo} onChange={({ page }) => list.setQuery({ patch: { page } })} />
          {isAdmin && (
            <Button size="sm" onClick={openCreate}>
              {t("systemConfig.raw.create")}
            </Button>
          )}
        </TabsContent>
      </Tabs>

      <Modal
        open={editor !== null}
        onOpenChange={(open) => {
          if (!open) {
            setEditor(null);
          }
        }}
        title={editor?.id ? t("systemConfig.raw.editTitle", { key: editor.key }) : t("systemConfig.raw.createTitle")}
        footer={
          <>
            <Button type="button" variant="outline" onClick={() => setEditor(null)} disabled={savingEditor}>
              {t("common.cancel")}
            </Button>
            <Button type="submit" form="system-config-editor-form" disabled={savingEditor}>
              {editor?.id ? t("common.save") : t("common.create")}
            </Button>
          </>
        }
      >
        <form
          id="system-config-editor-form"
          className="grid gap-3"
          noValidate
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
            <Label htmlFor="config-key">{t("systemConfig.raw.key")}</Label>
            <Input
              id="config-key"
              value={editor?.key ?? ""}
              disabled={Boolean(editor?.id)}
              onChange={(event) => setEditor((prev) => (prev ? { ...prev, key: event.target.value } : prev))}
            />
            <p className="text-xs text-muted-foreground">{t("systemConfig.raw.keyHint")}</p>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="config-name">{t("systemConfig.raw.name")}</Label>
            <Input
              id="config-name"
              value={editor?.name ?? ""}
              onChange={(event) => setEditor((prev) => (prev ? { ...prev, name: event.target.value } : prev))}
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="config-description">{t("systemConfig.raw.description")}</Label>
            <Input
              id="config-description"
              value={editor?.description ?? ""}
              onChange={(event) => setEditor((prev) => (prev ? { ...prev, description: event.target.value } : prev))}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="config-type">{t("systemConfig.raw.type")}</Label>
              <Input
                id="config-type"
                value={editor?.type ?? "json"}
                disabled
                readOnly
              />
            </div>
            <div className="flex items-center gap-2 pt-6">
              <Switch
                id="config-status"
                checked={(editor?.status ?? 1) === 1}
                onCheckedChange={(checked) => setEditor((prev) => (prev ? { ...prev, status: checked ? 1 : 0 } : prev))}
              />
              <Label htmlFor="config-status">{t("systemConfig.raw.status")}</Label>
            </div>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="config-value">{t("systemConfig.raw.value")}</Label>
            <textarea
              id="config-value"
              rows={5}
              className="flex min-h-20 w-full rounded-md border border-input bg-transparent px-3 py-2 font-mono text-xs shadow-xs outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
              value={editor?.value ?? ""}
              placeholder={t("systemConfig.raw.valueHint")}
              onChange={(event) => setEditor((prev) => (prev ? { ...prev, value: event.target.value } : prev))}
            />
            <p className="text-xs text-muted-foreground">{t("systemConfig.raw.valueHint")}</p>
          </div>
        </form>
      </Modal>

      <Modal
        open={revealRow !== null}
        onOpenChange={(open) => {
          if (!open) {
            setRevealRow(null);
          }
        }}
        title={t("systemConfig.raw.revealTitle")}
        description={revealRow?.key}
        footer={
          <Button type="button" variant="outline" onClick={() => setRevealRow(null)}>
            {t("common.cancel")}
          </Button>
        }
      >
        <form
          className="grid gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            void submitReveal();
          }}
        >
          {revealError && (
            <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive">
              {revealError}
            </div>
          )}
          {revealRow?.type === "json" && (
            <div className="grid gap-1.5">
              <Label htmlFor="config-reveal-path">{t("systemConfig.raw.path")}</Label>
              <Input
                id="config-reveal-path"
                value={revealPath}
                onChange={(event) => setRevealPath(event.target.value)}
                placeholder="smtp_pass"
              />
              <p className="text-xs text-muted-foreground">{t("systemConfig.raw.pathHint")}</p>
            </div>
          )}
          <div className="flex justify-end">
            <Button type="submit" size="sm" disabled={revealing || !revealPath.trim()}>
              {revealing ? t("common.loading") : t("systemConfig.raw.reveal")}
            </Button>
          </div>
          {revealValue !== null && (
            <div className="rounded-md border bg-muted/40 p-3 font-mono text-xs break-all">{revealValue}</div>
          )}
        </form>
      </Modal>
    </div>
  );
}

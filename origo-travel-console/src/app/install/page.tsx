"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  AlertCircle,
  CheckCircle2,
  Database,
  Loader2,
  Settings2,
  ShieldCheck,
  UserPlus,
} from "lucide-react";
import { Apis } from "@/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";
import { cn } from "@/lib/utils";
import { t, tError } from "@/i18n";

interface InstallStatus {
  db_connected: boolean;
  db_label: string;
  schema_ready: boolean;
  baseline_ready: boolean;
  site_config_count: number;
  admin_count: number;
  install_token_configured: boolean;
  channel_open: boolean;
}

const inputClass =
  "h-9 rounded-md px-3 py-1 text-sm shadow-sm focus-visible:ring-1 focus-visible:ring-ring";
const buttonClass =
  "h-9 gap-2 rounded-md px-4 py-2 text-sm font-medium shadow active:not-aria-[haspopup]:translate-y-0 hover:bg-primary/90";

function InstallAlert({ title, description }: { title: string; description?: string }) {
  return (
    <div
      role="alert"
      className="relative flex w-full gap-3 rounded-lg border border-destructive/50 px-4 py-3 text-sm text-destructive"
    >
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="min-w-0 flex-1">
        <h5 className="mb-1 font-medium leading-none tracking-tight">{title}</h5>
        {description ? <div className="text-sm leading-relaxed break-words">{description}</div> : null}
      </div>
    </div>
  );
}

export default function InstallPage() {
  const router = useRouter();
  const [status, setStatus] = useState<InstallStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<"schema" | "admin" | "">("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [checkError, setCheckError] = useState<string | null>(null);
  const [validationError, setValidationError] = useState("");
  const [form, setForm] = useState({
    install_token: "",
    username: "",
    email: "",
    password: "",
    confirm_password: "",
  });

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const res = (await Apis.install.getInstallStatus()) as unknown as InstallStatus;
      setStatus(res);
      setCheckError(null);
    } catch (err) {
      setCheckError(tError({ error: err }));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const installed = (status?.admin_count ?? 0) > 0;
  const schemaReady = status?.schema_ready === true;

  async function initSchema() {
    if (!form.install_token.trim()) {
      setValidationError(t("install.tokenRequired"));
      return;
    }
    setBusy("schema");
    setErrorMessage(null);
    setValidationError("");
    try {
      await Apis.install.initInstallSchema({
        data: { install_token: form.install_token.trim() },
      });
      await refresh();
    } catch (err) {
      setErrorMessage(tError({ error: err }));
    } finally {
      setBusy("");
    }
  }

  async function createAdmin() {
    setValidationError("");
    if (!form.install_token.trim()) {
      setValidationError(t("install.tokenRequired"));
      return;
    }
    const username = form.username.trim();
    if (!/^[a-zA-Z0-9_.-]{3,64}$/.test(username)) {
      setValidationError(t("install.adminUsernameRequired"));
      return;
    }
    if (form.password.length < 8 || form.password.length > 72) {
      setValidationError(t("install.passwordRequired"));
      return;
    }
    if (form.password !== form.confirm_password) {
      setValidationError(t("install.confirmRequired"));
      return;
    }
    setBusy("admin");
    setErrorMessage(null);
    try {
      await Apis.install.createInitialAdmin({
        data: {
          install_token: form.install_token.trim(),
          username,
          password: form.password,
          confirm_password: form.confirm_password,
          ...(form.email.trim() ? { email: form.email.trim() } : {}),
        },
      });
      toast.success(t("install.adminReady", { count: 1 }));
      router.replace("/login");
    } catch (err) {
      setErrorMessage(tError({ error: err }));
      await refresh();
    } finally {
      setBusy("");
    }
  }

  return (
    <div className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-slate-950 p-4">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top,_rgba(99,102,241,0.28),_transparent_55%),radial-gradient(circle_at_bottom_right,_rgba(14,165,233,0.18),_transparent_50%)]"
      />
      <div className="relative z-10 w-full max-w-md space-y-6">
        <div className="text-center text-white">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/20">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">{t("install.title")}</h1>
          <p className="mt-1 text-sm text-slate-300">{t("install.subtitle")}</p>
        </div>

        <Card className="gap-0 rounded-xl border-white/10 bg-white/95 py-0 shadow-2xl ring-0 backdrop-blur">
          <CardContent className="space-y-5 px-6 pt-6 pb-6">
            {loading && !status ? (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" /> {t("install.checking")}
              </div>
            ) : status ? (
              <>
                <ul className="space-y-2 text-sm">
                  <li className="flex items-center gap-2">
                    {status.db_connected ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                    ) : (
                      <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
                    )}
                    <span>
                      {status.db_connected ? t("install.dbConnected") : t("install.dbUnreachable")}
                      {status.db_label ? (
                        <span className="text-muted-foreground"> · {status.db_label}</span>
                      ) : null}
                    </span>
                  </li>
                  <li className="flex items-center gap-2">
                    {status.schema_ready ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                    ) : (
                      <Database className="h-4 w-4 shrink-0 text-slate-400" />
                    )}
                    <span>{status.schema_ready ? t("install.schemaReady") : t("install.schemaNotReady")}</span>
                  </li>
                  <li className="flex items-center gap-2">
                    {status.baseline_ready ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                    ) : (
                      <Settings2 className="h-4 w-4 shrink-0 text-slate-400" />
                    )}
                    <span>
                      {status.baseline_ready
                        ? t("install.baselineReady", { count: status.site_config_count })
                        : t("install.baselineNotReady")}
                    </span>
                  </li>
                  <li className="flex items-center gap-2">
                    {installed ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                    ) : (
                      <UserPlus className="h-4 w-4 shrink-0 text-slate-400" />
                    )}
                    <span>
                      {installed
                        ? t("install.adminReady", { count: status.admin_count })
                        : t("install.adminNotReady")}
                    </span>
                  </li>
                </ul>

                {!status.install_token_configured && !installed ? (
                  <InstallAlert title={t("install.tokenMissingTitle")} description={t("install.tokenMissingDesc")} />
                ) : null}
                {validationError ? (
                  <InstallAlert title={t("install.formCheckTitle")} description={validationError} />
                ) : null}
                {errorMessage ? (
                  <InstallAlert title={t("install.installErrorTitle")} description={errorMessage} />
                ) : null}

                {installed ? (
                  <div className="space-y-3">
                    <p className="text-sm text-muted-foreground">{t("install.installedHint")}</p>
                    <Button
                      type="button"
                      className={cn(buttonClass, "w-full")}
                      onClick={() => router.replace("/login")}
                    >
                      {t("install.goLogin")}
                    </Button>
                  </div>
                ) : (
                  <form
                    noValidate
                    className="space-y-4"
                    onSubmit={(event) => {
                      event.preventDefault();
                      if (schemaReady) {
                        void createAdmin();
                      } else {
                        void initSchema();
                      }
                    }}
                  >
                    <div className="space-y-1.5">
                      <Label htmlFor="install-token">{t("install.tokenLabel")}</Label>
                      <PasswordInput
                        id="install-token"
                        size="lg"
                        className={inputClass}
                        autoComplete="off"
                        placeholder={t("install.tokenPlaceholder")}
                        value={form.install_token}
                        onChange={(event) => {
                          setForm((prev) => ({ ...prev, install_token: event.target.value }));
                          if (validationError) setValidationError("");
                        }}
                      />
                    </div>

                    {schemaReady ? (
                      <>
                        <div className="space-y-1.5">
                          <Label htmlFor="install-username">{t("install.adminUsernameLabel")}</Label>
                          <Input
                            id="install-username"
                            size="lg"
                            className={inputClass}
                            autoComplete="username"
                            placeholder={t("install.adminUsernamePlaceholder")}
                            value={form.username}
                            onChange={(event) =>
                              setForm((prev) => ({ ...prev, username: event.target.value }))
                            }
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="install-email">{t("install.adminEmailLabel")}</Label>
                          <Input
                            id="install-email"
                            size="lg"
                            className={inputClass}
                            type="email"
                            autoComplete="email"
                            placeholder={t("install.adminEmailPlaceholder")}
                            value={form.email}
                            onChange={(event) =>
                              setForm((prev) => ({ ...prev, email: event.target.value }))
                            }
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="install-password">{t("install.passwordLabel")}</Label>
                          <PasswordInput
                            id="install-password"
                            size="lg"
                            className={inputClass}
                            autoComplete="new-password"
                            value={form.password}
                            onChange={(event) =>
                              setForm((prev) => ({ ...prev, password: event.target.value }))
                            }
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="install-confirm">{t("install.confirmLabel")}</Label>
                          <PasswordInput
                            id="install-confirm"
                            size="lg"
                            className={inputClass}
                            autoComplete="new-password"
                            value={form.confirm_password}
                            onChange={(event) =>
                              setForm((prev) => ({ ...prev, confirm_password: event.target.value }))
                            }
                          />
                        </div>
                        <Button type="submit" className={cn(buttonClass, "w-full")} disabled={busy === "admin"}>
                          {busy === "admin" ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <UserPlus className="h-4 w-4" />
                          )}
                          {busy === "admin" ? t("install.createBusy") : t("install.createButton")}
                        </Button>
                      </>
                    ) : (
                      <Button
                        type="submit"
                        className={cn(buttonClass, "w-full")}
                        disabled={busy === "schema" || !status.db_connected}
                      >
                        {busy === "schema" ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Database className="h-4 w-4" />
                        )}
                        {busy === "schema" ? t("install.initBusy") : t("install.initButton")}
                      </Button>
                    )}
                  </form>
                )}
              </>
            ) : checkError ? (
              <InstallAlert title={t("install.checkErrorTitle")} description={checkError} />
            ) : null}
          </CardContent>
        </Card>

        <p className="text-center text-xs text-slate-400">
          <Link href="/login" className="text-slate-200 underline underline-offset-2">
            {t("install.backToLogin")}
          </Link>
        </p>
      </div>
    </div>
  );
}

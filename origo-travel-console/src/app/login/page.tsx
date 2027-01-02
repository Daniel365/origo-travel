"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { AlertCircle, Loader2, LogIn, ShieldCheck } from "lucide-react";
import { Apis } from "@/api";
import { EmailCodeField } from "@/components/emailCodeField";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Modal } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";
import { cn } from "@/lib/utils";
import { t, tError } from "@/i18n";
import {
  readLoginQueryCredentials,
  resolveLoginRedirect,
  validateEmailCodeLogin,
  validateForgotPassword,
  validatePasswordLogin,
} from "@/lib/login-credentials";

/** 与 origo-trek 管理端（shadcn-nuxt h-9 rounded-md）保持一致的控件尺寸与外观 */
const inputClass =
  "h-9 rounded-md px-3 py-1 text-sm shadow-sm focus-visible:ring-1 focus-visible:ring-ring";
const buttonClass =
  "h-9 gap-2 rounded-md px-4 py-2 text-sm font-medium shadow active:not-aria-[haspopup]:translate-y-0 hover:bg-primary/90";

function AuthAlert({ title, description }: { title: string; description: string }) {
  return (
    <div
      role="alert"
      className="relative flex w-full gap-3 rounded-lg border border-destructive/50 px-4 py-3 text-sm text-destructive"
    >
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="min-w-0 flex-1">
        {title ? (
          <h5 className="mb-1 font-medium leading-none tracking-tight">{title}</h5>
        ) : null}
        <div className="text-sm leading-relaxed break-words">{description}</div>
      </div>
    </div>
  );
}

function LoginPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const searchString = searchParams.toString();
  const nextTarget = useMemo(() => resolveLoginRedirect(searchString, "/"), [searchString]);
  const isDev = process.env.NODE_ENV !== "production";
  const queryCreds = useMemo(
    () => readLoginQueryCredentials(searchString, isDev),
    [searchString, isDev],
  );

  const [mode, setMode] = useState<"password" | "code">("password");
  const [form, setForm] = useState(() => ({
    username: queryCreds.username,
    password: queryCreds.password,
  }));
  const [codeForm, setCodeForm] = useState({ email: "", code: "" });
  const [validationError, setValidationError] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [codeValidationError, setCodeValidationError] = useState("");
  const [codeErrorMessage, setCodeErrorMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [codeSubmitting, setCodeSubmitting] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [loginSceneEnabled, setLoginSceneEnabled] = useState(false);
  const [resetSceneEnabled, setResetSceneEnabled] = useState(true);

  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgot, setForgot] = useState({ email: "", code: "", newPassword: "" });
  const [resetting, setResetting] = useState(false);
  const [forgotNotice, setForgotNotice] = useState<{ title: string; description: string } | null>(null);

  const autoSubmittedRef = useRef<string | null>(null);

  useEffect(() => {
    let active = true;
    Apis.email
      .getEmailStatus()
      .then((res) => {
        if (!active) return;
        const status = res as unknown as { login?: boolean; reset_password?: boolean };
        setLoginSceneEnabled(Boolean(status.login));
        setResetSceneEnabled(status.reset_password !== false);
      })
      .catch(() => {
        // 状态接口不可用时保持密码登录可用
      });
    return () => {
      active = false;
    };
  }, []);

  const performPasswordLogin = useCallback(
    async (username: string, password: string) => {
      const invalidKey = validatePasswordLogin({ username, password });
      if (invalidKey) {
        setValidationError(t(invalidKey));
        setErrorMessage(null);
        return false;
      }
      setSubmitting(true);
      setValidationError("");
      setErrorMessage(null);
      try {
        await Apis.consoleAuth.login({
          data: { username: username.trim(), password },
        });
        router.replace(nextTarget);
        return true;
      } catch (err) {
        setErrorMessage(tError({ error: err }));
        setSubmitting(false);
        return false;
      }
    },
    [nextTarget, router],
  );

  useEffect(() => {
    let active = true;
    if (queryCreds.complete) {
      const signature = `${queryCreds.username}\u0000${queryCreds.password}`;
      const timer = window.setTimeout(() => {
        if (autoSubmittedRef.current === signature) return;
        autoSubmittedRef.current = signature;
        void performPasswordLogin(queryCreds.username, queryCreds.password);
      }, 0);
      return () => {
        active = false;
        window.clearTimeout(timer);
      };
    }
    // 与 origo-trek login.vue 一致：系统尚无管理员时自动进入安装向导。
    void (async () => {
      try {
        const status = (await Apis.install.getInstallStatus()) as unknown as {
          admin_count?: number;
        };
        if (!active) return;
        if (status.admin_count === 0) {
          router.replace("/install");
          return;
        }
      } catch {
        // 安装状态检查失败不阻塞登录
      }
      if (!active) return;
      try {
        await Apis.consoleAuth.me();
        if (active) router.replace(nextTarget);
      } catch {
        if (active) setCheckingSession(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [queryCreds, nextTarget, router, performPasswordLogin]);

  async function submitPassword(event: FormEvent) {
    event.preventDefault();
    await performPasswordLogin(form.username, form.password);
  }

  async function submitEmailCode(event: FormEvent) {
    event.preventDefault();
    const invalidKey = validateEmailCodeLogin(codeForm);
    if (invalidKey) {
      setCodeValidationError(t(invalidKey));
      setCodeErrorMessage(null);
      return;
    }
    setCodeSubmitting(true);
    setCodeValidationError("");
    setCodeErrorMessage(null);
    try {
      await Apis.consoleAuth.emailLogin({
        data: { email: codeForm.email.trim().toLowerCase(), code: codeForm.code.trim() },
      });
      router.replace(nextTarget);
    } catch (err) {
      setCodeErrorMessage(tError({ error: err }));
      setCodeSubmitting(false);
    }
  }

  function openForgot() {
    setForgotNotice(null);
    const candidate =
      mode === "code"
        ? codeForm.email.trim()
        : form.username.trim().includes("@")
          ? form.username.trim()
          : "";
    setForgot((prev) => ({ ...prev, email: prev.email || candidate }));
    setForgotOpen(true);
  }

  async function submitForgot(event: FormEvent) {
    event.preventDefault();
    const invalidKey = validateForgotPassword({ ...forgot, new_password: forgot.newPassword });
    if (invalidKey) {
      setForgotNotice({ title: t("auth.formCheckTitle"), description: t(invalidKey) });
      return;
    }
    setResetting(true);
    setForgotNotice(null);
    try {
      const normalizedEmail = forgot.email.trim().toLowerCase();
      await Apis.consoleAuth.forgotPassword({
        data: {
          email: normalizedEmail,
          code: forgot.code.trim(),
          new_password: forgot.newPassword,
        },
      });
      toast.success(t("auth.forgotSuccess"));
      setForgotOpen(false);
      setForgot({ email: "", code: "", newPassword: "" });
      setMode("password");
      setForm({ username: normalizedEmail, password: "" });
    } catch (err) {
      setForgotNotice({ title: t("auth.forgotErrorTitle"), description: tError({ error: err }) });
    } finally {
      setResetting(false);
    }
  }

  const busy = mode === "password" ? submitting : codeSubmitting;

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
          <h1 className="text-2xl font-semibold tracking-tight">{t("auth.brandTitle")}</h1>
        </div>

        <Card className="gap-0 rounded-xl border-white/10 bg-white/95 py-0 shadow-2xl ring-0 backdrop-blur">
          <CardHeader className="flex flex-col gap-1.5 px-6 pt-6 pb-6">
            <CardTitle className="text-xl font-semibold">{t("auth.title")}</CardTitle>
            <CardDescription className="text-sm text-muted-foreground">{t("auth.subtitle")}</CardDescription>
          </CardHeader>
          <CardContent className="px-6 pt-0 pb-6">
            {checkingSession ? (
              <div className="mb-4 flex items-center gap-2 text-xs text-muted-foreground">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                {t("auth.checkingSession")}
              </div>
            ) : null}

            {mode === "password" ? (
              <form noValidate className="space-y-4" onSubmit={(event) => void submitPassword(event)}>
                {validationError ? (
                  <AuthAlert title={t("auth.formCheckTitle")} description={validationError} />
                ) : null}
                {errorMessage ? (
                  <AuthAlert title={t("auth.loginErrorTitle")} description={errorMessage} />
                ) : null}

                <div className="space-y-1.5">
                  <Label htmlFor="login-username">{t("auth.usernameOrEmail")}</Label>
                  <Input
                    id="login-username"
                    size="lg"
                    className={inputClass}
                    autoComplete="username"
                    placeholder={t("auth.usernamePlaceholder")}
                    disabled={submitting}
                    value={form.username}
                    onChange={(event) => {
                      setForm((prev) => ({ ...prev, username: event.target.value }));
                      if (validationError) setValidationError("");
                    }}
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="login-password">{t("auth.password")}</Label>
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      {loginSceneEnabled ? (
                        <>
                          <button
                            type="button"
                            className="hover:text-foreground hover:underline underline-offset-2"
                            onClick={() => {
                              setMode("code");
                              setValidationError("");
                              setErrorMessage(null);
                            }}
                          >
                            {t("auth.codeTab")}
                          </button>
                          <span aria-hidden="true">·</span>
                        </>
                      ) : null}
                      <button
                        type="button"
                        className="hover:text-foreground hover:underline underline-offset-2"
                        onClick={openForgot}
                      >
                        {t("auth.forgotTitle")}
                      </button>
                    </div>
                  </div>
                  <PasswordInput
                    id="login-password"
                    size="lg"
                    className={inputClass}
                    autoComplete="current-password"
                    placeholder={t("auth.passwordPlaceholder")}
                    disabled={submitting}
                    value={form.password}
                    onChange={(event) => {
                      setForm((prev) => ({ ...prev, password: event.target.value }));
                      if (validationError) setValidationError("");
                    }}
                  />
                </div>

                <Button type="submit" className={cn(buttonClass, "w-full")} disabled={submitting}>
                  {submitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <LogIn className="h-4 w-4" />
                  )}
                  {submitting ? t("auth.submitting") : t("auth.submit")}
                </Button>
              </form>
            ) : (
              <form noValidate className="space-y-4" onSubmit={(event) => void submitEmailCode(event)}>
                {codeValidationError ? (
                  <AuthAlert title={t("auth.formCheckTitle")} description={codeValidationError} />
                ) : null}
                {codeErrorMessage ? (
                  <AuthAlert title={t("auth.loginErrorTitle")} description={codeErrorMessage} />
                ) : null}

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="login-email">{t("auth.emailLoginEmail")}</Label>
                    <button
                      type="button"
                      className="text-xs text-muted-foreground hover:text-foreground hover:underline underline-offset-2"
                      onClick={() => {
                        setMode("password");
                        setCodeValidationError("");
                        setCodeErrorMessage(null);
                      }}
                    >
                      {t("auth.switchToPassword")}
                    </button>
                  </div>
                  <Input
                    id="login-email"
                    size="lg"
                    className={inputClass}
                    type="email"
                    autoComplete="email"
                    placeholder={t("auth.emailPlaceholder")}
                    disabled={codeSubmitting}
                    value={codeForm.email}
                    onChange={(event) => {
                      setCodeForm((prev) => ({ ...prev, email: event.target.value }));
                      if (codeValidationError) setCodeValidationError("");
                    }}
                  />
                </div>

                <EmailCodeField
                  id="login-email-code"
                  label={t("auth.emailLoginCode")}
                  size="lg"
                  inputClassName={inputClass}
                  buttonClassName={cn(buttonClass, "shadow-sm")}
                  email={codeForm.email}
                  type="login"
                  code={codeForm.code}
                  disabled={codeSubmitting}
                  onCodeChange={(code) => {
                    setCodeForm((prev) => ({ ...prev, code }));
                    if (codeValidationError) setCodeValidationError("");
                  }}
                  onError={(message) => setCodeErrorMessage(message || null)}
                />

                <Button type="submit" className={cn(buttonClass, "w-full")} disabled={codeSubmitting}>
                  {codeSubmitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <LogIn className="h-4 w-4" />
                  )}
                  {codeSubmitting ? t("auth.submitting") : t("auth.submit")}
                </Button>
              </form>
            )}

            <p className="mt-4 text-xs leading-relaxed text-muted-foreground">{t("auth.securityNote")}</p>
          </CardContent>
        </Card>

        <p className="text-center text-xs text-slate-400">
          {t("auth.installHint")}
          <Link href="/install" className="text-slate-200 underline underline-offset-2">
            {t("auth.installLink")}
          </Link>
        </p>
      </div>

      <Modal
        open={forgotOpen}
        onOpenChange={(open) => {
          setForgotOpen(open);
          if (!open) setForgotNotice(null);
        }}
        title={t("auth.forgotTitle")}
        description={t("auth.forgotDescription")}
        footer={
          <>
            <Button type="button" variant="outline" onClick={() => setForgotOpen(false)} disabled={resetting}>
              {t("auth.forgotBack")}
            </Button>
            <Button
              type="submit"
              form="console-forgot-form"
              disabled={resetting || !resetSceneEnabled}
            >
              {resetting ? t("auth.forgotSubmitting") : t("auth.forgotSubmit")}
            </Button>
          </>
        }
      >
        <form id="console-forgot-form" noValidate className="grid gap-3" onSubmit={(event) => void submitForgot(event)}>
          {forgotNotice ? <AuthAlert title={forgotNotice.title} description={forgotNotice.description} /> : null}
          {!resetSceneEnabled ? (
            <p className="text-xs text-muted-foreground">{t("auth.forgotDisabledHint")}</p>
          ) : null}
          <div className="grid gap-1.5">
            <Label htmlFor="forgot-email">{t("auth.forgotEmail")}</Label>
            <Input
              id="forgot-email"
              type="email"
              autoComplete="email"
              placeholder={t("auth.emailPlaceholder")}
              value={forgot.email}
              onChange={(event) => setForgot((prev) => ({ ...prev, email: event.target.value }))}
            />
          </div>
          <EmailCodeField
            id="forgot-code"
            label={t("auth.forgotCode")}
            email={forgot.email}
            type="reset_password"
            code={forgot.code}
            onCodeChange={(code) => setForgot((prev) => ({ ...prev, code }))}
            onError={(message) => {
              setForgotNotice(message ? { title: "", description: message } : null);
            }}
          />
          <div className="grid gap-1.5">
            <Label htmlFor="forgot-new-password">{t("auth.forgotNewPassword")}</Label>
            <PasswordInput
              id="forgot-new-password"
              autoComplete="new-password"
              value={forgot.newPassword}
              onChange={(event) => setForgot((prev) => ({ ...prev, newPassword: event.target.value }))}
            />
            <p className="text-xs text-muted-foreground">{t("auth.forgotNewPasswordHint")}</p>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-slate-950" />}>
      <LoginPageInner />
    </Suspense>
  );
}

"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Apis } from "@/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Modal } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";
import { t, tError } from "@/i18n";

interface LoginFieldDef {
  name: "username" | "password";
  labelKey: string;
  type: "text" | "password";
  autoComplete: string;
}

const loginFields: readonly LoginFieldDef[] = [
  { name: "username", labelKey: "auth.username", type: "text", autoComplete: "username" },
  { name: "password", labelKey: "auth.password", type: "password", autoComplete: "current-password" },
];

class RedirectTarget {
  static read(): string {
    const next = new URLSearchParams(window.location.search).get("next");
    if (next && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/login")) {
      return next;
    }
    return "/";
  }
}

export default function LoginPage() {
  const router = useRouter();
  const [values, setValues] = useState({ username: "", password: "" });
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgot, setForgot] = useState({ email: "", code: "", newPassword: "" });
  const [devCode, setDevCode] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const [sendingCode, setSendingCode] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [forgotError, setForgotError] = useState<string | null>(null);

  useEffect(() => {
    if (cooldown <= 0) {
      return;
    }
    const timer = window.setTimeout(() => setCooldown((prev) => Math.max(0, prev - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  function changeValue(name: LoginFieldDef["name"], value: string) {
    setValues((prev) => ({ ...prev, [name]: value }));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await Apis.consoleAuth.login({ data: { username: values.username.trim(), password: values.password } });
      router.replace(RedirectTarget.read());
    } catch (err) {
      setError(tError({ error: err }));
      setLoading(false);
    }
  }

  function openForgot() {
    setForgotError(null);
    const prefilled = values.username.includes("@") ? values.username : "";
    setForgot((prev) => ({ ...prev, email: prev.email || prefilled }));
    setForgotOpen(true);
  }

  async function sendResetCode() {
    const email = forgot.email.trim().toLowerCase();
    if (!email) {
      return;
    }
    setSendingCode(true);
    setForgotError(null);
    try {
      const result = await Apis.email.sendCode({ data: { email, type: "reset_password" } });
      setDevCode(result.devCode ?? null);
      setCooldown(result.expiresIn > 0 ? Math.min(60, result.expiresIn) : 60);
    } catch (err) {
      setForgotError(tError({ error: err }));
    } finally {
      setSendingCode(false);
    }
  }

  async function submitForgot(event: FormEvent) {
    event.preventDefault();
    setResetting(true);
    setForgotError(null);
    try {
      await Apis.consoleAuth.forgotPassword({
        data: {
          email: forgot.email.trim().toLowerCase(),
          code: forgot.code.trim(),
          newPassword: forgot.newPassword,
        },
      });
      toast.success(t("auth.forgotSuccess"));
      setForgotOpen(false);
      setForgot({ email: "", code: "", newPassword: "" });
      setDevCode(null);
      setCooldown(0);
      setValues((prev) => ({ ...prev, password: "" }));
    } catch (err) {
      setForgotError(tError({ error: err }));
    } finally {
      setResetting(false);
    }
  }

  let submitText = t("auth.submit");
  if (loading) {
    submitText = t("auth.submitting");
  }

  return (
    <div className="flex flex-1 items-center justify-center bg-muted/30 p-6">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle className="text-base">{t("auth.title")}</CardTitle>
          <CardDescription>{t("auth.subtitle")}</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={submit} className="space-y-4">
            {error && (
              <div className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
                {error}
              </div>
            )}
            {loginFields.map((field, index) => (
              <div key={field.name} className="space-y-1.5">
                <Label htmlFor={field.name}>{t(field.labelKey)}</Label>
                {field.type === "password" ? (
                  <PasswordInput
                    id={field.name}
                    autoComplete={field.autoComplete}
                    autoFocus={index === 0}
                    required
                    value={values[field.name]}
                    onChange={(event) => changeValue(field.name, event.target.value)}
                  />
                ) : (
                  <Input
                    id={field.name}
                    type={field.type}
                    autoComplete={field.autoComplete}
                    autoFocus={index === 0}
                    required
                    value={values[field.name]}
                    onChange={(event) => changeValue(field.name, event.target.value)}
                  />
                )}
              </div>
            ))}
            <Button type="submit" className="w-full" disabled={loading}>
              {submitText}
            </Button>
            <div className="text-center">
              <Button type="button" variant="link" size="sm" onClick={openForgot}>
                {t("auth.forgotTitle")}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Modal
        open={forgotOpen}
        onOpenChange={(open) => {
          setForgotOpen(open);
          if (!open) {
            setForgotError(null);
          }
        }}
        title={t("auth.forgotTitle")}
        description={t("auth.forgotDescription")}
        footer={
          <>
            <Button type="button" variant="outline" onClick={() => setForgotOpen(false)} disabled={resetting}>
              {t("auth.forgotBack")}
            </Button>
            <Button type="submit" form="console-forgot-form" disabled={resetting}>
              {resetting ? t("auth.forgotSubmitting") : t("auth.forgotSubmit")}
            </Button>
          </>
        }
      >
        <form
          id="console-forgot-form"
          className="grid gap-3"
          onSubmit={(event) => void submitForgot(event)}
        >
          {forgotError && (
            <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive">
              {forgotError}
            </div>
          )}
          <div className="grid gap-1.5">
            <Label htmlFor="forgot-email">{t("auth.forgotEmail")}</Label>
            <div className="flex gap-2">
              <Input
                id="forgot-email"
                type="email"
                autoComplete="email"
                required
                value={forgot.email}
                onChange={(event) => setForgot((prev) => ({ ...prev, email: event.target.value }))}
              />
              <Button
                type="button"
                variant="outline"
                disabled={sendingCode || cooldown > 0 || !forgot.email.trim()}
                onClick={() => void sendResetCode()}
              >
                {sendingCode
                  ? t("auth.sendingCode")
                  : cooldown > 0
                    ? t("auth.codeResendIn", { seconds: cooldown })
                    : t("auth.sendCode")}
              </Button>
            </div>
            {devCode && (
              <p className="text-xs text-muted-foreground">
                {t("auth.devCodeHint", { code: devCode })}
              </p>
            )}
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="forgot-code">{t("auth.forgotCode")}</Label>
            <Input
              id="forgot-code"
              inputMode="numeric"
              maxLength={6}
              required
              value={forgot.code}
              onChange={(event) => setForgot((prev) => ({ ...prev, code: event.target.value }))}
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="forgot-new-password">{t("auth.forgotNewPassword")}</Label>
            <PasswordInput
              id="forgot-new-password"
              autoComplete="new-password"
              required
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

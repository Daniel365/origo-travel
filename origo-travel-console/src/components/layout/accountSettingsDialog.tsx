"use client";

import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Apis } from "@/api";
import { EmailCodeField } from "@/components/emailCodeField";
import { ErrorNotice } from "@/components/business/errorNotice";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";
import { t } from "@/i18n";
import { useProfile, useProfileActions } from "./authGuard";

export function AccountSettingsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return <AccountSettingsDialogInner key={open ? "open" : "closed"} open={open} onOpenChange={onOpenChange} />;
}

function AccountSettingsDialogInner({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const profile = useProfile();
  const setProfile = useProfileActions();

  const [passwordForm, setPasswordForm] = useState({ currentPassword: "", newPassword: "", confirmPassword: "" });
  const [changingPassword, setChangingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<unknown>(null);
  const [passwordTip, setPasswordTip] = useState<string | null>(null);

  const [bind, setBind] = useState({ email: profile.email ?? "", code: "" });
  const [binding, setBinding] = useState(false);
  const [bindError, setBindError] = useState<unknown>(null);

  async function submitPassword(event: FormEvent) {
    event.preventDefault();
    setPasswordTip(null);
    setPasswordError(null);
    if (passwordForm.newPassword.length < 8 || passwordForm.newPassword.length > 72) {
      setPasswordTip(t("auth.passwordTooShort"));
      return;
    }
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      setPasswordTip(t("auth.passwordMismatch"));
      return;
    }
    setChangingPassword(true);
    try {
      await Apis.consoleAuth.changePassword({
        data: {
          current_password: passwordForm.currentPassword,
          new_password: passwordForm.newPassword,
        },
      });
      setPasswordForm({ currentPassword: "", newPassword: "", confirmPassword: "" });
      toast.success(t("auth.changePasswordSuccess"));
    } catch (err) {
      setPasswordError(err);
    } finally {
      setChangingPassword(false);
    }
  }

  async function submitBind(event: FormEvent) {
    event.preventDefault();
    setBinding(true);
    setBindError(null);
    try {
      const next = await Apis.consoleAuth.bindEmail({
        data: { email: bind.email.trim().toLowerCase(), code: bind.code.trim() },
      });
      setProfile(next);
      setBind((prev) => ({ ...prev, code: "" }));
      toast.success(t("auth.bindEmailSuccess"));
    } catch (err) {
      setBindError(err);
    } finally {
      setBinding(false);
    }
  }

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      closable={!(changingPassword || binding)}
      className="sm:max-w-lg"
      title={t("auth.accountSettings")}
      description={t("auth.accountSettingsDescription")}
      footer={
        <Button type="button" variant="outline" disabled={changingPassword || binding} onClick={() => onOpenChange(false)}>
          {t("common.close")}
        </Button>
      }
    >
      <div className="grid gap-6">
        <form id="console-change-password-form" className="grid gap-3" onSubmit={(event) => void submitPassword(event)}>
          <div>
            <h3 className="text-sm font-semibold">{t("auth.passwordSectionTitle")}</h3>
            <p className="mt-0.5 text-xs text-muted-foreground">{t("auth.passwordSectionDescription")}</p>
          </div>
          {passwordError !== null && <ErrorNotice error={passwordError} compact />}
          {passwordTip && <p className="text-xs text-destructive">{passwordTip}</p>}
          <div className="grid gap-1.5">
            <Label htmlFor="account-current-password" required>{t("auth.currentPassword")}</Label>
            <PasswordInput
              id="account-current-password"
              autoComplete="current-password"
              required
              maxLength={72}
              placeholder={t("auth.currentPasswordPlaceholder")}
              value={passwordForm.currentPassword}
              onChange={(event) => setPasswordForm((prev) => ({ ...prev, currentPassword: event.target.value }))}
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="account-new-password" required>{t("auth.forgotNewPassword")}</Label>
              <PasswordInput
                id="account-new-password"
                autoComplete="new-password"
                required
                minLength={8}
                maxLength={72}
                placeholder={t("auth.newPasswordPlaceholder")}
                value={passwordForm.newPassword}
                onChange={(event) => setPasswordForm((prev) => ({ ...prev, newPassword: event.target.value }))}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="account-confirm-password" required>{t("auth.confirmPassword")}</Label>
              <PasswordInput
                id="account-confirm-password"
                autoComplete="new-password"
                required
                minLength={8}
                maxLength={72}
                placeholder={t("auth.confirmPasswordPlaceholder")}
                value={passwordForm.confirmPassword}
                onChange={(event) => setPasswordForm((prev) => ({ ...prev, confirmPassword: event.target.value }))}
              />
            </div>
          </div>
          <div className="flex justify-end">
            <Button type="submit" disabled={changingPassword}>
              {changingPassword ? t("auth.changePasswordSubmitting") : t("auth.changePassword")}
            </Button>
          </div>
        </form>

        <div className="h-px bg-border" />

        <form id="console-bind-email-form" className="grid gap-3" onSubmit={(event) => void submitBind(event)}>
          <div>
            <h3 className="text-sm font-semibold">{t("auth.emailSectionTitle")}</h3>
            <p className="mt-0.5 text-xs text-muted-foreground">{t("auth.emailSectionDescription")}</p>
          </div>
          {bindError !== null && <ErrorNotice error={bindError} compact />}
          <div className="grid gap-1.5">
            <Label htmlFor="account-bind-email" required>{t("auth.forgotEmail")}</Label>
            <Input
              id="account-bind-email"
              type="email"
              autoComplete="email"
              required
              value={bind.email}
              onChange={(event) => setBind((prev) => ({ ...prev, email: event.target.value }))}
            />
          </div>
          <EmailCodeField
            id="account-bind-code"
            label={t("auth.forgotCode")}
            labelRequired
            email={bind.email}
            type="bind_email"
            code={bind.code}
            onCodeChange={(code) => setBind((prev) => ({ ...prev, code }))}
            onError={(message, rawError) => setBindError(rawError ?? message)}
          />
          <div className="flex justify-end">
            <Button type="submit" disabled={binding}>
              {binding ? t("common.saving") : t("auth.saveEmail")}
            </Button>
          </div>
        </form>
      </div>
    </Modal>
  );
}

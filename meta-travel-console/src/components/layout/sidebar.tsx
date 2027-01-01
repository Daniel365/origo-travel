"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { usePathname, useRouter } from "next/navigation";
import { LogOut, Mail } from "lucide-react";
import { toast } from "sonner";
import { Apis } from "@/api";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { navGroups, type NavItem } from "@/config/nav";
import { t, tEnum, tError } from "@/i18n";
import { cn } from "@/lib/utils";
import { useProfile, useProfileActions } from "./authGuard";

function isActive({ item, pathname }: { item: NavItem; pathname: string }): boolean {
  if (item.exact) {
    return pathname === item.href;
  }
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const profile = useProfile();
  const setProfile = useProfileActions();
  const [bindOpen, setBindOpen] = useState(false);
  const [bind, setBind] = useState({ email: "", code: "" });
  const [devCode, setDevCode] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const [sendingCode, setSendingCode] = useState(false);
  const [binding, setBinding] = useState(false);
  const [bindError, setBindError] = useState<string | null>(null);

  useEffect(() => {
    if (cooldown <= 0) {
      return;
    }
    const timer = window.setTimeout(() => setCooldown((prev) => Math.max(0, prev - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  async function logout() {
    try {
      await Apis.consoleAuth.logout();
    } catch {
      // 退出接口失败也照常回登录页，cookie 由服务端过期
    }
    toast.success(t("auth.loggedOut"));
    router.replace("/login");
  }

  function openBind() {
    setBind({ email: profile.email ?? "", code: "" });
    setDevCode(null);
    setCooldown(0);
    setBindError(null);
    setBindOpen(true);
  }

  async function sendBindCode() {
    const email = bind.email.trim().toLowerCase();
    if (!email) {
      return;
    }
    setSendingCode(true);
    setBindError(null);
    try {
      const result = await Apis.email.sendCode({ data: { email, type: "bind_email" } });
      setDevCode(result.devCode ?? null);
      setCooldown(result.expiresIn > 0 ? Math.min(60, result.expiresIn) : 60);
    } catch (err) {
      setBindError(tError({ error: err }));
    } finally {
      setSendingCode(false);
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
      toast.success(t("auth.bindEmailSuccess"));
      setBindOpen(false);
    } catch (err) {
      setBindError(tError({ error: err }));
    } finally {
      setBinding(false);
    }
  }

  return (
    <aside className="flex w-14 shrink-0 flex-col border-r bg-sidebar text-sidebar-foreground md:w-56">
      <div className="flex h-12 items-center gap-2 border-b px-3">
        <span className="flex size-7 items-center justify-center rounded-md bg-primary text-xs font-semibold text-primary-foreground">
          {t("app.brandShort")}
        </span>
        <span className="hidden text-sm font-semibold md:inline">{t("app.brand")}</span>
      </div>
      <nav className="flex flex-1 flex-col overflow-y-auto px-2 py-3" aria-label="后台菜单">
        {navGroups.map((group, groupIndex) => (
          <div key={group.labelKey} className="mb-4 last:mb-0">
            <div className="px-2 pb-1.5 text-[11px] font-medium text-muted-foreground/70 md:block hidden">
              {t(group.labelKey)}
            </div>
            {groupIndex > 0 && <div className="mx-2 mb-2 hidden h-px bg-border md:hidden" />}
            <div className="flex flex-col gap-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = isActive({ item, pathname });
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    title={t(item.labelKey)}
                    className={cn(
                      "flex h-8 items-center gap-2 rounded-md px-2 text-sm text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                      active && "bg-sidebar-accent font-medium text-sidebar-accent-foreground",
                    )}
                  >
                    <Icon className="size-4 shrink-0" />
                    <span className="hidden truncate md:inline">{t(item.labelKey)}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>
      <div className="border-t p-2">
        <div className="hidden px-2 pb-2 text-xs md:block">
          <div className="truncate font-medium">{profile.username}</div>
          <div className="text-muted-foreground">{tEnum({ name: "consoleRole", value: profile.role })}</div>
          <div className="mt-1 flex items-center gap-1 text-muted-foreground">
            <Mail className="size-3 shrink-0" />
            <span className="truncate">
              {profile.emailBound ? profile.email : t("auth.emailUnbound")}
            </span>
          </div>
          <Button
            variant="link"
            size="xs"
            className="mt-1 h-auto px-0"
            onClick={openBind}
          >
            {t("auth.bindEmail")}
          </Button>
        </div>
        <Button
          variant="ghost"
          size="sm"
          className="w-full justify-start md:hidden"
          onClick={openBind}
          title={t("auth.bindEmail")}
        >
          <Mail />
        </Button>
        <Button variant="ghost" size="sm" className="w-full justify-start" onClick={logout} title={t("nav.logout")}>
          <LogOut />
          <span className="hidden md:inline">{t("nav.logout")}</span>
        </Button>
      </div>

      <Modal
        open={bindOpen}
        onOpenChange={(open) => {
          setBindOpen(open);
          if (!open) {
            setBindError(null);
          }
        }}
        title={t("auth.bindEmailTitle")}
        description={t("auth.bindEmailDescription")}
        footer={
          <>
            <Button type="button" variant="outline" onClick={() => setBindOpen(false)} disabled={binding}>
              {t("common.cancel")}
            </Button>
            <Button type="submit" form="console-bind-email-form" disabled={binding}>
              {binding ? t("common.saving") : t("common.save")}
            </Button>
          </>
        }
      >
        <form id="console-bind-email-form" className="grid gap-3" onSubmit={(event) => void submitBind(event)}>
          {bindError && (
            <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive">
              {bindError}
            </div>
          )}
          <div className="grid gap-1.5">
            <Label htmlFor="bind-email">{t("auth.forgotEmail")}</Label>
            <div className="flex gap-2">
              <Input
                id="bind-email"
                type="email"
                autoComplete="email"
                required
                value={bind.email}
                onChange={(event) => setBind((prev) => ({ ...prev, email: event.target.value }))}
              />
              <Button
                type="button"
                variant="outline"
                disabled={sendingCode || cooldown > 0 || !bind.email.trim()}
                onClick={() => void sendBindCode()}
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
            <Label htmlFor="bind-code">{t("auth.forgotCode")}</Label>
            <Input
              id="bind-code"
              inputMode="numeric"
              maxLength={6}
              required
              value={bind.code}
              onChange={(event) => setBind((prev) => ({ ...prev, code: event.target.value }))}
            />
          </div>
        </form>
      </Modal>
    </aside>
  );
}

"use client";

import { useRouter } from "next/navigation";
import { LogOut, Settings2 } from "lucide-react";
import { toast } from "sonner";
import { Apis } from "@/api";
import { Badge } from "@/components/ui/badge";
import { t, tEnum } from "@/i18n";
import { cn } from "@/lib/utils";

/** 图1 身份卡片：第一行 用户名 + 角色胶囊，第二行邮箱纯文本（不带信封图标） */
export function UserIdentityCard({
  username,
  role,
  email,
  email_bound,
  className,
}: {
  username: string;
  role: string;
  email?: string | null;
  email_bound: boolean;
  className?: string;
}) {
  const emailText = email_bound && email ? email : t("auth.emailUnbound");
  return (
    <div className={cn("min-w-0 text-xs", className)}>
      <div className="flex items-center justify-between gap-2">
        <span className="truncate font-medium text-foreground" title={username}>
          {username}
        </span>
        <Badge variant={role === "admin" ? "default" : "secondary"} className="h-4 shrink-0 px-1.5 text-[10px]">
          {tEnum({ name: "consoleRole", value: role })}
        </Badge>
      </div>
      <p className="mt-1 truncate leading-4 text-muted-foreground" title={emailText}>
        {emailText}
      </p>
    </div>
  );
}

/** 图1 展开后的账户操作区：账号配置 + 退出登录 */
export function AccountMenuActions({
  onClose,
  onOpenAccountSettings,
}: {
  onClose: () => void;
  onOpenAccountSettings: () => void;
}) {
  const router = useRouter();

  async function logout() {
    onClose();
    try {
      await Apis.consoleAuth.logout();
    } catch {
      // cookie 由服务端过期，失败也照常回登录页
    }
    toast.success(t("auth.loggedOut"));
    router.replace("/login");
  }

  return (
    <>
      <div className="my-1 h-px bg-border" />
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onClose();
          onOpenAccountSettings();
        }}
        className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-accent"
      >
        <Settings2 className="size-3.5 text-muted-foreground" />
        {t("auth.accountSettings")}
      </button>
      <button
        type="button"
        role="menuitem"
        onClick={() => void logout()}
        className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-destructive hover:bg-destructive/10"
      >
        <LogOut className="size-3.5" />
        {t("nav.logout")}
      </button>
    </>
  );
}

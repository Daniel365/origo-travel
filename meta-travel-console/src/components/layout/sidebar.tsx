"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/api/client";
import { Button } from "@/components/ui/button";
import { navGroups, type NavItem } from "@/config/nav";
import { t, tEnum } from "@/i18n";
import { cn } from "@/lib/utils";
import { useProfile } from "./authGuard";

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

  async function logout() {
    try {
      await api.auth.logout();
    } catch {
      // 退出接口失败也照常回登录页，cookie 由服务端过期
    }
    toast.success(t("auth.loggedOut"));
    router.replace("/login");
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
        </div>
        <Button variant="ghost" size="sm" className="w-full justify-start" onClick={logout} title={t("nav.logout")}>
          <LogOut />
          <span className="hidden md:inline">{t("nav.logout")}</span>
        </Button>
      </div>
    </aside>
  );
}

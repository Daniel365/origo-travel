"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { ChevronDown, X } from "lucide-react";
import {
  activeNavFor,
  defaultOpenGroups,
  navGroups,
  visibleNavGroups,
  withActiveGroupOpen,
  type NavGroup,
} from "@/config/nav";
import { t } from "@/i18n";
import { cn } from "@/lib/utils";
import { AccountMenuActions, UserIdentityCard } from "./accountMenu";
import { AccountSettingsDialog } from "./accountSettingsDialog";
import { useProfile } from "./authGuard";

interface SidebarProps {
  collapsed: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

/** 左下角身份卡片：与顶栏账户菜单同一套逻辑（展开向上弹出，收起时向右飞出） */
function SidebarAccountBlock({ hideLabels }: { hideLabels: boolean }) {
  const profile = useProfile();
  const [open, setOpen] = useState(false);
  const [accountSettingsOpen, setAccountSettingsOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    function onPointerDown(event: PointerEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }
    document.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative shrink-0 border-t p-3">
      {hideLabels ? (
        <div className="flex justify-center">
          <button
            type="button"
            aria-haspopup="menu"
            aria-expanded={open}
            aria-label={t("topbar.accountMenu")}
            title={`${profile.username}`}
            onClick={() => setOpen((prev) => !prev)}
            className={cn(
              "flex size-8 items-center justify-center rounded-full text-xs font-medium transition-colors",
              open ? "bg-primary text-primary-foreground" : "bg-muted hover:bg-sidebar-accent",
            )}
          >
            {profile.username.slice(0, 1).toUpperCase()}
          </button>
        </div>
      ) : (
        <button
          type="button"
          aria-haspopup="menu"
          aria-expanded={open}
          aria-label={t("topbar.accountMenu")}
          onClick={() => setOpen((prev) => !prev)}
          className={cn(
            "block w-full rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-sidebar-accent",
            open && "bg-sidebar-accent",
          )}
        >
          <UserIdentityCard
            username={profile.username}
            role={profile.role}
            email={profile.email}
            email_bound={profile.email_bound}
          />
        </button>
      )}

      {open && (
        <div
          role="menu"
          aria-label={t("topbar.accountMenu")}
          className={cn(
            "absolute z-40 rounded-lg border bg-popover p-1.5 text-xs text-popover-foreground shadow-lg",
            hideLabels ? "bottom-0 left-full ml-2 w-60" : "right-3 bottom-full left-3 mb-2",
          )}
        >
          <div className="px-2 py-1.5">
            <UserIdentityCard
              username={profile.username}
              role={profile.role}
              email={profile.email}
              email_bound={profile.email_bound}
            />
          </div>
          <AccountMenuActions onClose={() => setOpen(false)} onOpenAccountSettings={() => setAccountSettingsOpen(true)} />
        </div>
      )}

      <AccountSettingsDialog open={accountSettingsOpen} onOpenChange={setAccountSettingsOpen} />
    </div>
  );
}

function SidebarBody({
  collapsed,
  isMobile = false,
  onCloseMobile,
  openMap,
  onToggleGroup,
  onNavigate,
}: {
  collapsed: boolean;
  isMobile?: boolean;
  onCloseMobile?: () => void;
  openMap: Record<string, boolean>;
  onToggleGroup: (key: string) => void;
  onNavigate: () => void;
}) {
  const pathname = usePathname();
  const profile = useProfile();
  const groups = useMemo(() => visibleNavGroups(profile.role), [profile.role]);
  const activeItem = activeNavFor({ pathname, groups });
  const hideLabels = collapsed && !isMobile;

  return (
    <>
      <div className="flex h-12 shrink-0 items-center justify-between gap-2 border-b px-3">
        <Link href="/" onClick={onNavigate} className="flex min-w-0 items-center gap-2">
          <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-primary text-xs font-semibold text-primary-foreground">
            {t("app.brandShort")}
          </span>
          {!hideLabels && (
            <span className="flex min-w-0 flex-col leading-tight">
              <span className="truncate text-sm font-semibold">{t("app.brandZh")}</span>
              <span className="truncate text-[11px] font-normal text-muted-foreground">{t("app.brand")}</span>
            </span>
          )}
        </Link>
        {isMobile && (
          <button
            type="button"
            aria-label={t("common.closeMenu")}
            onClick={onCloseMobile}
            className="flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-sidebar-accent hover:text-foreground"
          >
            <X className="size-4" />
          </button>
        )}
      </div>

      <nav className="flex flex-1 flex-col overflow-y-auto px-2 py-3" aria-label="后台菜单">
        {groups.map((group: NavGroup, groupIndex: number) => {
          const isOpen = hideLabels || openMap[group.key] !== false;
          return (
            <div key={group.key} className="mb-3 last:mb-0">
              {!hideLabels ? (
                <button
                  type="button"
                  onClick={() => onToggleGroup(group.key)}
                  aria-expanded={isOpen}
                  className="mb-1.5 flex w-full items-center justify-between rounded-md px-2 py-1.5 text-sm font-semibold text-foreground/90 transition-colors hover:bg-sidebar-accent hover:text-foreground"
                >
                  <span>{t(group.labelKey)}</span>
                  <ChevronDown className={cn("size-4 text-muted-foreground transition-transform", !isOpen && "-rotate-90")} />
                </button>
              ) : (
                groupIndex > 0 && <div className="mx-1.5 mb-2 h-px bg-border" />
              )}
              {isOpen && (
                <div className="flex flex-col gap-0.5">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const active = activeItem?.href === item.href;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={onNavigate}
                        title={t(item.labelKey)}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "flex h-8 items-center gap-2 rounded-md pr-2 pl-3 text-[13px] text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                          active && "bg-sidebar-accent font-medium text-foreground shadow-xs ring-1 ring-border/60",
                          hideLabels && "justify-center px-0",
                        )}
                      >
                        <Icon className={cn("size-4 shrink-0", active && "text-primary")} />
                        {!hideLabels && <span className="truncate">{t(item.labelKey)}</span>}
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      <SidebarAccountBlock hideLabels={hideLabels} />
    </>
  );
}

export function Sidebar({ collapsed, mobileOpen, onCloseMobile }: SidebarProps) {
  const pathname = usePathname();
  const profile = useProfile();
  const groups = useMemo(() => visibleNavGroups(profile.role), [profile.role]);
  const [openOverrides, setOpenOverrides] = useState<Record<string, boolean>>({});

  const openMap = useMemo(() => {
    const defaults = defaultOpenGroups(navGroups);
    const merged: Record<string, boolean> = {};
    for (const group of groups) {
      merged[group.key] = openOverrides[group.key] ?? defaults[group.key] ?? true;
    }
    return withActiveGroupOpen({ openMap: merged, pathname, groups });
  }, [openOverrides, groups, pathname]);

  useEffect(() => {
    if (!mobileOpen) {
      return;
    }
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onCloseMobile();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [mobileOpen, onCloseMobile]);

  function toggleGroup(key: string) {
    const isOpenNow = openMap[key] !== false;
    setOpenOverrides((prev) => ({ ...prev, [key]: !isOpenNow }));
  }

  return (
    <>
      <aside
        className={cn(
          "hidden shrink-0 flex-col border-r bg-sidebar text-sidebar-foreground transition-[width] duration-200 md:flex",
          collapsed ? "w-16" : "w-60",
        )}
      >
        <SidebarBody
          collapsed={collapsed}
          openMap={openMap}
          onToggleGroup={toggleGroup}
          onNavigate={() => undefined}
        />
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-xs" onClick={onCloseMobile} />
          <aside className="relative flex h-full w-64 flex-col bg-sidebar text-sidebar-foreground shadow-2xl">
            <SidebarBody
              collapsed={false}
              isMobile
              onCloseMobile={onCloseMobile}
              openMap={openMap}
              onToggleGroup={toggleGroup}
              onNavigate={onCloseMobile}
            />
          </aside>
        </div>
      )}
    </>
  );
}

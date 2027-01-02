"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type RefObject,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  Check,
  ChevronDown,
  ChevronRight,
  Menu,
  Monitor,
  Moon,
  PanelLeft,
  Search,
  Sun,
  type LucideIcon,
} from "lucide-react";
import { useTheme } from "next-themes";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { activeNavFor, navBreadcrumbs, visibleNavGroups, type NavGroup } from "@/config/nav";
import { t } from "@/i18n";
import { cn } from "@/lib/utils";
import { AccountMenuActions, UserIdentityCard } from "./accountMenu";
import { AccountSettingsDialog } from "./accountSettingsDialog";
import { useProfile } from "./authGuard";
import { useClientReady } from "@/hooks/useClientReady";

interface TopbarProps {
  collapsed: boolean;
  onToggleMobile: () => void;
  onToggleCollapsed: () => void;
}

interface MenuSearchEntry {
  href: string;
  labelKey: string;
  descriptionKey: string;
  icon: LucideIcon;
  groupLabel: string;
}

function searchMenus(groups: readonly NavGroup[], query: string, limit: number): MenuSearchEntry[] {
  const q = query.trim().toLowerCase();
  const entries: MenuSearchEntry[] = [];
  for (const group of groups) {
    const groupLabel = t(group.labelKey);
    for (const item of group.items) {
      if (
        q &&
        !t(item.labelKey).toLowerCase().includes(q) &&
        !t(item.descriptionKey).toLowerCase().includes(q) &&
        !groupLabel.toLowerCase().includes(q)
      ) {
        continue;
      }
      entries.push({
        href: item.href,
        labelKey: item.labelKey,
        descriptionKey: item.descriptionKey,
        icon: item.icon,
        groupLabel,
      });
    }
  }
  return entries.slice(0, limit);
}

function MenuSearchList({
  results,
  activeIndex,
  pathname,
  listRef,
  onActiveIndexChange,
  onSelect,
}: {
  results: readonly MenuSearchEntry[];
  activeIndex: number;
  pathname: string;
  listRef?: RefObject<HTMLDivElement | null>;
  onActiveIndexChange: (index: number) => void;
  onSelect: (href: string) => void;
}) {
  return (
    <>
      {results.length > 0 ? (
        <div ref={listRef} role="listbox" aria-label={t("topbar.searchTrigger")} className="max-h-80 overflow-y-auto py-1">
          {results.map((item, index) => {
            const showGroup = index === 0 || results[index - 1].groupLabel !== item.groupLabel;
            const Icon = item.icon;
            const active = index === activeIndex;
            const isCurrent = pathname === item.href;
            return (
              <div key={item.href}>
                {showGroup && (
                  <div className="px-3 pt-1.5 pb-1 text-[10px] font-medium text-muted-foreground/80 first:pt-1">
                    {item.groupLabel}
                  </div>
                )}
                <button
                  type="button"
                  role="option"
                  aria-selected={active}
                  data-active={active ? "true" : undefined}
                  onMouseDown={(event) => event.preventDefault()}
                  onMouseEnter={() => onActiveIndexChange(index)}
                  onClick={() => onSelect(item.href)}
                  className={cn(
                    "flex w-full items-start gap-2.5 px-3 py-1.5 text-left text-xs transition-colors",
                    active ? "bg-accent text-foreground" : "text-foreground hover:bg-accent/60",
                  )}
                >
                  <Icon className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{t(item.labelKey)}</span>
                    <span className="block truncate text-[11px] text-muted-foreground">{t(item.descriptionKey)}</span>
                  </span>
                  {isCurrent && (
                    <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary" title={t("topbar.currentPage")} />
                  )}
                </button>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="px-3 py-4 text-center text-xs text-muted-foreground">{t("topbar.searchEmpty")}</div>
      )}
      <div className="border-t bg-muted/30 px-3 py-1 text-[10px] text-muted-foreground">{t("topbar.searchHint")}</div>
    </>
  );
}

function isLocalHostname(hostname: string): boolean {
  if (hostname === "localhost" || hostname.endsWith(".localhost") || hostname.endsWith(".local")) {
    return true;
  }
  if (hostname === "127.0.0.1" || hostname === "0.0.0.0" || hostname === "::1" || hostname === "[::1]") {
    return true;
  }
  if (/^192\.168\./.test(hostname) || /^10\./.test(hostname)) {
    return true;
  }
  const privateB = /^172\.(\d+)\./.exec(hostname);
  return Boolean(privateB && Number(privateB[1]) >= 16 && Number(privateB[1]) <= 31);
}

function stepIndex(prev: number, delta: number, total: number): number {
  if (!total) {
    return 0;
  }
  return (prev + delta + total) % total;
}

export function Topbar({ collapsed, onToggleMobile, onToggleCollapsed }: TopbarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const profile = useProfile();
  const { theme, resolvedTheme, setTheme } = useTheme();

  const [search, setSearch] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteQuery, setPaletteQuery] = useState("");
  const [paletteActiveIndex, setPaletteActiveIndex] = useState(0);
  const [themeOpen, setThemeOpen] = useState(false);
  const [userOpen, setUserOpen] = useState(false);
  const [accountSettingsOpen, setAccountSettingsOpen] = useState(false);
  const mounted = useClientReady();

  const actionsRef = useRef<HTMLDivElement | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const paletteListRef = useRef<HTMLDivElement | null>(null);
  const themeButtonRef = useRef<HTMLButtonElement | null>(null);
  const userButtonRef = useRef<HTMLButtonElement | null>(null);

  const groups = useMemo(() => visibleNavGroups(profile.role), [profile.role]);
  const results = useMemo(() => searchMenus(groups, search, 12), [groups, search]);
  const paletteResults = useMemo(() => searchMenus(groups, paletteQuery, 12), [groups, paletteQuery]);

  const isLocal = mounted && isLocalHostname(window.location.hostname);
  const collapseLabel = collapsed ? t("common.expandSidebar") : t("common.collapseSidebar");
  const isDark = mounted && (theme === "dark" || (theme === "system" && resolvedTheme === "dark"));

  const closeMenus = useCallback(() => {
    setSearchOpen(false);
    setThemeOpen(false);
    setUserOpen(false);
  }, []);

  const toggleSearchCommand = useCallback(() => {
    const input = searchRef.current;
    if (input && input.offsetParent !== null) {
      if (document.activeElement === input && searchOpen) {
        setSearchOpen(false);
        input.blur();
      } else {
        setThemeOpen(false);
        setUserOpen(false);
        setSearchOpen(true);
        setActiveIndex(0);
        input.focus();
        input.select();
      }
    } else {
      setThemeOpen(false);
      setUserOpen(false);
      setPaletteOpen((prev) => !prev);
    }
  }, [searchOpen]);

  useEffect(() => {
    function onKeyDown(event: globalThis.KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        toggleSearchCommand();
        return;
      }
      if (event.key === "Escape" && !paletteOpen) {
        closeMenus();
      }
    }
    function onPointerDown(event: PointerEvent) {
      if (actionsRef.current && !actionsRef.current.contains(event.target as Node)) {
        closeMenus();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("popstate", closeMenus);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("popstate", closeMenus);
    };
  }, [closeMenus, toggleSearchCommand, paletteOpen]);

  useEffect(() => {
    if (!searchOpen) {
      return;
    }
    listRef.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, searchOpen, search]);

  useEffect(() => {
    if (!paletteOpen) {
      return;
    }
    paletteListRef.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: "nearest" });
  }, [paletteActiveIndex, paletteOpen, paletteQuery]);

  const breadcrumbs = navBreadcrumbs({ pathname });
  const activeItem = activeNavFor({ pathname });

  function goToMenu(href: string) {
    setSearch("");
    setPaletteQuery("");
    setSearchOpen(false);
    setPaletteOpen(false);
    searchRef.current?.blur();
    router.push(href);
  }

  function submitSearch(event: FormEvent) {
    event.preventDefault();
    const target = results[activeIndex] ?? results[0];
    if (target) {
      goToMenu(target.href);
    }
  }

  function onSearchKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setSearchOpen(true);
      setActiveIndex((prev) => stepIndex(prev, 1, results.length));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setSearchOpen(true);
      setActiveIndex((prev) => stepIndex(prev, -1, results.length));
    } else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      if (searchOpen) {
        setSearchOpen(false);
      } else if (search) {
        setSearch("");
      } else {
        searchRef.current?.blur();
      }
    }
  }

  function onPaletteKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setPaletteActiveIndex((prev) => stepIndex(prev, 1, paletteResults.length));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setPaletteActiveIndex((prev) => stepIndex(prev, -1, paletteResults.length));
    }
  }

  return (
    <>
      <header className="relative z-30 flex h-12 shrink-0 items-center justify-between gap-3 border-b bg-background px-3 md:px-5">
        <div className="flex min-w-0 items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="md:hidden"
            aria-label={t("common.openMenu")}
            onClick={onToggleMobile}
          >
            <Menu />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="hidden md:inline-flex"
            aria-label={collapseLabel}
            aria-pressed={collapsed}
            title={collapseLabel}
            onClick={onToggleCollapsed}
          >
            <PanelLeft />
          </Button>

          <nav aria-label="breadcrumb" className="hidden min-w-0 items-center gap-1 text-xs sm:flex">
            {breadcrumbs.map((crumb, index) => {
              const last = index === breadcrumbs.length - 1;
              return (
                <span key={`${crumb.label}-${index}`} className="flex min-w-0 items-center gap-1">
                  {index > 0 && <ChevronRight className="size-3 shrink-0 text-muted-foreground/60" />}
                  {crumb.href && !last ? (
                    <Link
                      href={crumb.href}
                      onClick={closeMenus}
                      className="truncate text-muted-foreground hover:text-foreground"
                    >
                      {crumb.label}
                    </Link>
                  ) : (
                    <span className={cn("truncate", last ? "font-medium text-foreground" : "text-muted-foreground")}>
                      {crumb.label}
                    </span>
                  )}
                </span>
              );
            })}
          </nav>
          {activeItem && <span className="truncate text-xs font-medium sm:hidden">{t(activeItem.labelKey)}</span>}
        </div>

        <div ref={actionsRef} className="flex items-center gap-2">
          <form onSubmit={submitSearch} className="relative hidden w-56 lg:block xl:w-72">
            <Input
              ref={searchRef}
              preset="search"
              clearOnEsc={false}
              onClear={() => setActiveIndex(0)}
              value={search}
              onFocus={() => {
                setThemeOpen(false);
                setUserOpen(false);
                setSearchOpen(true);
                setActiveIndex(0);
              }}
              onChange={(event) => {
                setSearch(event.target.value);
                setSearchOpen(true);
                setActiveIndex(0);
              }}
              onKeyDown={onSearchKeyDown}
              placeholder={t("topbar.searchPlaceholder")}
              aria-label={t("topbar.searchTrigger")}
              aria-expanded={searchOpen}
              aria-controls="topbar-menu-search-listbox"
              className="h-8 text-xs"
              autoComplete="off"
              suffix={
                <kbd className="pointer-events-none rounded border bg-muted px-1 font-mono text-[10px] text-muted-foreground">
                  ⌘K
                </kbd>
              }
            />
            {searchOpen && (
              <div
                id="topbar-menu-search-listbox"
                className="absolute top-full right-0 left-0 z-40 mt-1.5 overflow-hidden rounded-lg border bg-popover text-popover-foreground shadow-lg"
              >
                <MenuSearchList
                  results={results}
                  activeIndex={activeIndex}
                  pathname={pathname}
                  listRef={listRef}
                  onActiveIndexChange={setActiveIndex}
                  onSelect={goToMenu}
                />
              </div>
            )}
          </form>

          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="lg:hidden"
            aria-label={t("topbar.searchTrigger")}
            title={`${t("topbar.searchTrigger")} (⌘K)`}
            onClick={() => {
              closeMenus();
              setPaletteOpen(true);
            }}
          >
            <Search />
          </Button>

          <Badge
            variant={isLocal ? "success" : "warning"}
            title={mounted ? window.location.host : undefined}
            className="hidden h-6 shrink-0 px-2 sm:inline-flex"
          >
            <span className="size-1.5 rounded-full bg-current" />
            {isLocal ? t("topbar.localEnv") : t("topbar.prodEnv")}
          </Badge>

          <div className="relative">
            <Button
              ref={themeButtonRef}
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={t("theme.label")}
              aria-haspopup="menu"
              aria-expanded={themeOpen}
              title={t("theme.label")}
              onClick={() => {
                const next = !themeOpen;
                closeMenus();
                setThemeOpen(next);
              }}
            >
              {isDark ? <Moon /> : <Sun />}
            </Button>
            {themeOpen && (
              <div
                role="menu"
                aria-label={t("theme.label")}
                className="absolute top-full right-0 z-40 mt-1.5 w-36 rounded-lg border bg-popover p-1 text-xs text-popover-foreground shadow-lg"
              >
                {([
                  { key: "light", icon: Sun },
                  { key: "dark", icon: Moon },
                  { key: "system", icon: Monitor },
                ] as const).map(({ key, icon: Icon }) => (
                  <button
                    key={key}
                    type="button"
                    role="menuitemradio"
                    aria-checked={theme === key}
                    onClick={() => {
                      setTheme(key);
                      setThemeOpen(false);
                      themeButtonRef.current?.focus();
                    }}
                    className={cn(
                      "flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left hover:bg-accent",
                      theme === key && "font-medium",
                    )}
                  >
                    <Icon className="size-3.5" />
                    <span className="flex-1">{t(`theme.${key}`)}</span>
                    <Check className={cn("size-3 text-primary", theme === key ? "opacity-100" : "opacity-0")} />
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="relative">
            <button
              ref={userButtonRef}
              type="button"
              aria-haspopup="menu"
              aria-expanded={userOpen}
              onClick={() => {
                const next = !userOpen;
                closeMenus();
                setUserOpen(next);
              }}
              aria-label={t("topbar.accountMenu")}
              className="flex h-8 items-center gap-1.5 rounded-md px-1.5 text-xs hover:bg-accent"
            >
              <span className="flex size-6 items-center justify-center rounded-full bg-primary text-[11px] font-semibold text-primary-foreground">
                {profile.username.slice(0, 1).toUpperCase()}
              </span>
              <span className="hidden max-w-28 truncate font-medium sm:inline">{profile.username}</span>
              <ChevronDown
                className={cn("size-3 text-muted-foreground transition-transform", userOpen && "rotate-180")}
              />
            </button>
            {userOpen && (
              <div
                role="menu"
                aria-label={t("topbar.accountMenu")}
                className="absolute top-full right-0 z-40 mt-1.5 w-60 rounded-lg border bg-popover p-1.5 text-xs text-popover-foreground shadow-lg"
              >
                <div className="px-2 py-1.5">
                  <UserIdentityCard
                    username={profile.username}
                    role={profile.role}
                    email={profile.email}
                    email_bound={profile.email_bound}
                  />
                </div>
                <AccountMenuActions onClose={() => setUserOpen(false)} onOpenAccountSettings={() => setAccountSettingsOpen(true)} />
              </div>
            )}
          </div>
        </div>

        <AccountSettingsDialog open={accountSettingsOpen} onOpenChange={setAccountSettingsOpen} />
      </header>

      <Dialog
        open={paletteOpen}
        onOpenChange={(open) => {
          setPaletteOpen(open);
          if (!open) {
            setPaletteQuery("");
            setPaletteActiveIndex(0);
          }
        }}
      >
        <DialogContent className="top-20 translate-y-0 sm:max-w-md" showCloseButton={false}>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              const target = paletteResults[paletteActiveIndex] ?? paletteResults[0];
              if (target) {
                goToMenu(target.href);
              }
            }}
          >
            <div className="flex items-center border-b px-3">
              <Search className="size-4 shrink-0 text-muted-foreground" />
              <input
                autoFocus
                value={paletteQuery}
                onChange={(event) => {
                  setPaletteQuery(event.target.value);
                  setPaletteActiveIndex(0);
                }}
                onKeyDown={onPaletteKeyDown}
                placeholder={t("topbar.searchPlaceholder")}
                aria-label={t("topbar.searchTrigger")}
                autoComplete="off"
                className="h-11 min-w-0 flex-1 bg-transparent px-2.5 text-sm outline-none placeholder:text-muted-foreground"
              />
              <kbd className="rounded border bg-muted px-1 font-mono text-[10px] text-muted-foreground">Esc</kbd>
            </div>
          </form>
          <MenuSearchList
            results={paletteResults}
            activeIndex={paletteActiveIndex}
            pathname={pathname}
            listRef={paletteListRef}
            onActiveIndexChange={setPaletteActiveIndex}
            onSelect={goToMenu}
          />
        </DialogContent>
      </Dialog>
    </>
  );
}

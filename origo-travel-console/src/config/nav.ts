import {
  BookOpen,
  ClipboardCheck,
  Compass,
  FileText,
  Gem,
  Globe,
  LayoutDashboard,
  MapPin,
  MapPinned,
  MessageCircle,
  Route,
  Settings2,
  Sparkles,
  Sun,
  ShieldCheck,
  SlidersHorizontal,
  UserCog,
  UserCheck,
  Users,
  type LucideIcon,
} from "lucide-react";
import { can, type ResourceKey } from "@/lib/permissions";
import { t } from "@/i18n";

export interface NavItem {
  href: string;
  labelKey: string;
  icon: LucideIcon;
  exact: boolean;
  /** 顶部一句话说明：这页是干什么的，不写口号 */
  descriptionKey: string;
  resource: ResourceKey;
}

export interface NavGroup {
  key: string;
  /** i18n key of the group label */
  labelKey: string;
  items: readonly NavItem[];
}

/**
 * 左侧菜单分组：按业务域归类；resource 决定不同角色下的可见性（visibleNavGroups 过滤），空分组不渲染。
 */
export const navGroups: readonly NavGroup[] = [
  {
    key: "overview",
    labelKey: "nav.groups.overview",
    items: [
      { href: "/", labelKey: "nav.dashboard", descriptionKey: "nav.descriptions.dashboard", icon: LayoutDashboard, exact: true, resource: "dashboard" },
    ],
  },
  {
    key: "users",
    labelKey: "nav.groups.users",
    items: [
      { href: "/users", labelKey: "nav.users", descriptionKey: "nav.descriptions.users", icon: Users, exact: false, resource: "users" },
      { href: "/app-roles", labelKey: "nav.appRoles", descriptionKey: "nav.descriptions.appRoles", icon: UserCheck, exact: true, resource: "users" },
      { href: "/guests", labelKey: "nav.guests", descriptionKey: "nav.descriptions.guests", icon: UserCog, exact: true, resource: "users" },
      { href: "/membership", labelKey: "nav.membership", descriptionKey: "nav.descriptions.membership", icon: Gem, exact: false, resource: "membership" },
      { href: "/circles", labelKey: "nav.circles", descriptionKey: "nav.descriptions.circles", icon: MessageCircle, exact: false, resource: "circles" },
    ],
  },
  {
    key: "content",
    labelKey: "nav.groups.content",
    items: [
      { href: "/destinations", labelKey: "nav.destinations", descriptionKey: "nav.descriptions.destinations", icon: MapPinned, exact: false, resource: "destinations" },
      { href: "/kb-audits", labelKey: "nav.kbAudits", descriptionKey: "nav.descriptions.kbAudits", icon: ClipboardCheck, exact: true, resource: "destinations" },
      { href: "/routes", labelKey: "nav.routes", descriptionKey: "nav.descriptions.routes", icon: Compass, exact: false, resource: "routes" },
      { href: "/prompts", labelKey: "nav.prompts", descriptionKey: "nav.descriptions.prompts", icon: Sparkles, exact: false, resource: "prompts" },
      { href: "/attractions", labelKey: "nav.attractions", descriptionKey: "nav.descriptions.attractions", icon: Sun, exact: false, resource: "attractions" },
    ],
  },
  {
    key: "code-system",
    labelKey: "nav.groups.codeSystem",
    items: [
      { href: "/dicts", labelKey: "nav.dicts", descriptionKey: "nav.descriptions.dicts", icon: BookOpen, exact: true, resource: "dicts" },
      { href: "/countries", labelKey: "nav.countries", descriptionKey: "nav.descriptions.countries", icon: Globe, exact: true, resource: "geo" },
      { href: "/cities", labelKey: "nav.cities", descriptionKey: "nav.descriptions.cities", icon: MapPin, exact: true, resource: "geo" },
      { href: "/code-governance", labelKey: "nav.codeGovernance", descriptionKey: "nav.descriptions.codeGovernance", icon: ShieldCheck, exact: true, resource: "code-governance" },
    ],
  },
  {
    key: "operations",
    labelKey: "nav.groups.operations",
    items: [
      { href: "/trips", labelKey: "nav.trips", descriptionKey: "nav.descriptions.trips", icon: Route, exact: false, resource: "trips" },
      { href: "/logs", labelKey: "nav.logs", descriptionKey: "nav.descriptions.logs", icon: FileText, exact: false, resource: "logs" },
    ],
  },
  {
    key: "system",
    labelKey: "nav.groups.system",
    items: [
      { href: "/system-users", labelKey: "nav.systemUsers", descriptionKey: "nav.descriptions.systemUsers", icon: UserCog, exact: false, resource: "system-users" },
      { href: "/site-config", labelKey: "nav.siteConfig", descriptionKey: "nav.descriptions.siteConfig", icon: Settings2, exact: true, resource: "site-config" },
      { href: "/system-config", labelKey: "nav.systemConfig", descriptionKey: "nav.descriptions.systemConfig", icon: SlidersHorizontal, exact: true, resource: "system-config" },
    ],
  },
];

export const navItems: readonly NavItem[] = navGroups.flatMap((group) => group.items);

export function visibleNavGroups(role: string): NavGroup[] {
  return navGroups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => can({ role, resource: item.resource, action: "read" })),
    }))
    .filter((group) => group.items.length > 0);
}

function itemMatchesPath({ item, pathname }: { item: NavItem; pathname: string }): boolean {
  if (item.exact) {
    return pathname === item.href;
  }
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

/** 最长前缀匹配，只返回唯一一个激活菜单（源弈行 activeNavFor 规则） */
export function activeNavFor({
  pathname,
  groups = navGroups,
}: {
  pathname: string;
  groups?: readonly NavGroup[];
}): NavItem | null {
  let best: NavItem | null = null;
  for (const group of groups) {
    for (const item of group.items) {
      if (!itemMatchesPath({ item, pathname })) {
        continue;
      }
      if (!best || item.href.length > best.href.length) {
        best = item;
      }
    }
  }
  return best;
}

export function defaultOpenGroups(groups: readonly NavGroup[]): Record<string, boolean> {
  const map: Record<string, boolean> = {};
  for (const group of groups) {
    map[group.key] = true;
  }
  return map;
}

/** 强制展开当前路由所属的分组（源弈行 withActiveGroupOpen） */
export function withActiveGroupOpen({
  openMap,
  pathname,
  groups,
}: {
  openMap: Record<string, boolean>;
  pathname: string;
  groups: readonly NavGroup[];
}): Record<string, boolean> {
  const active = activeNavFor({ pathname, groups });
  if (!active) {
    return openMap;
  }
  const owner = groups.find((group) => group.items.some((item) => item.href === active.href));
  if (!owner || openMap[owner.key]) {
    return openMap;
  }
  return { ...openMap, [owner.key]: true };
}

interface ExtraPageRule {
  match: (pathname: string) => boolean;
  labelKey: string;
}

const extraPages: readonly ExtraPageRule[] = [
  { match: (pathname) => pathname === "/destinations/new", labelKey: "nav.extra.destinationsNew" },
  {
    match: (pathname) =>
      pathname.startsWith("/destinations/") && pathname !== "/destinations/new" && pathname.length > "/destinations/".length,
    labelKey: "nav.extra.destinationsEdit",
  },
  { match: (pathname) => pathname.startsWith("/trips/details/"), labelKey: "nav.extra.tripDetails" },
];

export function navContext({ pathname }: { pathname: string }): { group: NavGroup; item: NavItem } | null {
  const item = activeNavFor({ pathname });
  if (!item) {
    return null;
  }
  const group = navGroups.find((candidate) => candidate.items.some((entry) => entry.href === item.href));
  return group ? { group, item } : null;
}

export function navBreadcrumbs({ pathname }: { pathname: string }): { label: string; href?: string }[] {
  const context = navContext({ pathname });
  if (!context) {
    return [{ label: t("nav.dashboard"), href: "/" }];
  }
  const { group, item } = context;
  if (item.href === "/" && pathname === "/") {
    return [{ label: t(item.labelKey) }];
  }
  const crumbs: { label: string; href?: string }[] = [
    { label: t(group.labelKey) },
    { label: t(item.labelKey), href: pathname === item.href ? undefined : item.href },
  ];
  const extra = extraPages.find((rule) => rule.match(pathname));
  if (extra) {
    crumbs.push({ label: t(extra.labelKey) });
  }
  return crumbs;
}

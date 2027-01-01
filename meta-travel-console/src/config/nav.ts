import {
  Compass,
  FileText,
  Gem,
  LayoutDashboard,
  MapPinned,
  MessageCircle,
  Route,
  Settings2,
  Sparkles,
  Sun,
  SlidersHorizontal,
  UserCog,
  Users,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  href: string;
  labelKey: string;
  icon: LucideIcon;
  exact: boolean;
  /** 顶部一句话说明：这页是干什么的，不写口号 */
  descriptionKey: string;
}

export interface NavGroup {
  /** i18n key of the group label */
  labelKey: string;
  items: readonly NavItem[];
}

/**
 * 左侧菜单分组（沿用元弈梦媒的分类规则）：
 * 后端菜单保持扁平，前端按业务域归类；空分组不渲染，顺序即展示顺序。
 */
export const navGroups: readonly NavGroup[] = [
  {
    labelKey: "nav.groups.overview",
    items: [
      { href: "/", labelKey: "nav.dashboard", descriptionKey: "nav.descriptions.dashboard", icon: LayoutDashboard, exact: true },
    ],
  },
  {
    labelKey: "nav.groups.users",
    items: [
      { href: "/users", labelKey: "nav.users", descriptionKey: "nav.descriptions.users", icon: Users, exact: false },
      { href: "/membership", labelKey: "nav.membership", descriptionKey: "nav.descriptions.membership", icon: Gem, exact: false },
      { href: "/circles", labelKey: "nav.circles", descriptionKey: "nav.descriptions.circles", icon: MessageCircle, exact: false },
    ],
  },
  {
    labelKey: "nav.groups.content",
    items: [
      { href: "/destinations", labelKey: "nav.destinations", descriptionKey: "nav.descriptions.destinations", icon: MapPinned, exact: false },
      { href: "/routes", labelKey: "nav.routes", descriptionKey: "nav.descriptions.routes", icon: Compass, exact: false },
      { href: "/prompts", labelKey: "nav.prompts", descriptionKey: "nav.descriptions.prompts", icon: Sparkles, exact: false },
      { href: "/attractions", labelKey: "nav.attractions", descriptionKey: "nav.descriptions.attractions", icon: Sun, exact: false },
    ],
  },
  {
    labelKey: "nav.groups.operations",
    items: [
      { href: "/trips", labelKey: "nav.trips", descriptionKey: "nav.descriptions.trips", icon: Route, exact: false },
      { href: "/logs", labelKey: "nav.logs", descriptionKey: "nav.descriptions.logs", icon: FileText, exact: false },
    ],
  },
  {
    labelKey: "nav.groups.system",
    items: [
      { href: "/system-users", labelKey: "nav.systemUsers", descriptionKey: "nav.descriptions.systemUsers", icon: UserCog, exact: false },
      { href: "/site-config", labelKey: "nav.siteConfig", descriptionKey: "nav.descriptions.siteConfig", icon: Settings2, exact: true },
      { href: "/system-config", labelKey: "nav.systemConfig", descriptionKey: "nav.descriptions.systemConfig", icon: SlidersHorizontal, exact: true },
    ],
  },
];

export const navItems: readonly NavItem[] = navGroups.flatMap((group) => group.items);

export function navContext({ pathname }: { pathname: string }): { group: NavGroup; item: NavItem } | null {
  for (const group of navGroups) {
    const item = group.items.find((candidate) =>
      candidate.exact ? pathname === candidate.href : pathname === candidate.href || pathname.startsWith(`${candidate.href}/`),
    );
    if (item) {
      return { group, item };
    }
  }
  return null;
}

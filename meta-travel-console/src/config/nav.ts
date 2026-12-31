import { FileText, Gem, LayoutDashboard, MapPinned, Route, Settings2, Users, type LucideIcon } from "lucide-react";

export interface NavItem {
  href: string;
  labelKey: string;
  icon: LucideIcon;
  exact: boolean;
}

export const navItems: readonly NavItem[] = [
  { href: "/", labelKey: "nav.dashboard", icon: LayoutDashboard, exact: true },
  { href: "/destinations", labelKey: "nav.destinations", icon: MapPinned, exact: false },
  { href: "/users", labelKey: "nav.users", icon: Users, exact: false },
  { href: "/membership", labelKey: "nav.membership", icon: Gem, exact: false },
  { href: "/trips", labelKey: "nav.trips", icon: Route, exact: false },
  { href: "/logs", labelKey: "nav.logs", icon: FileText, exact: false },
  { href: "/site-config", labelKey: "nav.siteConfig", icon: Settings2, exact: true },
];

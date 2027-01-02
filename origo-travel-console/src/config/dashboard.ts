import { Activity, AlertTriangle, MapPinned, Route, Users, type LucideIcon } from "lucide-react";
import type { DashboardStats } from "@/types/console";

export interface StatCardDef {
  key: keyof DashboardStats;
  labelKey: string;
  icon: LucideIcon;
  tone: "default" | "danger";
}

export const statCards: readonly StatCardDef[] = [
  { key: "users", labelKey: "dashboard.stats.users", icon: Users, tone: "default" },
  { key: "trips", labelKey: "dashboard.stats.trips", icon: Route, tone: "default" },
  { key: "generations_today", labelKey: "dashboard.stats.generationsToday", icon: Activity, tone: "default" },
  { key: "failed_today", labelKey: "dashboard.stats.failedToday", icon: AlertTriangle, tone: "danger" },
  { key: "destinations", labelKey: "dashboard.stats.destinations", icon: MapPinned, tone: "default" },
];

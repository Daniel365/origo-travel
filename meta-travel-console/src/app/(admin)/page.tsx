"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api } from "@/api/client";
import { PageHeader } from "@/components/pageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { statCards } from "@/config/dashboard";
import { t, tError } from "@/i18n";
import { Formatter } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { DashboardStats } from "@/types/console";

export default function DashboardPage() {
  const [stats, setStats] = useState<DashboardStats | null>(null);

  useEffect(() => {
    api.dashboard
      .stats()
      .then(setStats)
      .catch((error: unknown) => toast.error(tError({ error })));
  }, []);

  return (
    <div>
      <PageHeader title={t("dashboard.title")} subtitle={t("dashboard.subtitle")} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {statCards.map((card) => {
          const Icon = card.icon;
          let value = t("common.none");
          if (stats) {
            value = Formatter.numberText({ value: stats[card.key] });
          }
          return (
            <Card key={card.key} size="sm">
              <CardContent className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-xs text-muted-foreground">{t(card.labelKey)}</div>
                  <div
                    className={cn(
                      "mt-1 text-2xl font-semibold tabular-nums",
                      card.tone === "danger" && "text-destructive",
                    )}
                  >
                    {value}
                  </div>
                </div>
                <Icon className="size-4 text-muted-foreground" />
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

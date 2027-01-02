"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Loader2 } from "lucide-react";
import { Apis } from "@/api";
import type { ConsoleTripReport } from "@/types/console";
import { handleApiResults } from "@/api/requestUtils";
import { PageHeader } from "@/components/pageHeader";
import { t } from "@/i18n";
import {
  BudgetPanel,
  CountdownPanel,
  HotelPanel,
  LogsPanel,
  OverviewPanel,
  PackingPanel,
  RiskPanel,
  TimelinePanel,
  VisaPanel,
} from "./tripDetailPanels";
import { TABS, tabLabel, type TabKey } from "./tripDetailHelpers";

export function TripReportBody({
  id,
  embedded = false,
  onReportLoaded,
}: {
  id: string;
  /** 内嵌在右侧侧边栏等容器中：隐藏返回链接与页头（由容器标题承载） */
  embedded?: boolean;
  onReportLoaded?: (report: ConsoleTripReport | null) => void;
}) {
  const [report, setReport] = useState<ConsoleTripReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<TabKey>("timeline");

  useEffect(() => {
    let active = true;
    void handleApiResults({
      api: () => Apis.trips.details({ pathParams: { id } }),
      showLoading: (val) => {
        if (active) setLoading(val);
      },
      onSuccess: (res) => {
        if (active) {
          const next = res.data ?? null;
          setReport(next);
          onReportLoaded?.(next);
        }
      },
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  if (loading) {
    return (
      <div className="flex h-48 items-center justify-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" />
        {t("trips.report.loading")}
      </div>
    );
  }

  if (!report) {
    return <div className="py-12 text-center text-sm text-muted-foreground">{t("trips.report.notFound")}</div>;
  }

  const body = (
    <div className="space-y-4">
      <OverviewPanel report={report} />
      <RiskPanel report={report} />

      <div className="sticky top-0 z-10 -mx-1 flex gap-2 overflow-x-auto border-b border-border bg-popover/95 px-1 py-3 backdrop-blur">
        {TABS.map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={
              tab === key
                ? "shrink-0 rounded-full bg-foreground px-4 py-1.5 text-xs font-semibold text-background shadow-sm"
                : "shrink-0 rounded-full border border-border bg-card px-4 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
            }
          >
            {tabLabel(key)}
          </button>
        ))}
      </div>

      <div>
        {tab === "timeline" && <TimelinePanel report={report} />}
        {tab === "visa" && <VisaPanel report={report} />}
        {tab === "countdown" && <CountdownPanel report={report} />}
        {tab === "packing" && <PackingPanel report={report} />}
        {tab === "hotel" && <HotelPanel report={report} />}
        {tab === "budget" && <BudgetPanel report={report} />}
        {tab === "logs" && <LogsPanel report={report} />}
      </div>

      <p className="px-1 pt-2 text-[11px] leading-relaxed text-muted-foreground">{t("trip.disclaimer")}</p>
    </div>
  );

  if (embedded) {
    return body;
  }

  return (
    <div className="space-y-4">
      <Link href="/trips" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" />
        {t("trips.report.back")}
      </Link>
      <PageHeader title={report.title} subtitle={t("trips.report.subtitle")} />
      {body}
    </div>
  );
}

export function TripsReportClient({ id }: { id: string }) {
  return <TripReportBody id={id} />;
}

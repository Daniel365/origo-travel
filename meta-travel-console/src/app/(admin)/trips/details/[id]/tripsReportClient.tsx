"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Loader2 } from "lucide-react";
import { api, type ConsoleTripReport } from "@/api/client";
import { handleApiResults } from "@/api/requestUtils";
import { PageHeader } from "@/components/pageHeader";
import { t } from "@/i18n";

function JsonPanel({ title, value }: { title: string; value: unknown }) {
  if (value === null || value === undefined) return null;
  return (
    <section className="rounded-lg border bg-card p-4">
      <h2 className="mb-2 text-sm font-semibold text-muted-foreground">{title}</h2>
      <pre className="max-h-96 overflow-auto rounded bg-muted/50 p-3 text-xs leading-relaxed whitespace-pre-wrap break-all">
        {JSON.stringify(value, null, 2)}
      </pre>
    </section>
  );
}

export function TripsReportClient({ id }: { id: string }) {
  const [report, setReport] = useState<ConsoleTripReport | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    void handleApiResults({
      api: () => api.trips.details({ id }),
      showLoading: (val) => {
        if (active) setLoading(val);
      },
      onSuccess: (res) => {
        if (active) setReport(res.data ?? null);
      },
    });
    return () => {
      active = false;
    };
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
    return (
      <div className="space-y-3">
        <PageHeader title={t("trips.report.notFound")} subtitle={t("trips.report.subtitle")} />
        <Link href="/trips" className="text-sm text-primary hover:underline">
          {t("trips.report.back")}
        </Link>
      </div>
    );
  }

  const fields = [
    ["query", t("trips.report.query"), report.query],
    ["user", t("trips.report.user"), `${report.user.nickname} (${report.user.email})`],
    ["destination", t("trips.report.destination"), report.destinationName || report.destinationCode],
    ["startDate", t("trips.report.startDate"), report.startDate],
    ["days", t("trips.report.days"), report.days],
    ["wedding", t("trips.report.wedding"), report.wedding ? t("common.yes") : t("common.no")],
    ["totalCny", t("trips.report.totalCny"), report.totalCny],
    ["status", t("trips.report.status"), report.status],
    ["createdAt", t("trips.report.createdAt"), report.createdAt],
  ] as const;

  return (
    <div className="space-y-4">
      <Link href="/trips" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" />
        {t("trips.report.back")}
      </Link>
      <PageHeader title={report.title} subtitle={t("trips.report.subtitle")} />

      <section className="rounded-lg border bg-card p-4">
        <h2 className="mb-3 text-sm font-semibold text-muted-foreground">{t("trips.report.overview")}</h2>
        <dl className="grid grid-cols-1 gap-x-6 gap-y-2 text-sm sm:grid-cols-2 lg:grid-cols-3">
          {fields.map(([key, label, value]) => (
            <div key={key} className="flex gap-2">
              <dt className="shrink-0 text-muted-foreground">{label}：</dt>
              <dd className="break-all font-medium">{String(value ?? "-")}</dd>
            </div>
          ))}
        </dl>
      </section>

      <JsonPanel title={t("trips.report.preferences")} value={report.prefs} />
      <JsonPanel title={t("trips.report.itinerary")} value={report.days} />
      <JsonPanel title={t("trips.report.hotel")} value={report.hotelPick} />
      <JsonPanel title={t("trips.report.checklist")} value={report.checklist} />
      <JsonPanel title={t("trips.report.risks")} value={report.risks} />
      <JsonPanel title={t("trips.report.budget")} value={report.budget} />
      <JsonPanel title={t("trips.report.knowledge")} value={report.kb} />
      <JsonPanel title={t("trips.report.raw")} value={report.parsed} />
      <JsonPanel title={t("trips.report.logs")} value={report.generationLogs} />
    </div>
  );
}

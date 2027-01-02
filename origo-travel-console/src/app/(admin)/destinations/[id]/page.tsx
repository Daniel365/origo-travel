"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { ApiError } from "@/api/apiError";
import { Apis } from "@/api";
import { DestinationForm } from "@/components/destinationForm/destinationForm";
import { t, tError } from "@/i18n";
import type { Destination, DestinationInput } from "@/types/destination";

type Phase = { kind: "loading" } | { kind: "error"; text: string } | { kind: "ready"; destination: Destination };

export default function EditDestinationPage() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const [phase, setPhase] = useState<Phase>({ kind: "loading" });

  useEffect(() => {
    let active = true;
    Apis.destinations
      .details({ pathParams: { id: params.id } })
      .then((destination) => {
        if (active) {
          setPhase({ kind: "ready", destination });
        }
      })
      .catch((error: unknown) => {
        if (!active) {
          return;
        }
        if (error instanceof ApiError && error.code === "DESTINATION_NOT_FOUND") {
          setPhase({ kind: "error", text: t("destinations.form.notFound") });
          return;
        }
        setPhase({ kind: "error", text: tError({ error }) });
      });
    return () => {
      active = false;
    };
  }, [params.id]);

  async function save({ body }: { body: DestinationInput }) {
    await Apis.destinations.update({ pathParams: { id: params.id }, data: body });
    toast.success(t("common.saved"));
    router.replace("/destinations");
  }

  if (phase.kind === "loading") {
    return (
      <div className="flex items-center justify-center py-16 text-sm text-muted-foreground">
        <Loader2 className="mr-2 size-4 animate-spin" />
        {t("common.loading")}
      </div>
    );
  }
  if (phase.kind === "error") {
    return <div className="py-16 text-center text-sm text-destructive">{phase.text}</div>;
  }
  const metaEntries = Object.entries(phase.destination.source_meta ?? {});
  return (
    <div className="space-y-4">
      {metaEntries.length > 0 ? (
        <section className="rounded-xl border bg-card p-4">
          <h2 className="text-sm font-semibold">数据来源与核验溯源（sourceMeta）</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            由 pnpm kb:sync 多源采集与人工维护共同记录；签证（visa）与人工正文不会被脚本自动覆盖。
          </p>
          <div className="mt-3 grid gap-2 md:grid-cols-2">
            {metaEntries.map(([fieldKey, meta]) => (
              <div key={fieldKey} className="rounded-lg border p-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-semibold">{fieldKey}</span>
                  <span className="text-muted-foreground">
                    {meta.fetchedAt ? new Date(meta.fetchedAt).toLocaleString() : "-"}
                  </span>
                </div>
                <p className="mt-1 text-muted-foreground">
                  {meta.source}
                  {meta.source_url ? (
                    <a
                      href={meta.source_url}
                      target="_blank"
                      rel="noreferrer"
                      className="ml-2 text-primary hover:underline"
                    >
                      原文链接 ↗
                    </a>
                  ) : null}
                </p>
                {meta.note ? <p className="mt-1 text-muted-foreground">{meta.note}</p> : null}
              </div>
            ))}
          </div>
        </section>
      ) : null}
      <DestinationForm
        key={phase.destination.id}
        titleText={t("destinations.editTitle", { name: phase.destination.name })}
        initial={phase.destination}
        creating={false}
        onSubmit={save}
      />
    </div>
  );
}

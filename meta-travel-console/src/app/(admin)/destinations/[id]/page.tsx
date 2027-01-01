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
  return (
    <DestinationForm
      key={phase.destination.id}
      titleText={t("destinations.editTitle", { name: phase.destination.name })}
      initial={phase.destination}
      creating={false}
      onSubmit={save}
    />
  );
}

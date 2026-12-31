"use client";

import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { api } from "@/api/client";
import { DestinationForm } from "@/components/destinationForm/destinationForm";
import { t } from "@/i18n";
import type { DestinationInput } from "@/types/destination";

export default function NewDestinationPage() {
  const router = useRouter();

  async function create({ body }: { body: DestinationInput }) {
    await api.destinations.create({ body });
    toast.success(t("destinations.form.created"));
    router.replace("/destinations");
  }

  return <DestinationForm titleText={t("destinations.createTitle")} initial={null} creating onSubmit={create} />;
}

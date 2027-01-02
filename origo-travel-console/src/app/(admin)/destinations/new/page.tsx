"use client";

import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Apis } from "@/api";
import { DestinationForm } from "@/components/destinationForm/destinationForm";
import { t } from "@/i18n";
import type { DestinationInput } from "@/types/destination";

export default function NewDestinationPage() {
  const router = useRouter();

  async function create({ body }: { body: DestinationInput }) {
    await Apis.destinations.create({ data: body });
    toast.success(t("destinations.form.created"));
    router.replace("/destinations");
  }

  return <DestinationForm titleText={t("destinations.createTitle")} initial={null} creating onSubmit={create} />;
}

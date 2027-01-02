import { TripsReportClient } from "./tripsReportClient";

export default async function TripDetailsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <TripsReportClient id={id} />;
}

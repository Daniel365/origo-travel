"use client";

import { ErrorNotice } from "@/components/business/errorNotice";

export default function AdminErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto max-w-xl py-10">
      <ErrorNotice error={error} onRetry={reset} />
    </div>
  );
}

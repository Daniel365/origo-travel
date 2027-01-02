"use client";

import { OctagonAlert, RotateCcw } from "lucide-react";
import { ApiError } from "@/api/apiError";
import { Button } from "@/components/ui/button";
import { t, tError } from "@/i18n";
import { cn } from "@/lib/utils";

interface ErrorNoticeProps {
  error: unknown;
  title?: string;
  onRetry?: () => void;
  compact?: boolean;
  className?: string;
}

function readRequestId(data: unknown): string | null {
  if (data && typeof data === "object" && "request_id" in data) {
    const value = (data as Record<string, unknown>).request_id;
    if (typeof value === "string" && value) {
      return value;
    }
  }
  return null;
}

export function ErrorNotice({ error, title, onRetry, compact = false, className }: ErrorNoticeProps) {
  const isApi = error instanceof ApiError;
  const code = isApi ? error.code : "NETWORK_ERROR";
  const statusCode = isApi ? error.statusCode : 0;
  const rawMessage = isApi ? error.message : error instanceof Error ? error.message : String(error ?? "");
  const friendly = isApi
    ? error.code === "UNKNOWN" && rawMessage && rawMessage !== code
      ? `${tError({ error })}（${rawMessage}）`
      : tError({ error })
    : rawMessage || t("errors.UNKNOWN");
  const requestId = isApi ? readRequestId(error.data) : null;

  const detailPayload: Record<string, unknown> = {
    code,
    statusCode,
    message: rawMessage || null,
  };
  if (isApi && error.data !== undefined && error.data !== null) {
    detailPayload.data = error.data;
  }

  return (
    <div
      role="alert"
      className={cn(
        "rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2.5 text-xs text-destructive dark:border-destructive/40 dark:bg-destructive/10",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2">
          <OctagonAlert className="mt-0.5 size-4 shrink-0" />
          <div className="min-w-0 space-y-1">
            <div className="font-medium">{title ?? friendly}</div>
            {title && title !== friendly && <div className="break-words text-destructive/90">{friendly}</div>}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 font-mono text-[11px] text-destructive/80">
              {statusCode > 0 && <span>HTTP {statusCode}</span>}
              <span>code: {code}</span>
              {requestId && <span>request_id: {requestId}</span>}
            </div>
          </div>
        </div>
        {onRetry && (
          <Button type="button" variant="outline" size="xs" className="shrink-0 bg-background" onClick={onRetry}>
            <RotateCcw />
            {t("common.retry")}
          </Button>
        )}
      </div>
      {!compact && (
        <details className="mt-2 pl-6 text-[11px] text-destructive/80">
          <summary className="w-fit cursor-pointer select-none hover:underline">{t("common.errorDetails")}</summary>
          <pre className="mt-1.5 max-h-48 overflow-auto rounded-md border border-destructive/20 bg-background/70 p-2 font-mono whitespace-pre-wrap text-foreground">
            {JSON.stringify(detailPayload, null, 2)}
          </pre>
        </details>
      )}
    </div>
  );
}

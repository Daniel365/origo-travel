"use client";

import { Inbox } from "lucide-react";
import type { ReactNode } from "react";
import { ErrorNotice } from "@/components/business/errorNotice";
import { Skeleton } from "@/components/ui/skeleton";
import { t } from "@/i18n";

interface DataStateProps {
  loading: boolean;
  error?: unknown | null;
  isEmpty: boolean;
  emptyText?: string;
  emptyAction?: ReactNode;
  onRetry?: () => void;
  children: ReactNode;
}

export function DataState({ loading, error, isEmpty, emptyText, emptyAction, onRetry, children }: DataStateProps) {
  if (loading) {
    return (
      <div className="space-y-2 rounded-lg border bg-card p-4" aria-busy="true">
        {Array.from({ length: 4 }).map((_, index) => (
          <Skeleton key={index} className="h-8 w-full" />
        ))}
      </div>
    );
  }
  if (error) {
    return <ErrorNotice error={error} onRetry={onRetry} />;
  }
  if (isEmpty) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 rounded-lg border bg-card px-4 py-12 text-center text-sm text-muted-foreground">
        <Inbox className="size-7 opacity-50" />
        <span>{emptyText ?? t("common.empty")}</span>
        {emptyAction && <div className="mt-2">{emptyAction}</div>}
      </div>
    );
  }
  return <>{children}</>;
}

interface DataStateRowProps {
  colSpan: number;
  columns: number;
  loading: boolean;
  error?: unknown | null;
  emptyText?: string;
  onRetry?: () => void;
}

export function DataStateRow({ colSpan, columns, loading, error, emptyText, onRetry }: DataStateRowProps) {
  if (loading) {
    return (
      <>
        {Array.from({ length: 5 }).map((_, rowIndex) => (
          <tr key={rowIndex} className="border-b last:border-b-0">
            {Array.from({ length: columns }).map((__, colIndex) => (
              <td key={colIndex} className="px-3 py-3">
                <Skeleton className="h-4 w-3/4" />
              </td>
            ))}
          </tr>
        ))}
      </>
    );
  }
  if (error) {
    return (
      <tr>
        <td colSpan={colSpan} className="px-4 py-5">
          <ErrorNotice error={error} onRetry={onRetry} />
        </td>
      </tr>
    );
  }
  return (
    <tr>
      <td colSpan={colSpan} className="px-4 py-12 text-center text-muted-foreground">
        <div className="flex flex-col items-center justify-center gap-2">
          <Inbox className="size-6 opacity-50" />
          <span>{emptyText ?? t("common.empty")}</span>
        </div>
      </td>
    </tr>
  );
}

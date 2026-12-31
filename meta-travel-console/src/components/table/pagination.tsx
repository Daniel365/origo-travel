"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";
import type { PageInfo } from "@/types/common";

interface PaginationProps {
  pageInfo: PageInfo;
  onChange: (input: { page: number }) => void;
}

export function Pagination({ pageInfo, onChange }: PaginationProps) {
  const pages = Math.max(1, Math.ceil(pageInfo.total / Math.max(1, pageInfo.pageSize)));
  return (
    <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
      <span>{t("common.pageInfo", { total: pageInfo.total, page: pageInfo.page, pages })}</span>
      <div className="flex gap-1">
        <Button
          variant="outline"
          size="sm"
          disabled={pageInfo.page <= 1}
          onClick={() => onChange({ page: pageInfo.page - 1 })}
        >
          <ChevronLeft />
          {t("common.prev")}
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={pageInfo.page >= pages}
          onClick={() => onChange({ page: pageInfo.page + 1 })}
        >
          {t("common.next")}
          <ChevronRight />
        </Button>
      </div>
    </div>
  );
}

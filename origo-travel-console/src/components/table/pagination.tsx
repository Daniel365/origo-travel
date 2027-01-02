"use client";

import { useState, type FormEvent } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { t } from "@/i18n";
import type { PageInfo } from "@/types/common";

interface PaginationProps {
  page_info: PageInfo;
  onChange: (input: { page: number; page_size: number }) => void;
  pageSizeOptions?: readonly number[];
  disabled?: boolean;
}

function pageTokens({ page, pages }: { page: number; pages: number }): (number | "ellipsis")[] {
  if (pages <= 7) {
    return Array.from({ length: pages }, (_, index) => index + 1);
  }
  const wanted = new Set<number>([1, pages, page - 1, page, page + 1]);
  if (page <= 3) {
    for (let i = 2; i <= 4; i++) wanted.add(i);
  }
  if (page >= pages - 2) {
    for (let i = pages - 3; i < pages; i++) wanted.add(i);
  }
  const sorted = [...wanted].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b);
  const result: (number | "ellipsis")[] = [];
  for (const num of sorted) {
    if (result.length > 0) {
      const last = result[result.length - 1];
      if (typeof last === "number" && num - last > 1) {
        result.push("ellipsis");
      }
    }
    result.push(num);
  }
  return result;
}

export function Pagination({
  page_info,
  onChange,
  pageSizeOptions = [10, 20, 50, 100],
  disabled = false,
}: PaginationProps) {
  const size = Math.max(1, page_info.page_size);
  const pages = Math.max(1, Math.ceil(page_info.total / size));
  const page = Math.min(pages, Math.max(1, page_info.page));
  const sizes = [...new Set([...pageSizeOptions, size])].sort((a, b) => a - b);

  const [jumpDraft, setJumpDraft] = useState({ page, text: "" });
  const jump = jumpDraft.page === page ? jumpDraft.text : "";
  const setJump = (text: string) => setJumpDraft({ page, text });

  function goToPage(nextPage: number) {
    const target = Math.min(pages, Math.max(1, nextPage));
    if (target !== page_info.page) {
      onChange({ page: target, page_size: size });
    }
  }

  function submitJump(event: FormEvent) {
    event.preventDefault();
    const num = Number(jump.trim());
    if (!jump.trim() || !Number.isFinite(num)) {
      setJump("");
      return;
    }
    goToPage(Math.floor(num));
    setJump("");
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
      <div className="flex flex-wrap items-center gap-3">
        <span>{t("common.pageInfo", { total: page_info.total, page, pages })}</span>
        <label className="flex items-center gap-1.5">
          <span>{t("common.perPage")}</span>
          <select
            value={size}
            disabled={disabled}
            onChange={(event) => onChange({ page: 1, page_size: Number(event.target.value) })}
            className="h-7 rounded-md border bg-background px-1.5 text-xs text-foreground outline-none focus-visible:border-ring disabled:opacity-50"
          >
            {sizes.map((option) => (
              <option key={option} value={option}>
                {option} {t("common.perPageUnit")}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="flex flex-wrap items-center gap-1">
        <Button
          variant="outline"
          size="sm"
          disabled={disabled || page <= 1}
          onClick={() => goToPage(page - 1)}
        >
          <ChevronLeft />
          {t("common.prev")}
        </Button>
        {pageTokens({ page, pages }).map((token, index) =>
          token === "ellipsis" ? (
            <span key={`ellipsis-${index}`} className="px-1.5">
              …
            </span>
          ) : (
            <Button
              key={token}
              variant={token === page ? "default" : "ghost"}
              size="sm"
              className="min-w-7 px-1.5 tabular-nums"
              disabled={disabled}
              onClick={() => goToPage(token)}
            >
              {token}
            </Button>
          ),
        )}
        <Button
          variant="outline"
          size="sm"
          disabled={disabled || page >= pages}
          onClick={() => goToPage(page + 1)}
        >
          {t("common.next")}
          <ChevronRight />
        </Button>
        <form onSubmit={submitJump} className="ml-1 flex items-center gap-1.5">
          <span>{t("common.jumpToPage")}</span>
          <Input
            value={jump}
            onChange={(event) => setJump(event.target.value.replace(/[^0-9]/g, ""))}
            onBlur={() => {
              if (jump.trim()) {
                const num = Number(jump.trim());
                if (Number.isFinite(num)) goToPage(Math.floor(num));
                setJump("");
              }
            }}
            inputMode="numeric"
            aria-label={t("common.jumpToPage")}
            className="h-7 w-14 px-2 text-center text-xs"
          />
          <span>{t("common.pageSuffix")}</span>
        </form>
      </div>
    </div>
  );
}

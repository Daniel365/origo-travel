"use client";

import { Button } from "@/components/ui/button";
import type { Option } from "@/config/options";
import { t } from "@/i18n";

interface FilterChipsProps {
  value: string;
  options: readonly Option[];
  onChange: (input: { value: string }) => void;
}

export function FilterChips({ value, options, onChange }: FilterChipsProps) {
  const all: Option[] = [{ value: "", label: t("common.all") }];
  return (
    <div className="flex flex-wrap gap-1.5">
      {[...all, ...options].map((option) => {
        let variant: "default" | "outline" = "outline";
        if (option.value === value) {
          variant = "default";
        }
        return (
          <Button
            key={option.value || "all"}
            size="sm"
            variant={variant}
            className="rounded-full"
            onClick={() => onChange({ value: option.value })}
          >
            {option.label}
          </Button>
        );
      })}
    </div>
  );
}

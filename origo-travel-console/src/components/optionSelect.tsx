"use client";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { Option } from "@/config/options";

interface OptionSelectProps {
  value: string;
  options: readonly Option[];
  onChange: (input: { value: string }) => void;
  disabled?: boolean;
  size?: "sm" | "default";
}

export function OptionSelect({ value, options, onChange, disabled, size }: OptionSelectProps) {
  const items: Record<string, string> = {};
  for (const option of options) {
    items[option.value] = option.label;
  }
  return (
    <Select
      value={value}
      items={items}
      disabled={disabled}
      onValueChange={(next) => {
        if (typeof next === "string" && next !== value) {
          onChange({ value: next });
        }
      }}
    >
      <SelectTrigger size={size ?? "sm"} className="min-w-28">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

"use client";

import { useState, type KeyboardEvent } from "react";
import { X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { months } from "@/config/options";
import { t } from "@/i18n";
import { cn } from "@/lib/utils";

interface IntInputProps {
  id: string;
  value: number;
  invalid: boolean;
  onChange: (input: { value: number }) => void;
}

function toText({ value }: { value: number }): string {
  if (Number.isFinite(value)) {
    return String(value);
  }
  return "";
}

// 本地保留输入草稿，清空/输入中间态时不把 0 写回表单；外部值变化时同步草稿。
export function IntInput({ id, value, invalid, onChange }: IntInputProps) {
  const [draft, setDraft] = useState(toText({ value }));
  const [synced, setSynced] = useState(value);
  if (synced !== value && !(Number.isNaN(synced) && Number.isNaN(value))) {
    setSynced(value);
    setDraft(toText({ value }));
  }
  return (
    <Input
      id={id}
      inputMode="numeric"
      value={draft}
      aria-invalid={invalid}
      onChange={(event) => {
        const text = event.target.value.trim();
        setDraft(text);
        let next = Number.NaN;
        if (/^-?\d+$/.test(text)) {
          next = Number(text);
        }
        setSynced(next);
        onChange({ value: next });
      }}
    />
  );
}

interface TagInputProps {
  id: string;
  tags: readonly string[];
  invalid: boolean;
  accept: (input: { text: string }) => boolean;
  onChange: (input: { tags: string[] }) => void;
}

export function TagInput({ id, tags, invalid, accept, onChange }: TagInputProps) {
  const [draft, setDraft] = useState("");
  const [rejected, setRejected] = useState(false);

  function commit() {
    const parts = draft
      .split(/[,，\n]/)
      .map((part) => part.trim())
      .filter((part) => part !== "");
    if (parts.length === 0) {
      return;
    }
    const valid = parts.filter((text) => accept({ text }));
    if (valid.length !== parts.length) {
      setRejected(true);
      return;
    }
    const next = [...tags];
    for (const part of valid) {
      if (!next.includes(part)) {
        next.push(part);
      }
    }
    setDraft("");
    setRejected(false);
    onChange({ tags: next });
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter" || event.key === ",") {
      event.preventDefault();
      commit();
      return;
    }
    if (event.key === "Backspace" && draft === "" && tags.length > 0) {
      onChange({ tags: tags.slice(0, -1) });
    }
  }

  return (
    <div
      className={cn(
        "flex min-h-8 w-full flex-wrap items-center gap-1 rounded-lg border border-input px-1.5 py-1 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50",
        (invalid || rejected) && "border-destructive",
      )}
    >
      {tags.map((tag, index) => (
        <span key={`${tag}-${index}`} className="inline-flex h-6 items-center gap-1 rounded-md bg-secondary px-2 text-xs">
          {tag}
          <button
            type="button"
            className="text-muted-foreground hover:text-foreground"
            aria-label={t("common.remove")}
            onClick={() => onChange({ tags: tags.filter((_, i) => i !== index) })}
          >
            <X className="size-3" />
          </button>
        </span>
      ))}
      <input
        id={id}
        value={draft}
        placeholder={t("destinations.form.hints.tagInput")}
        className="h-6 min-w-32 flex-1 bg-transparent px-1 text-sm outline-none placeholder:text-muted-foreground"
        onChange={(event) => {
          setDraft(event.target.value);
          setRejected(false);
        }}
        onKeyDown={onKeyDown}
        onBlur={commit}
      />
    </div>
  );
}

interface MonthPickerProps {
  value: readonly number[];
  onChange: (input: { value: number[] }) => void;
}

export function MonthPicker({ value, onChange }: MonthPickerProps) {
  return (
    <div className="flex flex-wrap gap-1">
      {months.map((month) => {
        const active = value.includes(month);
        return (
          <button
            key={month}
            type="button"
            aria-pressed={active}
            className={cn(
              "h-7 min-w-12 rounded-md border px-2 text-xs transition-colors",
              active && "border-primary bg-primary text-primary-foreground",
              !active && "bg-background hover:bg-muted",
            )}
            onClick={() => {
              if (active) {
                onChange({ value: value.filter((m) => m !== month) });
                return;
              }
              onChange({ value: [...value, month].sort((a, b) => a - b) });
            }}
          >
            {t("destinations.form.month", { month })}
          </button>
        );
      })}
    </div>
  );
}

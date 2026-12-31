"use client";

import { useState, type FormEvent } from "react";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { t } from "@/i18n";

interface SearchBarProps {
  placeholderKey: string;
  onSearch: (input: { keyword: string }) => void;
}

export function SearchBar({ placeholderKey, onSearch }: SearchBarProps) {
  const [keyword, setKeyword] = useState("");

  function submit(event: FormEvent) {
    event.preventDefault();
    onSearch({ keyword: keyword.trim() });
  }

  return (
    <form onSubmit={submit} className="flex w-full max-w-md gap-2">
      <div className="relative flex-1">
        <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={keyword}
          onChange={(event) => setKeyword(event.target.value)}
          placeholder={t(placeholderKey)}
          className="pl-8"
        />
      </div>
      <Button type="submit" variant="outline">
        {t("common.search")}
      </Button>
    </form>
  );
}

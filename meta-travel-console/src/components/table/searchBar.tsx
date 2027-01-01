"use client";

import { useState, type FormEvent } from "react";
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
        <Input
          preset="search"
          clearOnEsc
          value={keyword}
          onChange={(event) => setKeyword(event.target.value)}
          placeholder={t(placeholderKey)}
        />
      </div>
      <Button type="submit" variant="outline">
        {t("common.search")}
      </Button>
    </form>
  );
}

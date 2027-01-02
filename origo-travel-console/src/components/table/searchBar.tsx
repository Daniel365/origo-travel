"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { t } from "@/i18n";

interface SearchBarProps {
  placeholderKey: string;
  onSearch: (input: { keyword: string }) => void;
  /** 受控关键字：传入后外部（URL 回退、全局搜索跳转）变化会同步到输入框 */
  value?: string;
}

export function SearchBar({ placeholderKey, onSearch, value }: SearchBarProps) {
  const [draft, setDraft] = useState({ base: value ?? "", keyword: value ?? "" });
  const keyword = value !== undefined && value !== draft.base ? value : draft.keyword;
  const setKeyword = (text: string) => setDraft({ base: value ?? "", keyword: text });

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

"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { pageSizeDefault } from "@/config/options";
import { tError } from "@/i18n";
import type { ListQuery, PageInfo, Paged } from "@/types/common";

interface UsePagedListInput<T> {
  fetcher: (input: { query: ListQuery }) => Promise<Paged<T>>;
}

export interface PagedListState<T> {
  rows: T[];
  pageInfo: PageInfo;
  loading: boolean;
  query: ListQuery;
  setQuery: (input: { patch: Partial<ListQuery> }) => void;
  reload: () => void;
  replaceRow: (input: { match: (row: T) => boolean; next: T }) => void;
  removeRow: (input: { match: (row: T) => boolean }) => void;
}

export function usePagedList<T>({ fetcher }: UsePagedListInput<T>): PagedListState<T> {
  const [query, setQueryState] = useState<ListQuery>({ page: 1, pageSize: pageSizeDefault });
  const [rows, setRows] = useState<T[]>([]);
  const [pageInfo, setPageInfo] = useState<PageInfo>({ total: 0, page: 1, pageSize: pageSizeDefault });
  const [loading, setLoading] = useState(true);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let active = true;
    fetcher({ query })
      .then((data) => {
        if (!active) {
          return;
        }
        setRows(data.list);
        setPageInfo(data.pageInfo);
      })
      .catch((error: unknown) => {
        if (active) {
          toast.error(tError({ error }));
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [fetcher, query, version]);

  const setQuery = useCallback(({ patch }: { patch: Partial<ListQuery> }) => {
    setLoading(true);
    setQueryState((prev) => ({
      page: patch.page ?? prev.page,
      pageSize: patch.pageSize ?? prev.pageSize,
      keyword: patch.keyword ?? prev.keyword,
      status: patch.status ?? prev.status,
    }));
  }, []);

  const reload = useCallback(() => {
    setLoading(true);
    setVersion((prev) => prev + 1);
  }, []);

  const replaceRow = useCallback(({ match, next }: { match: (row: T) => boolean; next: T }) => {
    setRows((prev) =>
      prev.map((row) => {
        if (match(row)) {
          return next;
        }
        return row;
      }),
    );
  }, []);

  const removeRow = useCallback(({ match }: { match: (row: T) => boolean }) => {
    setRows((prev) => prev.filter((row) => !match(row)));
  }, []);

  return { rows, pageInfo, loading, query, setQuery, reload, replaceRow, removeRow };
}

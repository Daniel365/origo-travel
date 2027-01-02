"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { ListQuery, PageInfo, Paged } from "@/types/common";
import {
  defaultListQuery,
  ensureHistoryHookInstalled,
  parseListQueryFromUrl,
  replaceListQueryInUrl,
  serializeListQuery,
  URL_QUERY_EVENT,
} from "@/lib/urlQuery";

interface UsePagedListInput<T> {
  fetcher: (input: { query: ListQuery }) => Promise<Paged<T>>;
  /** 为 false 时不发请求（配合页面 denied 权限拦截） */
  enabled?: boolean;
  /** 与地址栏 ?page=&pageSize=&keyword=&status= 双向同步，默认开启 */
  urlSync?: boolean;
  defaultQuery?: Partial<ListQuery>;
  /** 额外参与同步的查询字段名 */
  extraQueryKeys?: readonly string[];
}

export interface PagedListState<T> {
  rows: T[];
  page_info: PageInfo;
  loading: boolean;
  error: unknown | null;
  query: ListQuery;
  setQuery: (input: { patch: Partial<ListQuery> }) => void;
  reload: () => void;
  replaceRow: (input: { match: (row: T) => boolean; next: T }) => void;
  removeRow: (input: { match: (row: T) => boolean }) => void;
}

function subscribeUrl(onStoreChange: () => void): () => void {
  ensureHistoryHookInstalled();
  window.addEventListener("popstate", onStoreChange);
  window.addEventListener(URL_QUERY_EVENT, onStoreChange);
  return () => {
    window.removeEventListener("popstate", onStoreChange);
    window.removeEventListener(URL_QUERY_EVENT, onStoreChange);
  };
}

function getUrlSearchSnapshot(): string {
  return window.location.search;
}

function getServerUrlSearchSnapshot(): string {
  return "";
}

function normalizeQuery(prev: ListQuery, patch: Partial<ListQuery>): ListQuery {
  const next: ListQuery = { ...prev };
  for (const [key, value] of Object.entries(patch)) {
    if (value !== undefined) {
      next[key] = value;
    }
  }
  const filterChanged = Object.entries(patch).some(
    ([key, value]) => key !== "page" && value !== undefined && prev[key] !== value,
  );
  if (patch.page === undefined && filterChanged) {
    next.page = 1;
  }
  next.page = Math.max(1, Math.floor(next.page || 1));
  next.page_size = Math.max(1, Math.floor(next.page_size || 20));
  return next;
}

export function usePagedList<T>({
  fetcher,
  enabled = true,
  urlSync = true,
  defaultQuery,
  extraQueryKeys,
}: UsePagedListInput<T>): PagedListState<T> {
  const defaultsKey = JSON.stringify(defaultQuery ?? {});
  const extraKeysKey = (extraQueryKeys ?? []).join("\u0001");

  const urlSearch = useSyncExternalStore(subscribeUrl, getUrlSearchSnapshot, getServerUrlSearchSnapshot);
  const [localQuery, setLocalQuery] = useState<ListQuery>(() => defaultListQuery(defaultQuery));

  // urlSync 开启时以地址栏为唯一事实源（服务端快照为空字符串，hydration 后自动合并地址栏参数）
  const query = useMemo<ListQuery>(() => {
    if (!urlSync) {
      return localQuery;
    }
    return parseListQueryFromUrl({
      defaults: JSON.parse(defaultsKey) as Partial<ListQuery>,
      extraKeys: extraKeysKey ? extraKeysKey.split("\u0001") : [],
      search: urlSearch,
    });
  }, [urlSync, localQuery, urlSearch, defaultsKey, extraKeysKey]);

  const queryRef = useRef(query);
  useEffect(() => {
    queryRef.current = query;
  }, [query]);

  const [version, setVersion] = useState(0);
  const [snapshot, setSnapshot] = useState<{
    key: string | null;
    rows: T[];
    page_info: PageInfo;
    error: unknown | null;
  }>(() => ({
    key: null,
    rows: [],
    page_info: { total: 0, page: query.page, page_size: query.page_size },
    error: null,
  }));

  const requestKey = JSON.stringify({ query, version });

  useEffect(() => {
    if (!enabled) {
      return;
    }
    let active = true;
    fetcher({ query })
      .then((data) => {
        if (!active) {
          return;
        }
        setSnapshot({ key: requestKey, rows: data.list, page_info: data.page_info, error: null });
      })
      .catch((err: unknown) => {
        if (!active) {
          return;
        }
        // 保留旧 rows，由表格三态组件把 error 与 empty 区分开
        setSnapshot((prev) => ({ ...prev, key: requestKey, error: err }));
      });
    return () => {
      active = false;
    };
  }, [fetcher, query, version, enabled, requestKey]);

  const setQuery = useCallback(
    ({ patch }: { patch: Partial<ListQuery> }) => {
      const next = normalizeQuery(queryRef.current, patch);
      if (!urlSync) {
        setLocalQuery(next);
        return;
      }
      const defaults = JSON.parse(defaultsKey) as Partial<ListQuery>;
      const extraKeys = extraKeysKey ? extraKeysKey.split("\u0001") : [];
      const search = serializeListQuery({ query: next, defaults, extraKeys });
      replaceListQueryInUrl({ search });
    },
    [urlSync, defaultsKey, extraKeysKey],
  );

  const reload = useCallback(() => {
    setVersion((prev) => prev + 1);
  }, []);

  const replaceRow = useCallback(({ match, next }: { match: (row: T) => boolean; next: T }) => {
    setSnapshot((prev) => ({
      ...prev,
      rows: prev.rows.map((row) => (match(row) ? next : row)),
    }));
  }, []);

  const removeRow = useCallback(({ match }: { match: (row: T) => boolean }) => {
    setSnapshot((prev) => {
      const removed = prev.rows.some(match);
      return {
        ...prev,
        rows: prev.rows.filter((row) => !match(row)),
        page_info: {
          ...prev.page_info,
          total: Math.max(0, prev.page_info.total - (removed ? 1 : 0)),
        },
      };
    });
  }, []);

  const isCurrent = snapshot.key === requestKey;
  const loading = enabled && !isCurrent;
  const pageInfo: PageInfo = isCurrent
    ? snapshot.page_info
    : { total: snapshot.page_info.total, page: query.page, page_size: query.page_size };

  return {
    rows: snapshot.rows,
    page_info: pageInfo,
    loading,
    error: enabled && isCurrent ? snapshot.error : null,
    query,
    setQuery,
    reload,
    replaceRow,
    removeRow,
  };
}

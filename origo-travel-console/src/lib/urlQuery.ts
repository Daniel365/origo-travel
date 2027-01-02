import { pageSizeDefault } from "@/config/options";
import type { ListQuery } from "@/types/common";

export const URL_QUERY_EVENT = "mt:urlchange";

const MANAGED_KEYS = ["page", "pageSize", "keyword", "status"] as const;

let historyHooked = false;

/** 拦截 pushState/replaceState 派发统一 URL 变更事件，使 Next router.push 也能被列表监听到（监听器自身幂等，无回环）。 */
export function ensureHistoryHookInstalled(): void {
  if (historyHooked || typeof window === "undefined") {
    return;
  }
  historyHooked = true;
  for (const method of ["pushState", "replaceState"] as const) {
    const original = window.history[method];
    window.history[method] = function patchedState(this: History, ...args: Parameters<History["pushState"]>) {
      const result = original.apply(this, args);
      window.dispatchEvent(new Event(URL_QUERY_EVENT));
      return result;
    };
  }
}

function positiveInt(raw: string | null, fallback: number): number {
  if (!raw) {
    return fallback;
  }
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1) {
    return fallback;
  }
  return value;
}

export function defaultListQuery(defaults?: Partial<ListQuery>): ListQuery {
  const base: ListQuery = {
    page: defaults?.page && defaults.page > 0 ? Math.floor(defaults.page) : 1,
    page_size: defaults?.page_size && defaults.page_size > 0 ? Math.floor(defaults.page_size) : pageSizeDefault,
    keyword: defaults?.keyword ?? "",
    status: defaults?.status ?? "",
  };
  for (const [key, value] of Object.entries(defaults ?? {})) {
    if (!(key in base) && value !== undefined) {
      base[key] = value;
    }
  }
  return base;
}

export function parseListQueryFromUrl({
  defaults,
  extraKeys = [],
  search,
}: {
  defaults?: Partial<ListQuery>;
  extraKeys?: readonly string[];
  search?: string;
}): ListQuery {
  const base = defaultListQuery(defaults);
  const rawSearch = search ?? (typeof window === "undefined" ? "" : window.location.search);
  if (!rawSearch && typeof window === "undefined") {
    return base;
  }
  const params = new URLSearchParams(rawSearch);
  const pageRaw = params.get("page");
  const pageSizeRaw = params.get("pageSize");
  const next: ListQuery = {
    ...base,
    page: pageRaw === null ? base.page : positiveInt(pageRaw, 1),
    page_size: pageSizeRaw === null ? base.page_size : positiveInt(pageSizeRaw, base.page_size),
    keyword: params.has("keyword") ? (params.get("keyword") ?? "").trim() : base.keyword ?? "",
    status: params.has("status") ? (params.get("status") ?? "") : base.status ?? "",
  };
  for (const key of extraKeys) {
    if (params.has(key)) {
      next[key] = (params.get(key) ?? "").trim();
    }
  }
  return next;
}

export function serializeListQuery({
  query,
  defaults,
  extraKeys = [],
}: {
  query: ListQuery;
  defaults?: Partial<ListQuery>;
  extraKeys?: readonly string[];
}): string {
  const base = defaultListQuery(defaults);
  const params = new URLSearchParams(typeof window !== "undefined" ? window.location.search : "");
  const managed = new Set<string>([...MANAGED_KEYS, ...extraKeys]);
  for (const key of managed) {
    params.delete(key);
  }

  const appendIfDiff = (key: string, value: string | number | undefined, fallback: string | number | undefined) => {
    if (value === undefined || value === "" || value === fallback) {
      return;
    }
    params.set(key, String(value));
  };

  appendIfDiff("page", query.page, base.page);
  appendIfDiff("pageSize", query.page_size, base.page_size);
  appendIfDiff("keyword", query.keyword, base.keyword ?? "");
  appendIfDiff("status", query.status, base.status ?? "");
  for (const key of extraKeys) {
    appendIfDiff(key, query[key], base[key]);
  }
  return params.toString();
}

export function replaceListQueryInUrl({ search, notify = true }: { search: string; notify?: boolean }): void {
  if (typeof window === "undefined") {
    return;
  }
  const url = `${window.location.pathname}${search ? `?${search}` : ""}${window.location.hash}`;
  window.history.replaceState(window.history.state, "", url);
  if (notify) {
    window.dispatchEvent(new Event(URL_QUERY_EVENT));
  }
}

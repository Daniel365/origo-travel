
export type SnakeKey<S extends string> = S extends `${infer Head}${infer Rest}`
  ? Uppercase<Head> extends Head
    ? Lowercase<Head> extends Head
      ? `${Head}${SnakeKey<Rest>}`
      : `_${Lowercase<Head>}${SnakeKey<Rest>}`
    : `${Head}${SnakeKey<Rest>}`
  : S;

export type SnakeKeys<T> = T extends string | number | boolean | null | undefined
  ? T
  : T extends Date
    ? string
    : T extends Array<infer U>
      ? SnakeKeys<U>[]
      : T extends object
        ? { [K in keyof T as K extends string ? SnakeKey<K> : never]: SnakeKeys<T[K]> }
        : T;

const camelKeyCache = new Map<string, string>();
const snakeKeyCache = new Map<string, string>();

export function toSnakeKey(key: string): string {
  let cached = camelKeyCache.get(key);
  if (!cached) {
    cached = key.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase();
    camelKeyCache.set(key, cached);
  }
  return cached;
}

export function toCamelKey(key: string): string {
  let cached = snakeKeyCache.get(key);
  if (!cached) {
    cached = key.replace(/_([a-z0-9])/g, (_, ch: string) => ch.toUpperCase());
    snakeKeyCache.set(key, cached);
  }
  return cached;
}

function isPlainObject(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val) && !(val instanceof Date);
}

/** Deeply converts object keys from camelCase to snake_case (arrays recursed, primitives untouched). */
export function camelToSnakeDeep<T>(value: T): SnakeKeys<T> {
  if (Array.isArray(value)) return value.map((item) => camelToSnakeDeep(item)) as unknown as SnakeKeys<T>;
  if (isPlainObject(value)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      out[toSnakeKey(k)] = camelToSnakeDeep(v);
    }
    return out as SnakeKeys<T>;
  }
  return value as unknown as SnakeKeys<T>;
}

/** Deeply converts object keys from snake_case to camelCase. */
export function snakeToCamelDeep<T>(value: T): T {
  if (Array.isArray(value)) return value.map((item) => snakeToCamelDeep(item)) as unknown as T;
  if (isPlainObject(value)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      out[toCamelKey(k)] = snakeToCamelDeep(v);
    }
    return out as T;
  }
  return value;
}

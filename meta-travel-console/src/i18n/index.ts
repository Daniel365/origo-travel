import { ApiError } from "@/api/apiError";
import { zhCN } from "./zhCN";

type Params = Record<string, string | number>;

function lookup({ key }: { key: string }): string | undefined {
  let node: unknown = zhCN;
  for (const part of key.split(".")) {
    if (!node || typeof node !== "object" || !(part in node)) {
      return undefined;
    }
    node = Reflect.get(node, part);
  }
  if (typeof node === "string") {
    return node;
  }
  return undefined;
}

function fill({ text, params }: { text: string; params?: Params }): string {
  if (!params) {
    return text;
  }
  return text.replace(/\{(\w+)\}/g, (whole: string, name: string) => {
    if (name in params) {
      return String(params[name]);
    }
    return whole;
  });
}

export function has({ key }: { key: string }): boolean {
  return lookup({ key }) !== undefined;
}

// 契约规定的调用形式 t('namespace.key', params?)；缺失的 key 原样返回，便于发现漏译。
export function t(key: string, params?: Params): string {
  const text = lookup({ key });
  if (text === undefined) {
    return key;
  }
  return fill({ text, params });
}

export function tCode({ code }: { code: string }): string {
  const key = `errors.${code}`;
  if (has({ key })) {
    return t(key);
  }
  return t("errors.UNKNOWN");
}

export function tError({ error }: { error: unknown }): string {
  if (error instanceof ApiError) {
    return tCode({ code: error.code });
  }
  return t("errors.UNKNOWN");
}

export function tEnum({ name, value }: { name: string; value: string }): string {
  return t(`enums.${name}.${value}`);
}

import { kbFetchJson } from '../client';

export const CURRENCY_NAMES_ZH: Record<string, string> = {
  MYR: '马来西亚林吉特（令吉）',
  JPY: '日元',
  SGD: '新加坡元',
  THB: '泰铢',
  IDR: '印尼盾',
  USD: '美元',
  EUR: '欧元',
  GBP: '英镑',
  LAK: '老挝基普',
  KHR: '柬埔寨瑞尔',
  MMK: '缅甸元',
  VND: '越南盾',
  PHP: '菲律宾比索',
  BND: '文莱元',
};

export interface FxRateResult {
  rate: number;
  provider: 'frankfurter' | 'open_er_api';
  sourceLabel: string;
  sourceUrl: string;
}

/**
 * 优先用 Frankfurter（ECB 参考汇率，仅覆盖约 30 种主要货币）；
 * 对老挝基普 LAK、柬埔寨瑞尔 KHR、缅甸元 MMK 等小币种自动降级到 open.er-api.com 每日免费汇率。
 */
export async function fetchCnyExchangeRateDetailed(currencyCode: string): Promise<FxRateResult | null> {
  if (!currencyCode || currencyCode === 'CNY') {
    return { rate: 1, provider: 'frankfurter', sourceLabel: 'CNY 本币', sourceUrl: 'https://frankfurter.dev' };
  }
  try {
    const data = await kbFetchJson<{ rates?: Record<string, number> }>(
      `https://api.frankfurter.dev/v1/latest?base=EUR&symbols=CNY,${encodeURIComponent(currencyCode)}`,
    );
    const cny = data.rates?.CNY;
    const cur = data.rates?.[currencyCode];
    if (cny && cur) {
      const raw = cny / cur;
      return {
        rate: raw < 0.01 ? Number(raw.toFixed(6)) : Number(raw.toFixed(4)),
        provider: 'frankfurter',
        sourceLabel: '欧洲央行参考汇率（Frankfurter）',
        sourceUrl: 'https://frankfurter.dev',
      };
    }
  } catch {
    // 非 ECB 币种 Frankfurter 返回 404，落入下方 open.er-api 兜底
  }

  const fallback = await kbFetchJson<{ result?: string; rates?: Record<string, number> }>(
    'https://open.er-api.com/v6/latest/USD',
  );
  if (fallback.result !== 'success') return null;
  const usdCny = fallback.rates?.CNY;
  const usdCur = fallback.rates?.[currencyCode];
  if (!usdCny || !usdCur) return null;
  const raw = usdCny / usdCur;
  return {
    rate: raw < 0.01 ? Number(raw.toFixed(6)) : Number(raw.toFixed(4)),
    provider: 'open_er_api',
    sourceLabel: 'ExchangeRate-API 每日参考汇率',
    sourceUrl: 'https://www.exchangerate-api.com',
  };
}

export async function fetchCnyExchangeRate(currencyCode: string): Promise<number | null> {
  const r = await fetchCnyExchangeRateDetailed(currencyCode);
  return r ? r.rate : null;
}

/** 带限速、明确 User-Agent 与超时的公开 API / 公开页面抓取客户端（不伪造指纹、不绕验证码）。 */
const UA = 'OrigoTravelKbBot/1.0 (https://origo.travel; contact: admin@origo.travel)';

const lastHitByHost = new Map<string, number>();

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function throttled(url: string, minGapMs: number): Promise<void> {
  const host = new URL(url).hostname;
  const prev = lastHitByHost.get(host) || 0;
  const wait = Math.max(0, minGapMs - (Date.now() - prev));
  if (wait > 0) await sleep(wait);
  lastHitByHost.set(host, Date.now());
}

function gapFor(url: string): number {
  const host = new URL(url).hostname;
  if (host.endsWith('wikipedia.org') || host.endsWith('wikidata.org') || host.endsWith('wikivoyage.org')) {
    return 1300; // 遵守 Wikimedia User-Agent Policy
  }
  if (host.includes('cs.mfa.gov.cn')) return 1500;
  if (host.includes('overpass-api')) return 3500;
  return 350;
}

export async function kbFetch(url: string, timeoutMs = 25000): Promise<Response> {
  await throttled(url, gapFor(url));
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': UA,
        'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
      },
      redirect: 'follow',
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} for ${url}`);
    }
    return res;
  } finally {
    clearTimeout(timer);
  }
}

export async function kbFetchJson<T = Record<string, unknown>>(url: string): Promise<T> {
  const res = await kbFetch(url);
  return (await res.json()) as T;
}

export async function kbFetchText(url: string): Promise<string> {
  const res = await kbFetch(url);
  return res.text();
}

export function stripHtml(input: string): string {
  return input
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

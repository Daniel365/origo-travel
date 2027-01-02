import { kbFetchJson, stripHtml } from '../client';

export interface WikivoyageDigest {
  lang: 'zh' | 'en';
  title: string;
  sourceUrl: string;
  sections: Record<string, string>;
}

const SECTION_RULES: { key: string; patterns: RegExp }[] = [
  { key: 'climate', patterns: /气候|天气|季节|Climate|Weather/i },
  { key: 'visa', patterns: /签证|入境|护照|Visas?|Entry requirements/i },
  { key: 'transport', patterns: /抵达|交通|机场|出行|Get in|Get around/i },
  { key: 'safety', patterns: /安全|治安|Stay safe|Safety/i },
  { key: 'culture', patterns: /文化|礼仪|习俗|购物|餐饮|Respect|Culture|Buy|Eat/i },
];

async function fetchSiteDigest(
  lang: 'zh' | 'en',
  host: string,
  title: string,
): Promise<WikivoyageDigest | null> {
  const secRes = await kbFetchJson<{
    parse?: { title?: string; sections?: { index: number; line: string }[] };
  }>(
    `https://${host}/w/api.php?action=parse&page=${encodeURIComponent(title)}&prop=sections&redirects=1&format=json`,
  );
  const sectionsMeta = secRes.parse?.sections || [];
  if (!secRes.parse?.title || !sectionsMeta.length) return null;

  const picked: Record<string, number> = {};
  for (const rule of SECTION_RULES) {
    const found = sectionsMeta.find((s) => rule.patterns.test(stripHtml(s.line)));
    if (found && !(rule.key in picked)) picked[rule.key] = found.index;
  }
  const keys = Object.keys(picked);
  if (keys.length === 0) return null;

  const result: Record<string, string> = {};
  for (const key of keys.slice(0, 4)) {
    const idx = picked[key];
    const htmlRes = await kbFetchJson<{
      parse?: { text?: { '*': string } };
    }>(
      `https://${host}/w/api.php?action=parse&page=${encodeURIComponent(secRes.parse.title)}&prop=text&section=${idx}&redirects=1&format=json`,
    );
    const text = stripHtml(htmlRes.parse?.text?.['*'] || '');
    if (text.length >= 60) {
      result[key] = text.slice(0, 1100);
    }
  }
  if (Object.keys(result).length === 0) return null;
  return {
    lang,
    title: secRes.parse.title,
    sourceUrl: `https://${host}/wiki/${encodeURIComponent(secRes.parse.title.replace(/\s+/g, '_'))}`,
    sections: result,
  };
}

/** 优先中文维基导游，有效段落过少时回退英文维基导游（CC BY-SA 4.0，保留来源链接）。 */
export async function fetchWikivoyageDigest(zhName: string, enName: string): Promise<WikivoyageDigest | null> {
  try {
    const zh = await fetchSiteDigest('zh', 'zh.wikivoyage.org', zhName);
    if (zh && Object.keys(zh.sections).length >= 3) return zh;
  } catch {
    // 中文站失败时回退英文站
  }
  try {
    return await fetchSiteDigest('en', 'en.wikivoyage.org', enName || zhName);
  } catch {
    return null;
  }
}

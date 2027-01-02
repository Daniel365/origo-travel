import { kbFetchJson } from '../client';

export interface WikipediaSummary {
  lang: 'zh' | 'en';
  title: string;
  extract: string;
  imageUrl: string | null;
  sourceUrl: string;
}

interface WikiQueryResp {
  query?: {
    pages?: Record<string, {
      title?: string;
      extract?: string;
      fullurl?: string;
      original?: { source?: string };
      thumbnail?: { source?: string };
      missing?: boolean;
    }>;
  };
}

async function queryLang(lang: 'zh' | 'en', titles: string[]): Promise<WikipediaSummary | null> {
  const base = `https://${lang}.wikipedia.org/w/api.php`;
  for (const title of titles.filter(Boolean)) {
    const url = `${base}?action=query&prop=extracts|info|pageimages&explaintext=1&exchars=16000&inprop=url&piprop=original|thumbnail&pithumbsize=1200&redirects=1&format=json&titles=${encodeURIComponent(title)}`;
    try {
      const data = await kbFetchJson<WikiQueryResp>(url);
      const pages = data.query?.pages || {};
      const page = Object.values(pages)[0];
      if (!page || page.missing || !page.extract || page.extract.trim().length < 60) continue;
      const clean = page.extract.replace(/\n{3,}/g, '\n\n').trim();
      return {
        lang,
        title: page.title || title,
        extract: clean.slice(0, 15000),
        imageUrl: page.original?.source || page.thumbnail?.source || null,
        sourceUrl: page.fullurl || `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(title)}`,
      };
    } catch {
      // 尝试下一个候选标题
    }
  }
  return null;
}

export async function fetchWikipediaSummary(
  zhName: string,
  enName: string,
): Promise<WikipediaSummary | null> {
  const zh = await queryLang('zh', [zhName, `${zhName} (国家)`]);
  if (zh) return zh;
  return queryLang('en', [enName]);
}

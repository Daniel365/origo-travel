import { kbFetchText, stripHtml } from '../client';

export interface ConsularNotice {
  title: string;
  url: string;
  date: string;
}

const NOTICE_URL = 'https://cs.mfa.gov.cn/zggmcg/aqtx/';

export async function fetchConsularNotices(countryZhName: string, countryEnName: string): Promise<ConsularNotice[]> {
  const url = process.env.CONSULAR_NOTICE_URL || NOTICE_URL;
  const html = await kbFetchText(url);
  if (/ColumnName"\s+content="系统维护/.test(html) || /<title>系统维护/.test(html)) {
    throw new Error('中国领事服务网当前返回「系统维护」页面，安全提醒需人工前往 cs.mfa.gov.cn 核验（草稿不自动写安全字段）');
  }
  const out: ConsularNotice[] = [];
  const anchorRe = /<a\b([^>]*)href="([^"]+)"([^>]*)>([\s\S]*?)<\/a>([\s\S]{0,120}?)(?=<a\b|$)/gi;
  let m: RegExpExecArray | null;
  while ((m = anchorRe.exec(html)) !== null && out.length < 5) {
    const href = m[2];
    const text = stripHtml(m[4] || '');
    const tail = stripHtml(m[5] || '');
    if (!text || text.length < 6 || !/提醒|安全|领事|注意/.test(text)) continue;
    if (countryZhName && text.includes(countryZhName)) {
      const url = href.startsWith('http') ? href : `https://cs.mfa.gov.cn${href.startsWith('/') ? '' : '/'}${href}`;
      const dm = tail.match(/\d{4}[-./年]\d{1,2}[-./月]\d{1,2}/);
      out.push({ title: text, url, date: dm ? dm[0] : '' });
    } else if (countryEnName && new RegExp(countryEnName.slice(0, 6), 'i').test(text)) {
      const url = href.startsWith('http') ? href : `https://cs.mfa.gov.cn${href.startsWith('/') ? '' : '/'}${href}`;
      out.push({ title: text, url, date: '' });
    }
  }
  return out;
}

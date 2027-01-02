import { kbFetchJson } from './client';

export interface DiscoveredCountryCandidate {
  code: string;
  name: string;
  nameEn: string;
  qid: string;
  iso2?: string;
}

/** 热门出境国家候选池：当关键词是地区/大洲（如「东南亚」「欧洲」）或 wbsearchentities 命中不足时兜底匹配。 */
const COUNTRY_POOL: Array<{ zh: string; en: string; region: string }> = [
  { zh: '泰国', en: 'Thailand', region: '东南亚 亚洲' },
  { zh: '越南', en: 'Vietnam', region: '东南亚 亚洲' },
  { zh: '印度尼西亚', en: 'Indonesia', region: '东南亚 亚洲 印尼' },
  { zh: '新加坡', en: 'Singapore', region: '东南亚 亚洲' },
  { zh: '菲律宾', en: 'Philippines', region: '东南亚 亚洲' },
  { zh: '柬埔寨', en: 'Cambodia', region: '东南亚 亚洲' },
  { zh: '老挝', en: 'Laos', region: '东南亚 亚洲' },
  { zh: '缅甸', en: 'Myanmar', region: '东南亚 亚洲' },
  { zh: '文莱', en: 'Brunei', region: '东南亚 亚洲' },
  { zh: '东帝汶', en: 'East Timor', region: '东南亚 亚洲' },
  { zh: '日本', en: 'Japan', region: '东亚 亚洲' },
  { zh: '韩国', en: 'South Korea', region: '东亚 亚洲 韩国' },
  { zh: '蒙古', en: 'Mongolia', region: '东亚 亚洲' },
  { zh: '马尔代夫', en: 'Maldives', region: '南亚 海岛' },
  { zh: '斯里兰卡', en: 'Sri Lanka', region: '南亚 亚洲' },
  { zh: '尼泊尔', en: 'Nepal', region: '南亚 亚洲' },
  { zh: '印度', en: 'India', region: '南亚 亚洲' },
  { zh: '阿联酋', en: 'United Arab Emirates', region: '中东 西亚' },
  { zh: '土耳其', en: 'Turkey', region: '中东 欧洲 西亚' },
  { zh: '埃及', en: 'Egypt', region: '非洲 北非' },
  { zh: '摩洛哥', en: 'Morocco', region: '非洲 北非' },
  { zh: '肯尼亚', en: 'Kenya', region: '非洲 东非' },
  { zh: '法国', en: 'France', region: '欧洲 西欧' },
  { zh: '意大利', en: 'Italy', region: '欧洲 南欧' },
  { zh: '西班牙', en: 'Spain', region: '欧洲 南欧' },
  { zh: '葡萄牙', en: 'Portugal', region: '欧洲 南欧' },
  { zh: '瑞士', en: 'Switzerland', region: '欧洲 中欧' },
  { zh: '德国', en: 'Germany', region: '欧洲 中欧' },
  { zh: '英国', en: 'United Kingdom', region: '欧洲 西欧 英国' },
  { zh: '希腊', en: 'Greece', region: '欧洲 南欧' },
  { zh: '奥地利', en: 'Austria', region: '欧洲 中欧' },
  { zh: '捷克', en: 'Czech Republic', region: '欧洲 中欧' },
  { zh: '匈牙利', en: 'Hungary', region: '欧洲 中欧' },
  { zh: '荷兰', en: 'Netherlands', region: '欧洲 西欧' },
  { zh: '澳大利亚', en: 'Australia', region: '大洋洲 澳洲' },
  { zh: '新西兰', en: 'New Zealand', region: '大洋洲' },
  { zh: '美国', en: 'United States', region: '北美洲 美国' },
  { zh: '加拿大', en: 'Canada', region: '北美洲' },
  { zh: '墨西哥', en: 'Mexico', region: '北美洲' },
  { zh: '巴西', en: 'Brazil', region: '南美洲 南美' },
  { zh: '阿根廷', en: 'Argentina', region: '南美洲 南美' },
  { zh: '秘鲁', en: 'Peru', region: '南美洲 南美' },
  { zh: '智利', en: 'Chile', region: '南美洲 南美' },
];

function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 56);
}

async function searchEntityIdsByLabel(keyword: string): Promise<string[]> {
  const url = `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(keyword)}&language=zh&uselang=zh&format=json&type=item&limit=8`;
  const data = await kbFetchJson<{ search?: Array<{ id: string }> }>(url);
  return (data.search || []).map((x) => x.id).filter((id) => /^Q\d+$/.test(id));
}

/**
 * 从 Wikidata 发现尚未入库的主权国家（P31=Q6256）候选目的地：
 * 支持传具体国家名（如「泰国」「Thailand」）或区域关键词（如「东南亚」「欧洲」「海岛」）。
 */
export async function discoverCountryCandidates({
  keyword,
  limit = 3,
  existing,
}: {
  keyword: string;
  limit?: number;
  existing: Array<{ code: string; name: string; keywords?: string[] }>;
}): Promise<DiscoveredCountryCandidate[]> {
  const kw = keyword.trim();
  if (!kw) return [];
  const lower = kw.toLowerCase();

  // 1. 汇总候选 QID（精确搜索 + 热门池区域/名称匹配）
  const qidSet = new Set<string>();
  try {
    for (const id of await searchEntityIdsByLabel(kw)) qidSet.add(id);
  } catch {
    // wbsearchentities 失败时仍可走热门池匹配
  }
  const poolMatched = COUNTRY_POOL.filter(
    (c) => c.zh.includes(kw) || c.en.toLowerCase().includes(lower) || c.region.toLowerCase().includes(lower),
  );
  // 若关键词精确命中池内国家名，把池内精确匹配放在最前面
  const exactPool = poolMatched.filter((c) => c.zh === kw || c.en.toLowerCase() === lower);
  const orderedPool = [...exactPool, ...poolMatched.filter((c) => !exactPool.includes(c))];

  // 池内国家用英文名在 SPARQL 中精确反查 QID，避免消歧义页
  let poolQidMap = new Map<string, string>();
  if (orderedPool.length) {
    const names = Array.from(new Set(orderedPool.map((c) => c.en)));
    const values = names.map((n) => `"${n.replace(/"/g, '')}"@en`).join(' ');
    const sparql = `SELECT ?item ?label WHERE { VALUES ?label { ${values} } ?item rdfs:label ?label; wdt:P31 wd:Q6256. }`;
    try {
      const data = await kbFetchJson<{ results?: { bindings?: Array<{ item?: { value: string }; label?: { value: string } }> } }>(
        `https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(sparql)}`,
      );
      for (const b of data.results?.bindings || []) {
        const qid = (b.item?.value || '').split('/').pop() || '';
        if (qid && b.label?.value) poolQidMap.set(b.label.value, qid);
      }
    } catch {
      poolQidMap = new Map();
    }
  }

  // 组装有序候选 QID（精确搜索优先仅当关键词不是区域泛词时）
  const isBroadRegion = orderedPool.length > 1 && !exactPool.length;
  const orderedQids: string[] = [];
  if (!isBroadRegion) {
    for (const id of qidSet) orderedQids.push(id);
    for (const c of orderedPool) {
      const qid = poolQidMap.get(c.en);
      if (qid && !orderedQids.includes(qid)) orderedQids.push(qid);
    }
  } else {
    for (const c of orderedPool) {
      const qid = poolQidMap.get(c.en);
      if (qid && !orderedQids.includes(qid)) orderedQids.push(qid);
    }
  }
  if (!orderedQids.length) return [];

  // 2. 批量 SPARQL 拉国家详情并过滤 P31=Q6256
  const values = orderedQids.map((q) => `wd:${q}`).join(' ');
  const detailQuery = `SELECT ?item ?labelZh ?labelEn ?iso2 WHERE {
  VALUES ?item { ${values} }
  ?item wdt:P31 wd:Q6256.
  OPTIONAL { ?item rdfs:label ?labelZhCn. FILTER(lang(?labelZhCn) = "zh-cn") }
  OPTIONAL { ?item rdfs:label ?labelZh. FILTER(lang(?labelZh) = "zh") }
  OPTIONAL { ?item rdfs:label ?labelEn. FILTER(lang(?labelEn) = "en") }
  OPTIONAL { ?item wdt:P297 ?iso2. }
}`;
  const detailData = await kbFetchJson<{
    results?: {
      bindings?: Array<{
        item?: { value: string };
        labelZh?: { value: string };
        labelZhCn?: { value: string };
        labelEn?: { value: string };
        iso2?: { value: string };
      }>;
    };
  }>(`https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(detailQuery)}`);
  const byQid = new Map<string, { nameZh?: string; nameEn?: string; iso2?: string }>();
  for (const b of detailData.results?.bindings || []) {
    const qid = (b.item?.value || '').split('/').pop() || '';
    if (!qid) continue;
    byQid.set(qid, { nameZh: b.labelZhCn?.value || b.labelZh?.value, nameEn: b.labelEn?.value, iso2: b.iso2?.value });
  }

  const existingCodes = new Set(existing.map((d) => d.code.toLowerCase()));
  const existingNames = new Set(existing.map((d) => d.name));
  const existingKeywords = new Set(existing.flatMap((d) => (d.keywords || []).map((k) => k.toLowerCase())));
  const usedCodes = new Set<string>();

  const out: DiscoveredCountryCandidate[] = [];
  for (const qid of orderedQids) {
    const info = byQid.get(qid);
    if (!info?.nameEn) continue;
    const name = info.nameZh || info.nameEn;
    // 排除已入库（按中文名 / 英文名关键词 / code）
    let code = slugify(info.nameEn);
    if (!code) continue;
    if (existingNames.has(name) || existingKeywords.has(info.nameEn.toLowerCase()) || existingCodes.has(code)) continue;
    let candidateCode = code;
    let suffix = 2;
    while (existingCodes.has(candidateCode) || usedCodes.has(candidateCode)) {
      candidateCode = `${code}-${suffix++}`;
    }
    usedCodes.add(candidateCode);
    out.push({ code: candidateCode, name, nameEn: info.nameEn, qid, iso2: info.iso2 });
    if (out.length >= limit) break;
  }
  return out;
}

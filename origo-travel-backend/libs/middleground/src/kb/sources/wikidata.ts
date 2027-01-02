import { kbFetchJson } from '../client';

export interface WikidataCountryInfo {
  qid: string;
  enName: string;
  zhName: string;
  aliases: string[];
  currencyQid: string;
  currencyCode: string;
  capitalQid: string;
  lat: number | null;
  lng: number | null;
  timezone: string;
  sourceUrl: string;
}

const CURRENCY_QID_TO_CODE: Record<string, string> = {
  Q83092: 'MYR', // ringgit
  Q12035: 'JPY', // Japanese yen
  Q4916: 'USD',
  Q28853: 'SGD',
  Q8330: 'THB',
  Q1388829: 'IDR',
  Q61992: 'EUR',
  Q25248: 'GBP',
};

function claimIds(entity: Record<string, unknown>, prop: string): string[] {
  const claims = (entity.claims as Record<string, { mainsnak?: { datavalue?: { value?: { id?: string } } } }[]>) || {};
  return (claims[prop] || [])
    .map((c) => c.mainsnak?.datavalue?.value?.id)
    .filter((id): id is string => Boolean(id));
}

export async function fetchWikidataCountry(
  query: string,
  fallbackCapital?: { lat: number; lng: number },
): Promise<WikidataCountryInfo | null> {
  const searchUrl = `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(query)}&language=zh-cn&uselang=zh-cn&type=item&limit=6&format=json`;
  const search = await kbFetchJson<{
    search?: { id: string; label?: string; description?: string }[];
  }>(searchUrl);
  const list = search.search || [];
  const hit =
    list.find((s) => /country|国家/i.test(s.description || '') && !/president|prime minister|capital/i.test(s.description || '')) ||
    list.find((s) => /country|国家/i.test(s.description || '')) ||
    null;
  if (!hit) return null;
  return fetchWikidataCountryByQid({ qid: hit.id, fallbackLabel: hit.label, fallbackCapital });
}

/** 直接按已验证的国家 QID 拉取实体详情，避免按名字模糊搜索误匹配「总统/总理」等职位的实体。 */
export async function fetchWikidataCountryByQid({
  qid,
  fallbackLabel,
  fallbackCapital,
}: {
  qid: string;
  fallbackLabel?: string;
  fallbackCapital?: { lat: number; lng: number };
}): Promise<WikidataCountryInfo | null> {
  if (!/^Q\d+$/.test(qid)) return null;
  const entUrl = `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${qid}&props=claims|labels|aliases&languages=zh-cn|zh|en&format=json`;
  const entRes = await kbFetchJson<{ entities: Record<string, Record<string, unknown>> }>(entUrl);
  const entity = entRes.entities[qid] || {};
  const labels = entity.labels as Record<string, { value: string }> | undefined;
  const aliasesRaw = entity.aliases as Record<string, { value: string }[]> | undefined;

  const currencyQid = claimIds(entity, 'P38')[0] || '';
  const capitalQid = claimIds(entity, 'P36')[0] || '';
  let currencyCode = CURRENCY_QID_TO_CODE[currencyQid] || '';

  let capitalLat: number | null = null;
  let capitalLng: number | null = null;
  let timezone = '';
  const extraIds = [currencyQid, capitalQid].filter(Boolean).join('|');
  if (extraIds) {
    const extraRes = await kbFetchJson<{ entities: Record<string, Record<string, unknown>> }>(
      `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${extraIds}&props=claims|labels&languages=zh|en|mul&format=json`,
    );
    if (currencyQid && !currencyCode) {
      const cEnt = extraRes.entities[currencyQid] || {};
      const isoClaims = ((cEnt.claims as Record<string, { mainsnak?: { datavalue?: { value?: unknown } } }[]>)?.P498 || []);
      const iso = isoClaims[0]?.mainsnak?.datavalue?.value;
      if (typeof iso === 'string') currencyCode = iso;
    }
    if (capitalQid) {
      const cap = extraRes.entities[capitalQid] || {};
      const p625 = ((cap.claims as Record<string, { mainsnak?: { datavalue?: { value?: { latitude?: number; longitude?: number } } } }[]>)?.P625 || [])[0];
      capitalLat = p625?.mainsnak?.datavalue?.value?.latitude ?? null;
      capitalLng = p625?.mainsnak?.datavalue?.value?.longitude ?? null;
      timezone = (cap.labels as Record<string, { value: string }>)?.en?.value || '';
    }
  }

  const selfP625 = ((entity.claims as Record<string, { mainsnak?: { datavalue?: { value?: { latitude?: number; longitude?: number } } } }[]>)?.P625 || [])[0];
  const lat = capitalLat ?? selfP625?.mainsnak?.datavalue?.value?.latitude ?? fallbackCapital?.lat ?? null;
  const lng = capitalLng ?? selfP625?.mainsnak?.datavalue?.value?.longitude ?? fallbackCapital?.lng ?? null;

  const enLabel = labels?.en?.value || '';
  const aliases = Array.from(
    new Set([
      enLabel,
      ...(aliasesRaw?.en || []).map((a) => a.value),
    ].filter(Boolean)),
  );

  return {
    qid,
    enName: enLabel,
    zhName: labels?.['zh-cn']?.value || labels?.zh?.value || fallbackLabel || qid,
    aliases,
    currencyQid,
    currencyCode,
    capitalQid,
    lat,
    lng,
    timezone,
    sourceUrl: `https://www.wikidata.org/wiki/${qid}`,
  };
}

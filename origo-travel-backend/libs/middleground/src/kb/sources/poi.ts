import { kbFetchJson } from '../client';

export interface WikidataPoiCandidate {
  osmKey: string; // 兼容统一导入字段（存 wikidata QID）
  qid: string;
  name: string;
  nameEn?: string;
  category: string;
  lat: number;
  lng: number;
  osmType: string;
  osmId: number;
  wikidataQid: string | null;
  sourceUrl: string;
  summaryDraft: string;
}

interface SparqlBinding {
  item?: { value?: string };
  itemLabel?: { value?: string };
  itemDescription?: { value?: string };
  coord?: { value?: string };
  typeLabel?: { value?: string };
}

/**
 * 从 Wikidata SPARQL 拉取指定中心点半径内的著名景点与博物馆（Q570116 旅游景点 / Q33506 博物馆）。
 * 相比公共 Overpass 实例（常出现超时/过载 504），Wikidata SPARQL 更稳定且自带中英文名称与坐标。
 * 许可：Wikidata 结构化数据 CC0 公有领域，可直接入库商用。
 */
export async function fetchWikidataPoiCandidates(
  lat: number,
  lng: number,
  radiusKm = 80,
  limit = 50,
): Promise<WikidataPoiCandidate[]> {
  const sparql = `
SELECT DISTINCT ?item ?itemLabel ?itemDescription ?coord ?typeLabel WHERE {
  SERVICE wikibase:around {
    ?item wdt:P625 ?coord .
    bd:serviceParam wikibase:center "Point(${lng} ${lat})"^^geo:wktLiteral .
    bd:serviceParam wikibase:radius "${Math.min(radiusKm, 120)}" .
  }
  {
    { ?item wdt:P31 wd:Q570116 } UNION { ?item wdt:P31/wdt:P279* wd:Q33506 } UNION { ?item wdt:P31/wdt:P279* wd:Q839954 } UNION { ?item wdt:P31/wdt:P279* wd:Q18638104 }
  }
  OPTIONAL { ?item wdt:P31 ?type }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "zh,en". }
} LIMIT ${Math.min(limit * 2, 150)}`;

  const url = `https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(sparql)}`;
  const data = await kbFetchJson<{ results?: { bindings?: SparqlBinding[] } }>(url);
  const bindings = data.results?.bindings || [];
  const seenQid = new Set<string>();
  const out: WikidataPoiCandidate[] = [];
  for (const b of bindings) {
    const itemUri = b.item?.value || '';
    const qid = itemUri.split('/').pop() || '';
    if (!qid || seenQid.has(qid)) continue;
    const label = (b.itemLabel?.value || '').trim();
    // 排除纯 QID 无标签结果
    if (!label || /^Q\d+$/.test(label)) continue;
    const m = (b.coord?.value || '').match(/Point\(([-\d.]+)\s+([-\d.]+)\)/);
    if (!m) continue;
    const plng = Number(m[1]);
    const plat = Number(m[2]);
    if (Number.isNaN(plat) || Number.isNaN(plng)) continue;
    seenQid.add(qid);
    const desc = (b.itemDescription?.value || '').trim();
    const catLabel = (b.typeLabel?.value || '').trim();
    out.push({
      osmKey: `wikidata/${qid}`,
      qid,
      name: label,
      category: catLabel && !/^Q\d+$/.test(catLabel) ? catLabel.slice(0, 30) : '景点',
      lat: Number(plat.toFixed(5)),
      lng: Number(plng.toFixed(5)),
      osmType: 'wikidata',
      osmId: Number(qid.slice(1)) || 0,
      wikidataQid: qid,
      sourceUrl: `https://www.wikidata.org/wiki/${qid}`,
      summaryDraft: desc && !/^Q\d+$/.test(desc) ? `${label}（${desc.slice(0, 120)}），坐标来自 Wikidata。` : `${label}，坐标与条目来自 Wikidata（CC0）。`,
    });
    if (out.length >= limit) break;
  }
  return out;
}

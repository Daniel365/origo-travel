import { execFile } from 'node:child_process';

export interface OsmPoiCandidate {
  osmKey: string;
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

interface OverpassElement {
  type: string;
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat?: number; lon?: number };
  tags?: Record<string, string>;
}

function mapCategory(tags: Record<string, string>): string {
  if (tags.natural === 'beach') return '海滩';
  if (tags.natural) return '自然景观';
  if (tags.historic) return '人文古迹';
  if (tags.amenity === 'place_of_worship') return '人文古迹';
  if (tags.tourism === 'museum' || tags.museum) return '博物馆';
  if (tags.tourism === 'theme_park') return '乐园';
  if (tags.tourism === 'viewpoint') return '观景';
  if (tags.leisure === 'park' || tags.leisure === 'garden') return '公园';
  if (tags.shop || tags.amenity === 'marketplace') return '街区';
  return '地标';
}

export async function fetchOsmPoiCandidates(
  lat: number,
  lng: number,
  radiusMeters = 40000,
  limit = 60,
): Promise<OsmPoiCandidate[]> {
  // Overpass QL：拉取有名称的旅游景点/历史古迹/自然景观，优先中文名
  const query = `[out:json][timeout:20];(
  nwr["tourism"~"^(attraction|viewpoint|museum|theme_park)$"]["name"](around:${Math.min(radiusMeters, 60000)},${lat},${lng});
  nwr["historic"](around:${Math.min(radiusMeters, 50000)},${lat},${lng})["name"];
  nwr["natural"~"^(beach|peak)$"](around:${Math.min(radiusMeters, 60000)},${lat},${lng})["name"];
);out center tags ${limit * 3};`;
  const endpoints = [
    'https://overpass.kumi.systems/api/interpreter',
    'https://overpass-api.de/api/interpreter',
    'https://overpass.private.coffee/api/interpreter',
  ];
  let lastErr: unknown = null;
  let data: { elements?: OverpassElement[] } | null = null;
  for (const url of endpoints) {
    // Overpass 部分镜像在 undici 下 TLS/IPv6 握手易中断，CLI 脚本统一走 curl 子进程更稳定
    const out = await new Promise<string>((resolve, reject) => {
      execFile(
        'curl',
        ['-fsSL', '--max-time', '45', '-G', url, '--data-urlencode', `data=${query}`],
        { maxBuffer: 8 * 1024 * 1024 },
        (err, stdout, stderr) => {
          if (err) reject(new Error(`curl 失败: ${err.message} ${stderr.slice(0, 120)}`));
          else resolve(stdout);
        },
      );
    }).catch((e) => {
      lastErr = e;
      return '';
    });
    if (!out) continue;
    try {
      data = JSON.parse(out) as { elements?: OverpassElement[] };
      if (Array.isArray(data.elements)) break;
      data = null;
    } catch (e) {
      lastErr = e;
    }
  }
  if (!data) {
    throw lastErr instanceof Error ? lastErr : new Error('Overpass 全部端点不可用');
  }

  const seenName = new Set<string>();
  const out: OsmPoiCandidate[] = [];
  for (const el of data.elements || []) {
    const tags = el.tags || {};
    const rawName = (tags['name:zh'] || tags['name:en'] || tags.name || '').trim();
    if (!rawName || seenName.has(rawName)) continue;
    // 排除酒店/商铺类噪声
    if (tags.tourism === 'hotel' || tags.tourism === 'motel') continue;
    const plat = el.lat ?? el.center?.lat;
    const plng = el.lon ?? el.center?.lon;
    if (typeof plat !== 'number' || typeof plng !== 'number') continue;
    seenName.add(rawName);
    const osmKey = `${el.type}/${el.id}`;
    const desc = (tags.description || tags['description:zh'] || '').trim().slice(0, 220);
    out.push({
      osmKey,
      name: rawName,
      nameEn: tags['name:en'] || (tags.name !== rawName ? tags.name : undefined),
      category: mapCategory(tags),
      lat: Number(plat.toFixed(5)),
      lng: Number(plng.toFixed(5)),
      osmType: el.type,
      osmId: el.id,
      wikidataQid: tags.wikidata || null,
      sourceUrl: `https://www.openstreetmap.org/${el.type}/${el.id}`,
      summaryDraft: desc || `${tags.tourism || tags.historic || tags.natural || '景点'} · 来自 OpenStreetMap`,
    });
    if (out.length >= limit) break;
  }
  return out;
}

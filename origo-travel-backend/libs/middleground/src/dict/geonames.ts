import { inflateRawSync } from 'node:zlib';
import {
  CONTINENT_LABELS,
  COUNTRY_EXTRA_ALIASES,
  COUNTRY_SUBREGION,
  COUNTRY_ZH_NAMES,
  CURATED_TRAVEL_CITIES,
  CITY_ZH_AND_ALIAS_PATCH,
} from '@travel/core';

/** 地名字里常见的繁体→简体字符映射（覆盖 GeoNames 中文 alternatenames 常见字）。 */
const T2S_MAP: Record<string, string> = {
  亞: '亚', 喬: '乔', 晉: '晋', 馬: '马', 檳: '槟', 灣: '湾', 島: '岛', 國: '国', 門: '门', 東: '东', 岡: '冈', 縣: '县', 羅: '罗', 蘭: '兰', 達: '达', 納: '纳', 爾: '尔', 維: '维', 倫: '伦', 聖: '圣', 華: '华', 舊: '旧', 磯: '矶', 圖: '图', 麗: '丽', 濱: '滨', 鎮: '镇', 雲: '云', 龍: '龙', 頭: '头', 橋: '桥', 陽: '阳', 陰: '阴', 臺: '台', 漢: '汉', 慶: '庆', 嶺: '岭', 廣: '广', 寧: '宁', 遠: '远', 豐: '丰', 滿: '满', 濟: '济', 寶: '宝', 雞: '鸡', 鳴: '鸣', 鶴: '鹤', 麥: '麦', 穀: '谷', 莊: '庄', 園: '园', 觀: '观', 壇: '坛', 廟: '庙', 橫: '横', 開: '开', 關: '关', 萬: '万', 與: '与', 樂: '乐', 鳳: '凤', 鴨: '鸭', 龜: '龟', 車: '车', 閘: '闸', 閉: '闭', 電: '电', 靈: '灵', 風: '风', 飄: '飘', 飛: '飞', 機: '机', 場: '场', 樹: '树', 梁: '梁', 鄉: '乡', 區: '区', 會: '会', 劃: '划', 線: '线', 銅: '铜', 鐵: '铁', 錫: '锡', 銀: '银', 潭: '潭', 澤: '泽', 津: '津', 濕: '湿', 熱: '热', 帶: '带', 群: '群', 薩: '萨', 紐: '纽', 約: '约', 金: '金', 彼: '彼', 得: '得', 堡: '堡', 葉: '叶', 卡: '卡', 捷: '捷', 克: '克', 蘇: '苏', 聯: '联', 劇: '剧', 體: '体', 藝: '艺', 術: '术', 館: '馆', 宮: '宫', 殿: '殿', 學: '学', 府: '府', 廳: '厅', 議: '议', 總: '总', 統: '统', 軍: '军', 營: '营', 壘: '垒', 紀: '纪', 念: '念', 碑: '碑', 塔: '塔', 堤: '堤', 壩: '坝', 庫: '库', 鐘: '钟', 樓: '楼', 閣: '阁', 階: '阶', 徑: '径', 環: '环', 綠: '绿', 地: '地', 公: '公', 動: '动', 物: '物', 植: '植', 遊: '游', 泳: '泳', 海: '海', 洋: '洋', 極: '极', 寒: '寒', 沙: '沙', 漠: '漠', 原: '原', 野: '野', 森: '森', 林: '林', 溪: '溪', 峽: '峡', 谷: '谷', 峰: '峰', 頂: '顶', 巖: '岩', 岩: '岩', 泉: '泉', 湖: '湖', 泊: '泊', 港: '港', 岬: '岬', 角: '角', 礁: '礁', 淺: '浅'
}

export function traditionalToSimplified(input: string): string {
  return Array.from(input).map((ch) => T2S_MAP[ch] ?? ch).join('');
}

export function pickChineseName(alternatenames: string): string {
  const candidates = alternatenames
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s && /[一-鿿]/.test(s) && s.length <= 16)
    // 排除带明显括注或分隔的词条
    .filter((s) => !/[（）()\[\]\/·]/.test(s));
  if (candidates.length === 0) return '';
  candidates.sort((a, b) => a.length - b.length);
  return traditionalToSimplified(candidates[0]);
}

export function slugifyAscii(input: string): string {
  return input
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 88);
}

/** 纯 Node 解析 ZIP 文本条目（读中央目录 + inflateRawSync），不依赖系统 unzip 命令。 */
export function readZipTextEntries(buf: Buffer): Record<string, string> {
  const out: Record<string, string> = {};
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) return out;
  const count = buf.readUInt16LE(eocd + 10);
  let offset = buf.readUInt32LE(eocd + 16);
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(offset) !== 0x02014b50) break;
    const method = buf.readUInt16LE(offset + 10);
    const compSize = buf.readUInt32LE(offset + 20);
    const nameLen = buf.readUInt16LE(offset + 28);
    const extraLen = buf.readUInt16LE(offset + 30);
    const commentLen = buf.readUInt16LE(offset + 32);
    const localOffset = buf.readUInt32LE(offset + 42);
    const name = buf.toString('utf8', offset + 46, offset + 46 + nameLen);
    if (!name.endsWith('/') && name.endsWith('.txt')) {
      const localNameLen = buf.readUInt16LE(localOffset + 26);
      const localExtraLen = buf.readUInt16LE(localOffset + 28);
      const dataStart = localOffset + 30 + localNameLen + localExtraLen;
      const raw = buf.subarray(dataStart, dataStart + compSize);
      const content = method === 8 ? inflateRawSync(raw) : raw;
      out[name] = content.toString('utf8');
    }
    offset += 46 + nameLen + extraLen + commentLen;
  }
  return out;
}

export interface GeoCountryRecord {
  code: string;
  iso2: string;
  iso3: string;
  name_zh: string;
  name_en: string;
  continent_code: string;
  subregion_code: string;
  subregion_name: string;
  capital_name: string;
  currency_code: string;
  currency_name: string;
  phone_code: string;
  languages: string[];
  population: number | null;
  source: string;
  enabled: boolean;
}

export function parseCountryInfo(text: string): {
  countries: GeoCountryRecord[];
  countryAliases: Array<{ source_key: string; source_type: string; target_code: string }>;
} {
  const countries: GeoCountryRecord[] = [];
  const countryAliases: Array<{ source_key: string; source_type: string; target_code: string }> = [];
  for (const line of text.split(/\r?\n/)) {
    if (!line || line.startsWith('#')) continue;
    const cols = line.split('\t');
    const iso2 = (cols[0] || '').trim().toUpperCase();
    if (iso2.length !== 2) continue;
    const nameEn = (cols[4] || iso2).trim();
    const code = slugifyAscii(nameEn) || iso2.toLowerCase();
    const continentCode = (cols[8] || '').trim().toUpperCase();
    const sub = COUNTRY_SUBREGION[iso2] || {
      code: `${(CONTINENT_LABELS[continentCode]?.en || continentCode || 'world').toLowerCase().replace(/\s+/g, '_')}_other`,
      zh: CONTINENT_LABELS[continentCode]?.zh || '其他',
    };
    const nameZh = COUNTRY_ZH_NAMES[iso2] || nameEn;
    const langRaw = (cols[15] || '').trim();
    const languages = langRaw
      ? langRaw.split(',').map((s) => s.trim().split('-')[0]).filter((s, i, arr) => s && arr.indexOf(s) === i).slice(0, 8)
      : [];
    const record: GeoCountryRecord = {
      code,
      iso2,
      iso3: (cols[1] || '').trim().toUpperCase(),
      name_zh: nameZh,
      name_en: nameEn,
      continent_code: continentCode,
      subregion_code: sub.code,
      subregion_name: sub.zh,
      capital_name: (cols[5] || '').trim(),
      currency_code: (cols[10] || '').trim().toUpperCase(),
      currency_name: (cols[11] || '').trim(),
      phone_code: (cols[12] || '').trim(),
      languages,
      population: Number(cols[7]) > 0 ? Number(cols[7]) : null,
      source: 'geonames',
      enabled: true,
    };
    countries.push(record);

    const aliases: Array<{ key: string; type: string }> = [
      { key: record.code, type: 'code' },
      { key: record.iso2, type: 'iso2' },
      { key: record.iso2.toLowerCase(), type: 'iso2' },
      { key: record.iso3, type: 'iso3' },
      { key: record.iso3.toLowerCase(), type: 'iso3' },
      { key: record.name_en, type: 'name_en' },
      { key: record.name_zh, type: 'name_zh' },
      ...(COUNTRY_EXTRA_ALIASES[iso2] || []).map((key) => ({ key, type: 'alias' })),
    ];
    for (const item of aliases) {
      if (item.key && item.key.length <= 160) {
        countryAliases.push({ source_key: item.key, source_type: item.type, target_code: record.code });
      }
    }
  }
  return { countries, countryAliases };
}

export interface GeoCityRecord {
  code?: string;
  geoname_id: string;
  country_code: string;
  iso2: string;
  adm1_code: string;
  adm1_name: string;
  name: string;
  name_zh: string;
  ascii_name: string;
  aliases: string[];
  feature_code: string;
  population: number;
  lat: number | null;
  lng: number | null;
  source: string;
  enabled: boolean;
}

const FEATURE_RANK: Record<string, number> = {
  PPLC: 0,
  PPLA: 1,
  PPLG: 1,
  PPLA2: 2,
  PPLA3: 3,
  PPLA4: 4,
  PPL: 6,
};

export function parseAdmin1Map(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim() || line.startsWith('#')) continue;
    const [key, name] = line.split('\t');
    if (key && name) out[key.trim()] = name.trim();
  }
  return out;
}

export function parseCountryCities({
  iso2,
  countryCode,
  text,
  admin1Map,
}: {
  iso2: string;
  countryCode: string;
  text: string;
  admin1Map: Record<string, string>;
}): Omit<GeoCityRecord, 'code'>[] {
  const bestByName = new Map<string, Omit<GeoCityRecord, 'code'>>();
  for (const line of text.split(/\r?\n/)) {
    if (!line) continue;
    const cols = line.split('\t');
    if (cols[6] !== 'P') continue;
    const featureCode = cols[7] || 'PPL';
    const rank = FEATURE_RANK[featureCode] ?? 6;
    const population = Number(cols[14]) || 0;
    // 控制规模同时保证旅行城市覆盖：省会/首都全收，地级市人口≥3万，普通城镇人口≥10万
    const keep =
      rank <= 1 ||
      (rank === 2 && population >= 15000) ||
      (rank >= 3 && rank <= 4 && population >= 30000) ||
      (featureCode === 'PPL' && population >= 100000);
    if (!keep) continue;
    const name = (cols[1] || '').trim();
    if (!name) continue;
    const key = name.toLowerCase().replace(/\s+/g, ' ');
    const adm1Code = (cols[10] || '').trim();
    const nameZh = CITY_ZH_AND_ALIAS_PATCH[cols[0]]?.name_zh || pickChineseName(cols[3] || '');
    const altEn = (cols[3] || '')
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s && s.length <= 48 && /^[A-Za-z0-9 .,'()\-]+$/.test(s) && s.toLowerCase() !== name.toLowerCase())
      .slice(0, 4);
    const patchAliases = CITY_ZH_AND_ALIAS_PATCH[cols[0]]?.aliases || [];
    const aliases = Array.from(new Set([...patchAliases, ...altEn, ...(nameZh ? [nameZh] : [])])).slice(0, 10);
    const rec: Omit<GeoCityRecord, 'code'> = {
      geoname_id: cols[0],
      country_code: countryCode,
      iso2: iso2.toUpperCase(),
      adm1_code: adm1Code,
      adm1_name: admin1Map[`${iso2.toUpperCase()}.${adm1Code}`] || '',
      name,
      name_zh: nameZh,
      ascii_name: (cols[2] || name).trim(),
      aliases,
      feature_code: featureCode,
      population,
      lat: Number.isFinite(Number(cols[4])) ? Number(cols[4]) : null,
      lng: Number.isFinite(Number(cols[5])) ? Number(cols[5]) : null,
      source: 'geonames',
      enabled: true,
    };
    const prev = bestByName.get(key);
    if (
      !prev ||
      rank < (FEATURE_RANK[prev.feature_code] ?? 6) ||
      (rank === (FEATURE_RANK[prev.feature_code] ?? 6) && rec.population > prev.population)
    ) {
      bestByName.set(key, rec);
    }
  }
  return Array.from(bestByName.values());
}

export function curatedCitiesForCountry(
  iso2: string,
  countryCode: string,
): Array<Omit<GeoCityRecord, 'code'> & { code?: string }> {
  return CURATED_TRAVEL_CITIES.filter((c) => c.iso2 === iso2).map((c) => ({
    code: c.code,
    geoname_id: c.geoname_id,
    country_code: countryCode,
    iso2: c.iso2,
    adm1_code: c.adm1_code || '',
    adm1_name: '',
    name: c.name,
    name_zh: c.name_zh,
    ascii_name: c.name,
    aliases: Array.from(new Set([...(c.aliases || []), c.name_zh, c.name])),
    feature_code: 'TRAVEL',
    population: c.population || 0,
    lat: c.lat,
    lng: c.lng,
    source: 'curated',
    enabled: true,
  }));
}

/** 为一批城市记录分配全局唯一 code（同名冲突加 iso2 后缀再冲突加序号）。 */
export function assignCityCodes(
  records: Array<Omit<GeoCityRecord, 'code'> & { code?: string }>,
  reservedCodes: Set<string>,
): GeoCityRecord[] {
  const sorted = [...records].sort((a, b) => {
    const ra = FEATURE_RANK[a.feature_code] ?? 5;
    const rb = FEATURE_RANK[b.feature_code] ?? 5;
    if (a.source === 'curated') return -1;
    if (b.source === 'curated') return 1;
    return ra - rb || b.population - a.population;
  });
  const out: GeoCityRecord[] = [];
  for (const rec of sorted) {
    if (rec.code && !reservedCodes.has(rec.code)) {
      reservedCodes.add(rec.code);
      out.push({ ...rec, code: rec.code });
      continue;
    }
    const base = slugifyAscii(rec.ascii_name || rec.name) || `city-${rec.geoname_id}`;
    let code = base;
    if (reservedCodes.has(code)) code = `${base}-${rec.iso2.toLowerCase()}`;
    let n = 2;
    while (reservedCodes.has(code)) {
      code = `${base}-${rec.iso2.toLowerCase()}-${n++}`;
      if (n > 99) {
        code = `${base}-${rec.geoname_id.replace(/[^0-9a-z]/gi, '').slice(-8)}`;
        break;
      }
    }
    reservedCodes.add(code);
    out.push({ ...rec, code });
  }
  return out;
}

export async function fetchTextWithTimeout(url: string, timeoutMs = 30000): Promise<string> {
  const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.text();
}

export async function fetchBufferWithTimeout(url: string, timeoutMs = 45000): Promise<Buffer> {
  const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return Buffer.from(await res.arrayBuffer());
}

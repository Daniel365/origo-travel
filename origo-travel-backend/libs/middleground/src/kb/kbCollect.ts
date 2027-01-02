import { Destination } from '../entities/destination.entity';
import { fetchWikidataCountry, fetchWikidataCountryByQid, WikidataCountryInfo } from './sources/wikidata';
import { fetchWikivoyageDigest, WikivoyageDigest } from './sources/wikivoyage';
import { fetchConsularNotices, ConsularNotice } from './sources/consular';
import { ClimateRainyResult, computeRainyMonths } from './sources/climate';
import { CURRENCY_NAMES_ZH, fetchCnyExchangeRateDetailed, FxRateResult } from './sources/fx';
import { fetchWikipediaSummary, WikipediaSummary } from './sources/wikipedia';
import { fetch14dForecast, WeatherForecast14d } from './sources/forecast';
import { fetchOsmPoiCandidates, OsmPoiCandidate } from './sources/osm';
import { fetchWikidataPoiCandidates, WikidataPoiCandidate } from './sources/poi';

export type KbSourceKey =
  | 'wikidata'
  | 'wikivoyage'
  | 'consular'
  | 'climate'
  | 'fx'
  | 'wikipedia'
  | 'forecast'
  | 'poi'
  | 'osm';

export interface KbSourceOption {
  key: KbSourceKey;
  label: string;
  description: string;
  default_enabled: boolean;
}

export const KB_SOURCE_OPTIONS: KbSourceOption[] = [
  { key: 'wikidata', label: 'Wikidata 元数据与别名', description: '国家 QID、英文名、货币、英文别名（CC0，同时提供气候/POI 定位锚点）', default_enabled: true },
  { key: 'climate', label: 'Open-Meteo 历史雨季', description: '近 5 年历史降水推算雨季月份（可入库白名单字段 rainyMonths）', default_enabled: true },
  { key: 'fx', label: 'ECB 汇率参考', description: 'Frankfurter / 欧洲央行参考汇率，生成「货币与汇率参考」tips（可入库）', default_enabled: true },
  { key: 'poi', label: 'Wikidata 景点 POI', description: 'SPARQL 拉取带坐标的景点/博物馆候选，审核勾选后写入景点库', default_enabled: true },
  { key: 'wikivoyage', label: '维基导游段落', description: '气候/签证/交通/安全段落摘录（CC BY-SA，仅作人工参考，不自动覆盖正文）', default_enabled: true },
  { key: 'wikipedia', label: 'Wikipedia 摘要', description: '国家词条摘要（CC BY-SA，仅作背景参考预览）', default_enabled: true },
  { key: 'forecast', label: 'Open-Meteo 14日预报', description: '未来 14 天温度与降水趋势快照（仅写溯源参考，不写常驻地气候）', default_enabled: true },
  { key: 'consular', label: '领事服务网安全提醒', description: '中国领事服务网安全提醒（当前站点维护中会自动记为异常提示）', default_enabled: false },
  { key: 'osm', label: 'OpenStreetMap 小众 POI', description: 'Overpass 拉取小众景点（公共实例常繁忙，较慢，可选开启）', default_enabled: false },
];

export interface KbDraft {
  code: string;
  name: string;
  generatedAt: string;
  sources: string[];
  applyWhitelist: {
    rainyMonths?: number[];
    fxTip?: { label: string; value: string };
    keywordsToAppend?: string[];
    poiCandidatesCount?: number;
  };
  provenance: Record<string, { source: string; sourceUrl?: string; fetchedAt: string; note?: string }>;
  raw: {
    wikidata?: WikidataCountryInfo | null;
    wikivoyage?: WikivoyageDigest | null;
    consular?: ConsularNotice[];
    climate?: ClimateRainyResult | null;
    wikipedia?: WikipediaSummary | null;
    forecast?: WeatherForecast14d | null;
    poiCandidates?: Array<OsmPoiCandidate | WikidataPoiCandidate>;
  };
  errors: string[];
}

export const DEFAULT_KB_SOURCES: KbSourceKey[] = KB_SOURCE_OPTIONS.filter((s) => s.default_enabled).map((s) => s.key);

/** 纯采集函数：不读写数据库，仅拉取外部开放数据源并组装草稿与溯源。 */
export async function collectKbDraft({
  dest,
  sources = DEFAULT_KB_SOURCES,
  onLog,
  fixedWikidataQid,
}: {
  dest: Pick<Destination, 'code' | 'name' | 'keywords'>;
  sources?: KbSourceKey[];
  onLog?: (message: string) => void;
  fixedWikidataQid?: string;
}): Promise<KbDraft> {
  const enabled = (k: KbSourceKey) => sources.includes(k);
  const log = (m: string) => onLog?.(m);
  const now = new Date().toISOString();
  const errors: string[] = [];
  let wd: WikidataCountryInfo | null = null;
  let wv: WikivoyageDigest | null = null;
  let consular: ConsularNotice[] = [];
  let climate: ClimateRainyResult | null = null;
  let fxRate: number | null = null;
  let fxDetail: FxRateResult | null = null;
  let wiki: WikipediaSummary | null = null;
  let forecast: WeatherForecast14d | null = null;
  let pois: Array<OsmPoiCandidate | WikidataPoiCandidate> = [];

  const runSafe = async <T>(label: string, fn: () => Promise<T>, fallback: T): Promise<T> => {
    try {
      return await fn();
    } catch (err) {
      const msg = `${label} 失败: ${err instanceof Error ? err.message : String(err)}`;
      errors.push(msg);
      log(msg);
      return fallback;
    }
  };

  // Wikidata 始终作为英文名/货币/坐标锚点（其它来源依赖它），未勾选时不写别名白名单
  wd = await runSafe('Wikidata 锚点', () => (fixedWikidataQid ? fetchWikidataCountryByQid({ qid: fixedWikidataQid, fallbackLabel: dest.name }) : fetchWikidataCountry(dest.name)), null);
  log(`Wikidata 锚点：${wd ? `${wd.qid} en=${wd.enName} currency=${wd.currencyCode}` : '未命中'}`);

  if (enabled('wikivoyage')) {
    wv = await runSafe('Wikivoyage', () => fetchWikivoyageDigest(dest.name, wd?.enName || dest.code), null);
    log(`Wikivoyage：${wv ? `${wv.lang} 段落 ${Object.keys(wv.sections).join(',')}` : '未命中/正文过短'}`);
  }
  if (enabled('consular')) {
    consular = await runSafe('中国领事服务网安全提醒', () => fetchConsularNotices(dest.name, wd?.enName || ''), []);
    log(`领事服务网：匹配 ${consular.length} 条`);
  }
  if (enabled('climate') && wd?.lat != null && wd?.lng != null) {
    climate = await runSafe('Open-Meteo 历史降水', () => computeRainyMonths(wd!.lat!, wd!.lng!), null);
    log(`历史雨季：${climate?.rainyMonths.join(',') || '未算出'} 月`);
  }
  if (enabled('wikipedia')) {
    wiki = await runSafe('Wikipedia 摘要', () => fetchWikipediaSummary(dest.name, wd?.enName || dest.code), null);
    log(`Wikipedia：${wiki ? `《${wiki.title}》${wiki.extract.length} 字` : '未获取'}`);
  }
  if (enabled('forecast') && wd?.lat != null && wd?.lng != null) {
    forecast = await runSafe('Open-Meteo 14日预报', () => fetch14dForecast(wd!.lat!, wd!.lng!), null);
    log(`14日预报：${forecast ? `${forecast.days.length} 天` : '未获取'}`);
  }
  if (enabled('poi') && wd?.lat != null && wd?.lng != null) {
    const wdPois = await runSafe(
      'Wikidata 景点/博物馆候选',
      () => fetchWikidataPoiCandidates(wd!.lat!, wd!.lng!, 80, 50),
      [] as WikidataPoiCandidate[],
    );
    pois.push(...wdPois);
    log(`Wikidata POI：候选 ${wdPois.length} 个`);
  }
  if (enabled('osm') && wd?.lat != null && wd?.lng != null) {
    const osmPois = await runSafe(
      'OpenStreetMap Overpass 景点（公共实例繁忙时跳过）',
      () => fetchOsmPoiCandidates(wd!.lat!, wd!.lng!, 25000, 40),
      [] as OsmPoiCandidate[],
    );
    pois.push(...osmPois);
    log(`OSM POI：候选 ${osmPois.length} 个`);
  }
  if (enabled('fx') && wd?.currencyCode) {
    fxDetail = await runSafe('汇率查询', () => fetchCnyExchangeRateDetailed(wd!.currencyCode), null);
    fxRate = fxDetail?.rate ?? null;
    log(`汇率：1 ${wd.currencyCode} ≈ ${fxRate} CNY`);
  }

  const provenance: KbDraft['provenance'] = {};
  const keywordsToAppend = (wd?.aliases || []).filter(
    (a) => a && a !== dest.name && !(dest.keywords || []).includes(a),
  );
  if (wd && enabled('wikidata')) {
    provenance.keywords = {
      source: 'Wikidata (CC0)',
      sourceUrl: wd.sourceUrl,
      fetchedAt: now,
      note: `货币 ${wd.currencyCode || '未知'}，QID ${wd.qid}`,
    };
  }
  if (climate && enabled('climate')) {
    provenance.rainyMonths = {
      source: 'Open-Meteo Archive 近5年降水量计算',
      sourceUrl: 'https://open-meteo.com/en/docs/historical-weather-api',
      fetchedAt: now,
      note: `月均≥${climate.thresholdMm}mm 判定雨季；月均=${climate.monthlyMeanMm.join('/')}`,
    };
  }
  if (fxRate && wd?.currencyCode && enabled('fx')) {
    provenance.tips = {
      source: 'European Central Bank / Frankfurter 参考汇率',
      sourceUrl: 'https://www.frankfurter.dev/',
      fetchedAt: now,
      note: `1 ${wd.currencyCode} = ${fxRate} CNY（参考汇率，非实时牌价）`,
    };
  }
  if (consular.length) {
    provenance.safetyDraft = {
      source: '中国领事服务网 安全提醒',
      sourceUrl: 'https://cs.mfa.gov.cn/zggmcg/aqtx/',
      fetchedAt: now,
      note: `${consular[0].title}（仅作安全提示参考，不自动覆盖 tips）`,
    };
  }
  if (wiki) {
    provenance.wikipediaSummary = {
      source: `Wikipedia ${wiki.lang} 站（CC BY-SA 4.0）`,
      sourceUrl: wiki.sourceUrl,
      fetchedAt: now,
      note: `《${wiki.title}》词条摘要（需署名或作内部参考）`,
    };
  }
  if (forecast?.days.length) {
    const avgMax = Math.round(forecast.days.reduce((a, b) => a + (b.tempMax || 0), 0) / forecast.days.length);
    const avgMin = Math.round(forecast.days.reduce((a, b) => a + (b.tempMin || 0), 0) / forecast.days.length);
    provenance.weatherForecast = {
      source: 'Open-Meteo Forecast 14日天气趋势',
      sourceUrl: 'https://open-meteo.com/en/docs',
      fetchedAt: now,
      note: `未来14日日均 ${avgMin}~${avgMax}°C（时效性强，仅作参考快照）`,
    };
  }
  if (pois.length) {
    provenance.poiCandidates = {
      source: pois.some((p) => p.osmType !== 'wikidata') ? 'Wikidata SPARQL / OpenStreetMap' : 'Wikidata SPARQL（CC0）',
      sourceUrl: 'https://query.wikidata.org/',
      fetchedAt: now,
      note: `采集 ${pois.length} 个带坐标候选景点/博物馆（勾选通过后写入 destination_attraction）`,
    };
  }
  if (wv) {
    provenance.travelGuideDraft = {
      source: `维基导游 ${wv.lang} 站（CC BY-SA 4.0）`,
      sourceUrl: wv.sourceUrl,
      fetchedAt: now,
      note: `参考段落 ${Object.keys(wv.sections).join('/')}（草稿供人工参考，不自动覆盖正文）`,
    };
  }

  const currencyZh = wd?.currencyCode ? CURRENCY_NAMES_ZH[wd.currencyCode] || wd.currencyCode : '';
  const fxTip =
    fxRate && wd?.currencyCode
      ? {
          label: '货币与汇率参考',
          value: `${currencyZh}（${wd.currencyCode}）。参考汇率：1 ${wd.currencyCode} ≈ ${fxRate} CNY（${fxDetail?.sourceLabel || '参考汇率'}，非实时牌价，以银行/OTA 结算为准）`,
        }
      : undefined;

  if (fxDetail && fxDetail.provider !== 'frankfurter' || (fxDetail && fxRate && fxDetail.rate !== 1)) {
    provenance.fx = {
      source: fxDetail.sourceLabel,
      sourceUrl: fxDetail.sourceUrl,
      fetchedAt: now,
      note: `1 ${wd.currencyCode} ≈ ${fxRate} CNY（参考估算，非实时牌价）`,
    };
  }

  return {
    code: dest.code,
    name: wd?.zhName || dest.name,
    generatedAt: now,
    sources,
    applyWhitelist: {
      rainyMonths: climate?.rainyMonths.length ? climate.rainyMonths : undefined,
      fxTip,
      keywordsToAppend,
      poiCandidatesCount: pois.length || undefined,
    },
    provenance,
    raw: { wikidata: wd, wikivoyage: wv, consular, climate, wikipedia: wiki, forecast, poiCandidates: pois },
    errors,
  };
}

const POI_CATEGORY_MAP: Record<string, string> = {
  景点: 'attraction',
  博物馆: 'museum',
  博物館: 'museum',
  纪念馆: 'museum',
  紀念館: 'museum',
  美术馆: 'gallery',
  美術館: 'gallery',
  艺术馆: 'gallery',
  遊客中心: 'other',
  游客中心: 'other',
  公园: 'park',
  公園: 'park',
  动物园: 'park',
  動物園: 'park',
  植物园: 'park',
  植物園: 'park',
  寺庙: 'religion',
  寺院: 'religion',
  'national gallery': 'gallery',
  'art museum': 'gallery',
};

export function normalizePoiCategory(category: string): string {
  return POI_CATEGORY_MAP[category] || category || 'attraction';
}

export function buildPoiCode(destCode: string, p: OsmPoiCandidate | WikidataPoiCandidate): string {
  const slug = p.osmKey.replace(/[^a-zA-Z0-9]/g, '-').toLowerCase();
  return `${p.osmType === 'wikidata' ? 'wd' : 'osm'}-${destCode}-${slug}`.slice(0, 64);
}

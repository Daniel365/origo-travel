/**
 * 站点可配置选项字典的唯一事实源（类型 + 默认值 + 归一化）。
 * 出行偏好、圈子类型等「类型」统一走同一结构，后端校验、管理端编辑、C 端消费共用这一口径。
 */
export const SITE_CONFIG_LANGUAGES = ['zh-Hans', 'zh-Hant', 'en'] as const;
export type SiteConfigLanguage = (typeof SITE_CONFIG_LANGUAGES)[number];

export interface OptionItem {
  code: string;
  label: Record<SiteConfigLanguage, string>;
  enabled: boolean;
  sort_order: number;
}

export type PreferenceOption = OptionItem;
export type CircleTypeOption = OptionItem;

export const DEFAULT_PREFERENCE_OPTIONS: PreferenceOption[] = [
  {
    code: 'beach',
    label: { 'zh-Hans': '海边', 'zh-Hant': '海邊', en: 'Beach' },
    enabled: true,
    sort_order: 1,
  },
  {
    code: 'nightMarket',
    label: { 'zh-Hans': '夜市', 'zh-Hant': '夜市', en: 'Night market' },
    enabled: true,
    sort_order: 2,
  },
  {
    code: 'temple',
    label: { 'zh-Hans': '寺庙', 'zh-Hant': '寺廟', en: 'Temples' },
    enabled: true,
    sort_order: 3,
  },
  {
    code: 'foodStreet',
    label: { 'zh-Hans': '美食街', 'zh-Hant': '美食街', en: 'Food street' },
    enabled: true,
    sort_order: 4,
  },
];

export const DEFAULT_CIRCLE_TYPES: CircleTypeOption[] = [
  {
    code: 'plan',
    label: { 'zh-Hans': '旅游计划', 'zh-Hant': '旅遊計劃', en: 'Travel plan' },
    enabled: true,
    sort_order: 1,
  },
  {
    code: 'photo',
    label: { 'zh-Hans': '旅游拍照', 'zh-Hant': '旅遊拍照', en: 'Travel photo' },
    enabled: true,
    sort_order: 2,
  },
];

export interface SiteConfigExtra {
  preferenceOptions: PreferenceOption[];
  circleTypes: CircleTypeOption[];
  covers: Record<string, string>;
  [key: string]: unknown;
}

export interface SiteOptionCatalog {
  preference_options: PreferenceOption[];
  circle_types: CircleTypeOption[];
}

/** 把 jsonb 中不完全/脏的选项归一化成统一结构；缺失时回落到内置默认项。 */
export function normalizeOptions({
  raw,
  defaults,
}: {
  raw: unknown;
  defaults: readonly OptionItem[];
}): OptionItem[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return defaults.map((item) => ({ ...item, label: { ...item.label } }));
  }
  const seen = new Set<string>();
  const normalized: OptionItem[] = [];
  for (const [index, row] of raw.entries()) {
    if (!row || typeof row !== 'object') continue;
    const candidate = row as Record<string, unknown>;
    const code = typeof candidate.code === 'string' ? candidate.code.trim() : '';
    if (!code || seen.has(code)) continue;
    seen.add(code);
    const rawLabel =
      candidate.label && typeof candidate.label === 'object'
        ? (candidate.label as Record<string, unknown>)
        : {};
    const label = {
      'zh-Hans':
        typeof rawLabel['zh-Hans'] === 'string'
          ? rawLabel['zh-Hans']
          : typeof rawLabel.zh === 'string'
            ? rawLabel.zh
            : '',
      'zh-Hant':
        typeof rawLabel['zh-Hant'] === 'string'
          ? rawLabel['zh-Hant']
          : typeof rawLabel.hant === 'string'
            ? rawLabel.hant
            : '',
      en: typeof rawLabel.en === 'string' ? rawLabel.en : '',
    };
    normalized.push({
      code,
      label,
      enabled: candidate.enabled !== false,
      sort_order: typeof candidate.sortOrder === 'number' ? candidate.sortOrder : index + 1,
    });
  }
  return normalized.length
    ? normalized.sort((a, b) => a.sort_order - b.sort_order)
    : defaults.map((item) => ({ ...item, label: { ...item.label } }));
}

export function visibleOptions({ options }: { options: readonly OptionItem[] }): OptionItem[] {
  return options.filter((item) => item.enabled).sort((a, b) => a.sort_order - b.sort_order);
}

export function optionLabel({
  options,
  code,
  language = 'zh-Hans',
}: {
  options: readonly OptionItem[];
  code: string;
  language?: SiteConfigLanguage;
}): string {
  return options.find((item) => item.code === code)?.label[language] || code;
}

export function normalizeExtra({
  extra,
}: {
  extra?: Record<string, unknown> | null;
}): SiteConfigExtra {
  const source = extra ?? {};
  return {
    ...source,
    preferenceOptions: normalizeOptions({
      raw: source.preferenceOptions,
      defaults: DEFAULT_PREFERENCE_OPTIONS,
    }),
    circleTypes: normalizeOptions({ raw: source.circleTypes, defaults: DEFAULT_CIRCLE_TYPES }),
    covers:
      source.covers && typeof source.covers === 'object' && !Array.isArray(source.covers)
        ? (source.covers as Record<string, string>)
        : {},
  };
}

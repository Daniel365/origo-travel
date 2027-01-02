export enum SiteConfigLanguage {
  ZH_HANS = 'zh-Hans',
  ZH_HANT = 'zh-Hant',
  EN = 'en',
}

export class OptionLabels {
  'zh-Hans': string;
  'zh-Hant': string;
  en: string;
}

export class PreferenceOption {
  code: string;
  label: OptionLabels;
  enabled: boolean;
  sort_order: number;
}

export class CircleTypeOption {
  code: string;
  label: OptionLabels;
  enabled: boolean;
  sort_order: number;
}

export class SiteOptionCatalogResponseDto {
  preference_options: PreferenceOption[];
  circle_types: CircleTypeOption[];
}

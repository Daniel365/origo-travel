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
  sortOrder: number;
}

export class CircleTypeOption {
  code: string;
  label: OptionLabels;
  enabled: boolean;
  sortOrder: number;
}

export class SiteOptionCatalogResponseDto {
  preferenceOptions: PreferenceOption[];
  circleTypes: CircleTypeOption[];
}

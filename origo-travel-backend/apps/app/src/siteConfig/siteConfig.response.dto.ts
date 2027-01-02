export enum SiteConfigLanguage {
  ZH_HANS = 'zh-Hans',
  ZH_HANT = 'zh-Hant',
  EN = 'en',
}

export class SiteConfigTranslationResponseDto {
  title: string;
  slogan: string;
  footer_copyright: string;
}

export class SiteConfigViewResponseDto {
  id: string;
  code: string;
  name_en: string;
  logo_url: string | null;
  icon_url: string | null;
  show_platforms: string[];
  extra: Record<string, unknown>;
  translations: Record<string, SiteConfigTranslationResponseDto>;
  updated_at: string;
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

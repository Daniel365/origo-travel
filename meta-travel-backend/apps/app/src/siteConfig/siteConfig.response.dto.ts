export enum SiteConfigLanguage {
  ZH_HANS = 'zh-Hans',
  ZH_HANT = 'zh-Hant',
  EN = 'en',
}

export class SiteConfigTranslationResponseDto {
  title: string;
  slogan: string;
  footerCopyright: string;
}

export class SiteConfigViewResponseDto {
  id: string;
  code: string;
  nameEn: string;
  logoUrl: string | null;
  iconUrl: string | null;
  showPlatforms: string[];
  extra: Record<string, unknown>;
  translations: Record<string, SiteConfigTranslationResponseDto>;
  updatedAt: string;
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

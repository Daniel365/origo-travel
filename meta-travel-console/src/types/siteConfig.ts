export type SiteConfigLanguage = "zh-Hans" | "zh-Hant" | "en";

export interface SiteConfigTranslation {
  title: string;
  slogan: string;
  footerCopyright: string;
}

export interface SiteConfig {
  id: string;
  code: string;
  nameEn: string;
  logoUrl: string | null;
  iconUrl: string | null;
  showPlatforms: string[];
  extra: Record<string, unknown>;
  translations: Record<SiteConfigLanguage, SiteConfigTranslation>;
  updatedAt: string;
}

export interface SiteConfigInput {
  nameEn: string;
  logoUrl?: string | null;
  iconUrl?: string | null;
  showPlatforms?: string[];
  extra?: Record<string, unknown>;
  translations: Array<SiteConfigTranslation & { language: SiteConfigLanguage }>;
}

export type {
  CircleTypeOption,
  PreferenceOption,
  SiteConfigLanguage,
  SiteOptionCatalogResponseDto as SiteOptionCatalog,
} from "@/api/globals";
import type { CircleTypeOption, PreferenceOption, SiteConfigLanguage } from "@/api/globals";

export type CoverKey =
  | "homeHero"
  | "homeGuide"
  | "tripsHero"
  | "destinationHero"
  | "circlesHero"
  | "mineHero"
  | "loginHero"
  | "profileHero"
  | "membershipHero"
  | "tripDetailHero"
  | "tripCardCover";

export type CoversMap = Partial<Record<CoverKey, string>>;

export interface SiteConfigTranslation {
  title: string;
  slogan: string;
  footer_copyright: string;
}

export interface SiteConfig {
  id: string;
  code: string;
  name_en: string;
  logo_url: string | null;
  icon_url: string | null;
  show_platforms: string[];
  extra: Record<string, unknown> & {
    preference_options?: PreferenceOption[];
    circle_types?: CircleTypeOption[];
    covers?: CoversMap;
  };
  translations: Record<SiteConfigLanguage, SiteConfigTranslation>;
  updated_at: string;
}

export interface SiteConfigInput {
  name_en: string;
  logo_url?: string | null;
  icon_url?: string | null;
  show_platforms?: string[];
  extra?: Record<string, unknown>;
  translations: Array<SiteConfigTranslation & { language: SiteConfigLanguage }>;
}

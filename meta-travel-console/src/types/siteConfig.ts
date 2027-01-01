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
  footerCopyright: string;
}

export interface SiteConfig {
  id: string;
  code: string;
  nameEn: string;
  logoUrl: string | null;
  iconUrl: string | null;
  showPlatforms: string[];
  extra: Record<string, unknown> & {
    preferenceOptions?: PreferenceOption[];
    circleTypes?: CircleTypeOption[];
    covers?: CoversMap;
  };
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

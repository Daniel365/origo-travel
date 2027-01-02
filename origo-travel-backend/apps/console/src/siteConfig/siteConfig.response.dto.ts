export class ConsoleSiteConfigTranslationResponseDto {
  title: string;
  slogan: string;
  footer_copyright: string;
}

export class ConsoleSiteConfigViewResponseDto {
  id: string;
  code: string;
  name_en: string;
  logo_url: string | null;
  icon_url: string | null;
  show_platforms: string[];
  extra: Record<string, unknown>;
  translations: Record<string, ConsoleSiteConfigTranslationResponseDto>;
  updated_at: string;
}

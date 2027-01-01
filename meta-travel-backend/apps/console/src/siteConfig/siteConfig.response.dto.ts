export class ConsoleSiteConfigTranslationResponseDto {
  title: string;
  slogan: string;
  footerCopyright: string;
}

export class ConsoleSiteConfigViewResponseDto {
  id: string;
  code: string;
  nameEn: string;
  logoUrl: string | null;
  iconUrl: string | null;
  showPlatforms: string[];
  extra: Record<string, unknown>;
  translations: Record<string, ConsoleSiteConfigTranslationResponseDto>;
  updatedAt: string;
}

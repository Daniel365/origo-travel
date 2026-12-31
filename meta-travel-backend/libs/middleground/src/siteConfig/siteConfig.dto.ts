import { IsArray, IsIn, IsObject, IsOptional, IsString, MaxLength, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { SITE_CONFIG_LANGUAGES, SiteConfigLanguage } from '../entities/siteConfig.entity';

export class SiteConfigTranslationDto {
  @IsIn(SITE_CONFIG_LANGUAGES)
  language: SiteConfigLanguage;

  @IsString()
  @MaxLength(128)
  title: string;

  @IsOptional()
  @IsString()
  @MaxLength(256)
  slogan?: string;

  @IsOptional()
  @IsString()
  @MaxLength(256)
  footerCopyright?: string;
}

/** 管理端保存站点配置：单例，翻译以数组形式提交。 */
export class SaveSiteConfigDto {
  @IsString()
  @MaxLength(128)
  nameEn: string;

  @IsOptional()
  @IsString()
  @MaxLength(512)
  logoUrl?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(512)
  iconUrl?: string | null;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  showPlatforms?: string[];

  @IsOptional()
  @IsObject()
  extra?: Record<string, unknown>;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SiteConfigTranslationDto)
  translations: SiteConfigTranslationDto[];
}

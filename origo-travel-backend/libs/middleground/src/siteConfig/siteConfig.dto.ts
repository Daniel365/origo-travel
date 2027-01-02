import {
  IsArray,
  IsIn,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { SITE_CONFIG_LANGUAGES, SiteConfigLanguage } from '../entities/siteConfig.entity';

export class SiteConfigTranslationDto {
  @ApiProperty({ enum: SITE_CONFIG_LANGUAGES, enumName: 'SiteConfigLanguage' })
  @IsIn(SITE_CONFIG_LANGUAGES)
  language: SiteConfigLanguage;

  @ApiProperty({ maxLength: 128 })
  @IsString()
  @MaxLength(128)
  title: string;

  @ApiPropertyOptional({ maxLength: 256, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(256)
  slogan?: string;

  @ApiPropertyOptional({ maxLength: 256 })
  @IsOptional()
  @IsString()
  @MaxLength(256)
  footer_copyright?: string;
}

/** 管理端保存站点配置：单例，翻译以数组形式提交。 */
export class SaveSiteConfigDto {
  @ApiProperty({ maxLength: 128 })
  @IsString()
  @MaxLength(128)
  name_en: string;

  @ApiPropertyOptional({ maxLength: 512, nullable: true, type: String })
  @IsOptional()
  @IsString()
  @MaxLength(512)
  logo_url?: string | null;

  @ApiPropertyOptional({ maxLength: 512, nullable: true, type: String })
  @IsOptional()
  @IsString()
  @MaxLength(512)
  icon_url?: string | null;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  show_platforms?: string[];

  @ApiPropertyOptional({ type: 'object', additionalProperties: true })
  @IsOptional()
  @IsObject()
  extra?: Record<string, unknown>;

  @ApiProperty({ type: [SiteConfigTranslationDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SiteConfigTranslationDto)
  translations: SiteConfigTranslationDto[];
}

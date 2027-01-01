import { Controller, Get, Query } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { type SiteOptionCatalog } from '@travel/core';
import { Public, SiteConfigService, SiteConfigView } from '@travel/middleground';
import { SiteConfigViewResponseDto, SiteOptionCatalogResponseDto } from './siteConfig.response.dto';

/** C 端公开站点配置：品牌名、标语、Logo 等，与各端内置默认值保持一致。 */
@ApiTags('siteConfig')
@Controller('site-config')
export class SiteConfigController {
  constructor(private readonly siteConfig: SiteConfigService) {}

  @Public()
  @Get('details')
  @ApiOperation({ operationId: 'details' })
  @ApiOkResponse({ type: SiteConfigViewResponseDto })
  @ApiQuery({ name: 'platform', required: false, type: String })
  details(@Query('platform') platform?: string): Promise<SiteConfigView | null> {
    return this.siteConfig.get({ platform: platform || 'app' });
  }

  @Public()
  @Get()
  @ApiOperation({ operationId: 'detailsLegacy', deprecated: true })
  @ApiQuery({ name: 'platform', required: false, type: String })
  get(@Query('platform') platform?: string): Promise<SiteConfigView | null> {
    return this.siteConfig.get({ platform: platform || 'app' });
  }

  /** 公开选项字典：出行偏好 / 圈子类型等可配置类型，统一由 site_config.extra 下发。 */
  @Public()
  @Get('options/list')
  @ApiOperation({ operationId: 'options' })
  @ApiOkResponse({ type: SiteOptionCatalogResponseDto })
  @ApiQuery({ name: 'platform', required: false, type: String })
  optionsList(@Query('platform') platform?: string): Promise<SiteOptionCatalog> {
    return this.siteConfig.getOptions({ platform: platform || 'app' });
  }
}

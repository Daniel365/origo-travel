import { Body, Controller, Get, Put, Query } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { type SiteOptionCatalog } from '@travel/core';
import { SaveSiteConfigDto, SiteConfigService, SiteConfigView } from '@travel/middleground';
import { ConsoleSiteConfigViewResponseDto } from './siteConfig.response.dto';
import { SiteOptionCatalogResponseDto } from '../options/options.response.dto';

/** 管理端站点配置：读取与保存统一品牌口径。 */
@Controller('site-config')
export class SiteConfigController {
  constructor(private readonly siteConfig: SiteConfigService) {}

  @Get('details')
  @ApiTags('siteConfig')
  @ApiOperation({ operationId: 'details' })
  @ApiOkResponse({ type: ConsoleSiteConfigViewResponseDto })
  @ApiQuery({ name: 'platform', required: false, type: String })
  details(@Query('platform') platform?: string): Promise<SiteConfigView | null> {
    return this.siteConfig.get({ platform });
  }

  @Put('update')
  @ApiTags('siteConfig')
  @ApiOperation({ operationId: 'update' })
  @ApiOkResponse({ type: ConsoleSiteConfigViewResponseDto })
  update(@Body() dto: SaveSiteConfigDto): Promise<SiteConfigView> {
    return this.siteConfig.save({ dto });
  }

  @Get()
  @ApiTags('siteConfig')
  @ApiOperation({ operationId: 'detailsLegacy', deprecated: true })
  @ApiQuery({ name: 'platform', required: false, type: String })
  get(@Query('platform') platform?: string): Promise<SiteConfigView | null> {
    return this.siteConfig.get({ platform });
  }

  @Put()
  @ApiTags('siteConfig')
  @ApiOperation({ operationId: 'updateLegacy', deprecated: true })
  save(@Body() dto: SaveSiteConfigDto): Promise<SiteConfigView> {
    return this.siteConfig.save({ dto });
  }

  /** 管理端选项字典：与 C 端共用 site_config.extra 的统一可选项口径。 */
  @Get('options/list')
  @ApiTags('options')
  @ApiOperation({ operationId: 'list' })
  @ApiOkResponse({ type: SiteOptionCatalogResponseDto })
  @ApiQuery({ name: 'platform', required: false, type: String })
  optionsList(@Query('platform') platform?: string): Promise<SiteOptionCatalog> {
    return this.siteConfig.getOptions({ platform });
  }
}

import { Body, Controller, Get, Put, Query } from '@nestjs/common';
import { SaveSiteConfigDto, SiteConfigService, SiteConfigView } from '@travel/middleground';

/** 管理端站点配置：读取与保存统一品牌口径。 */
@Controller('site-config')
export class SiteConfigController {
  constructor(private readonly siteConfig: SiteConfigService) {}

  @Get('details')
  details(@Query('platform') platform?: string): Promise<SiteConfigView | null> {
    return this.siteConfig.get({ platform });
  }

  @Put('update')
  update(@Body() dto: SaveSiteConfigDto): Promise<SiteConfigView> {
    return this.siteConfig.save({ dto });
  }

  @Get()
  get(@Query('platform') platform?: string): Promise<SiteConfigView | null> {
    return this.siteConfig.get({ platform });
  }

  @Put()
  save(@Body() dto: SaveSiteConfigDto): Promise<SiteConfigView> {
    return this.siteConfig.save({ dto });
  }
}

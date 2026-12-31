import { Controller, Get, Query } from '@nestjs/common';
import { Public, SiteConfigService, SiteConfigView } from '@travel/middleground';

/** C 端公开站点配置：品牌名、标语、Logo 等，与各端内置默认值保持一致。 */
@Controller('site-config')
export class SiteConfigController {
  constructor(private readonly siteConfig: SiteConfigService) {}

  @Public()
  @Get()
  get(@Query('platform') platform?: string): Promise<SiteConfigView | null> {
    return this.siteConfig.get({ platform: platform || 'app' });
  }
}

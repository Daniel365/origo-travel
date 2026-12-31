import { Controller, Get, Query } from '@nestjs/common';
import { Public } from '@travel/middleground';
import { ContentService } from './content.service';

@Controller('content')
export class ContentController {
  constructor(private readonly content: ContentService) {}

  /** 规范五动作：内容供给层只读列表，统一 /list 后缀。 */
  @Public()
  @Get('routes/list')
  routesCanonical(@Query('destinationCode') destinationCode?: string) {
    return this.content.routesList(destinationCode);
  }

  @Public()
  @Get('prompts/list')
  promptsCanonical(
    @Query('destinationCode') destinationCode?: string,
    @Query('routeCode') routeCode?: string,
  ) {
    return this.content.promptsList(destinationCode, routeCode);
  }

  @Public()
  @Get('attractions/list')
  attractionsCanonical(
    @Query('destinationCode') destinationCode?: string,
    @Query('regionCode') regionCode?: string,
  ) {
    return this.content.attractionsList(destinationCode, regionCode);
  }

  @Public()
  @Get('routes')
  routes(@Query('destinationCode') destinationCode?: string) {
    return this.content.routesList(destinationCode);
  }

  @Public()
  @Get('prompts')
  prompts(
    @Query('destinationCode') destinationCode?: string,
    @Query('routeCode') routeCode?: string,
  ) {
    return this.content.promptsList(destinationCode, routeCode);
  }

  @Public()
  @Get('attractions')
  attractions(
    @Query('destinationCode') destinationCode?: string,
    @Query('regionCode') regionCode?: string,
  ) {
    return this.content.attractionsList(destinationCode, regionCode);
  }
}

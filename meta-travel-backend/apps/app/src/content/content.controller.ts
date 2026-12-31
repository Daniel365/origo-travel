import { Controller, Get, Query } from '@nestjs/common';
import { Public } from '@travel/middleground';
import { ContentService } from './content.service';

@Controller('content')
export class ContentController {
  constructor(private readonly content: ContentService) {}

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

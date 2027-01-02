import { Controller, Get, Query } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Public } from '@travel/middleground';
import { ContentService } from './content.service';
import {
  ContentAttractionResponseDto,
  ContentPromptResponseDto,
  ContentRouteResponseDto,
} from './content.response.dto';

@ApiTags('content')
@Controller('content')
export class ContentController {
  constructor(private readonly content: ContentService) {}

  /** 规范五动作：内容供给层只读列表，统一 /list 后缀。 */
  @Public()
  @Get('routes/list')
  @ApiOperation({ operationId: 'listRoutes' })
  @ApiOkResponse({ type: [ContentRouteResponseDto] })
  @ApiQuery({ name: 'destination_code', required: false, type: String })
  routesCanonical(@Query('destination_code') destinationCode?: string) {
    return this.content.routesList(destinationCode);
  }

  @Public()
  @Get('prompts/list')
  @ApiOperation({ operationId: 'listPrompts' })
  @ApiOkResponse({ type: [ContentPromptResponseDto] })
  @ApiQuery({ name: 'destination_code', required: false, type: String })
  @ApiQuery({ name: 'route_code', required: false, type: String })
  promptsCanonical(
    @Query('destination_code') destinationCode?: string,
    @Query('route_code') routeCode?: string,
  ) {
    return this.content.promptsList(destinationCode, routeCode);
  }

  @Public()
  @Get('attractions/list')
  @ApiOperation({ operationId: 'listAttractions' })
  @ApiOkResponse({ type: [ContentAttractionResponseDto] })
  @ApiQuery({ name: 'destination_code', required: false, type: String })
  @ApiQuery({ name: 'region_code', required: false, type: String })
  attractionsCanonical(
    @Query('destination_code') destinationCode?: string,
    @Query('region_code') regionCode?: string,
  ) {
    return this.content.attractionsList(destinationCode, regionCode);
  }

  @Public()
  @Get('routes')
  @ApiOperation({ operationId: 'listRoutesLegacy', deprecated: true })
  @ApiQuery({ name: 'destination_code', required: false, type: String })
  routes(@Query('destination_code') destinationCode?: string) {
    return this.content.routesList(destinationCode);
  }

  @Public()
  @Get('prompts')
  @ApiOperation({ operationId: 'listPromptsLegacy', deprecated: true })
  @ApiQuery({ name: 'destination_code', required: false, type: String })
  @ApiQuery({ name: 'route_code', required: false, type: String })
  prompts(
    @Query('destination_code') destinationCode?: string,
    @Query('route_code') routeCode?: string,
  ) {
    return this.content.promptsList(destinationCode, routeCode);
  }

  @Public()
  @Get('attractions')
  @ApiOperation({ operationId: 'listAttractionsLegacy', deprecated: true })
  @ApiQuery({ name: 'destination_code', required: false, type: String })
  @ApiQuery({ name: 'region_code', required: false, type: String })
  attractions(
    @Query('destination_code') destinationCode?: string,
    @Query('region_code') regionCode?: string,
  ) {
    return this.content.attractionsList(destinationCode, regionCode);
  }
}

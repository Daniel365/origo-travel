import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { AttractionDto, PromptDto, RouteDto } from './content.dto';
import { ConsoleContentService, ContentListFilter } from './content.service';
import {
  ConsoleAttractionResponseDto,
  ConsoleDeleteResultResponseDto,
  ConsolePromptResponseDto,
  ConsoleRouteResponseDto,
} from './content.response.dto';

@Controller()
export class ContentController {
  constructor(private readonly content: ConsoleContentService) {}

  @Get('routes/list')
  @ApiTags('routes')
  @ApiOperation({ operationId: 'list' })
  @ApiOkResponse({ type: [ConsoleRouteResponseDto] })
  @ApiQuery({ name: 'destination_code', required: false, type: String })
  @ApiQuery({ name: 'continent_code', required: false, type: String })
  @ApiQuery({ name: 'country_code', required: false, type: String })
  @ApiQuery({ name: 'city_code', required: false, type: String })
  @ApiQuery({ name: 'theme', required: false, type: String })
  @ApiQuery({ name: 'enabled', required: false, type: String })
  @ApiQuery({ name: 'keyword', required: false, type: String })
  listRoutesCanonical(@Query() query: ContentListFilter) {
    return this.content.listRoutes(query);
  }

  @Get('routes/details/:id')
  @ApiTags('routes')
  @ApiOperation({ operationId: 'details' })
  @ApiOkResponse({ type: ConsoleRouteResponseDto })
  detailsRouteCanonical(@Param('id', ParseUUIDPipe) id: string) {
    return this.content.getRouteOrFail(id);
  }

  @Post('routes/create')
  @HttpCode(200)
  @ApiTags('routes')
  @ApiOperation({ operationId: 'create' })
  @ApiOkResponse({ type: ConsoleRouteResponseDto })
  createRouteCanonical(@Body() dto: RouteDto) {
    return this.content.createRoute(dto);
  }

  @Put('routes/update/:id')
  @ApiTags('routes')
  @ApiOperation({ operationId: 'update' })
  @ApiOkResponse({ type: ConsoleRouteResponseDto })
  updateRouteCanonical(@Param('id', ParseUUIDPipe) id: string, @Body() dto: Partial<RouteDto>) {
    return this.content.updateRoute(id, dto);
  }

  @Delete('routes/delete/:id')
  @ApiTags('routes')
  @ApiOperation({ operationId: 'delete' })
  @ApiOkResponse({ type: ConsoleDeleteResultResponseDto })
  removeRouteCanonical(@Param('id', ParseUUIDPipe) id: string) {
    return this.content.removeRoute(id);
  }

  @Get('prompts/list')
  @ApiTags('prompts')
  @ApiOperation({ operationId: 'list' })
  @ApiOkResponse({ type: [ConsolePromptResponseDto] })
  @ApiQuery({ name: 'destination_code', required: false, type: String })
  listPromptsCanonical(@Query('destination_code') destinationCode?: string) {
    return this.content.listPrompts(destinationCode);
  }

  @Get('prompts/details/:id')
  @ApiTags('prompts')
  @ApiOperation({ operationId: 'details' })
  @ApiOkResponse({ type: ConsolePromptResponseDto })
  detailsPromptCanonical(@Param('id', ParseUUIDPipe) id: string) {
    return this.content.getPromptOrFail(id);
  }

  @Post('prompts/create')
  @HttpCode(200)
  @ApiTags('prompts')
  @ApiOperation({ operationId: 'create' })
  @ApiOkResponse({ type: ConsolePromptResponseDto })
  createPromptCanonical(@Body() dto: PromptDto) {
    return this.content.createPrompt(dto);
  }

  @Put('prompts/update/:id')
  @ApiTags('prompts')
  @ApiOperation({ operationId: 'update' })
  @ApiOkResponse({ type: ConsolePromptResponseDto })
  updatePromptCanonical(@Param('id', ParseUUIDPipe) id: string, @Body() dto: Partial<PromptDto>) {
    return this.content.updatePrompt(id, dto);
  }

  @Delete('prompts/delete/:id')
  @ApiTags('prompts')
  @ApiOperation({ operationId: 'delete' })
  @ApiOkResponse({ type: ConsoleDeleteResultResponseDto })
  removePromptCanonical(@Param('id', ParseUUIDPipe) id: string) {
    return this.content.removePrompt(id);
  }

  @Get('attractions/list')
  @ApiTags('attractions')
  @ApiOperation({ operationId: 'list' })
  @ApiOkResponse({ type: [ConsoleAttractionResponseDto] })
  @ApiQuery({ name: 'destination_code', required: false, type: String })
  @ApiQuery({ name: 'continent_code', required: false, type: String })
  @ApiQuery({ name: 'country_code', required: false, type: String })
  @ApiQuery({ name: 'city_code', required: false, type: String })
  @ApiQuery({ name: 'category', required: false, type: String })
  @ApiQuery({ name: 'enabled', required: false, type: String })
  @ApiQuery({ name: 'keyword', required: false, type: String })
  listAttractionsCanonical(@Query() query: ContentListFilter) {
    return this.content.listAttractions(query);
  }

  @Get('attractions/details/:id')
  @ApiTags('attractions')
  @ApiOperation({ operationId: 'details' })
  @ApiOkResponse({ type: ConsoleAttractionResponseDto })
  detailsAttractionCanonical(@Param('id', ParseUUIDPipe) id: string) {
    return this.content.getAttractionOrFail(id);
  }

  @Post('attractions/create')
  @HttpCode(200)
  @ApiTags('attractions')
  @ApiOperation({ operationId: 'create' })
  @ApiOkResponse({ type: ConsoleAttractionResponseDto })
  createAttractionCanonical(@Body() dto: AttractionDto) {
    return this.content.createAttraction(dto);
  }

  @Put('attractions/update/:id')
  @ApiTags('attractions')
  @ApiOperation({ operationId: 'update' })
  @ApiOkResponse({ type: ConsoleAttractionResponseDto })
  updateAttractionCanonical(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: Partial<AttractionDto>,
  ) {
    return this.content.updateAttraction(id, dto);
  }

  @Delete('attractions/delete/:id')
  @ApiTags('attractions')
  @ApiOperation({ operationId: 'delete' })
  @ApiOkResponse({ type: ConsoleDeleteResultResponseDto })
  removeAttractionCanonical(@Param('id', ParseUUIDPipe) id: string) {
    return this.content.removeAttraction(id);
  }
}

export { ContentController as ConsoleContentController };

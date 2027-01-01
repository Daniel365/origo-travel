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
import { ConsoleContentService } from './content.service';
import {
  ConsoleAttractionResponseDto,
  ConsoleDeleteResultResponseDto,
  ConsolePromptResponseDto,
  ConsoleRouteResponseDto,
} from './content.response.dto';

@Controller()
export class ConsoleContentController {
  constructor(private readonly content: ConsoleContentService) {}

  /** 规范五动作：routes / prompts / attractions 各自 list / create / update / delete。 */
  @Get('routes/list')
  @ApiTags('routes')
  @ApiOperation({ operationId: 'list' })
  @ApiOkResponse({ type: [ConsoleRouteResponseDto] })
  @ApiQuery({ name: 'destinationCode', required: false, type: String })
  listRoutesCanonical(@Query('destinationCode') destinationCode?: string) {
    return this.content.listRoutes(destinationCode);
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
  @ApiQuery({ name: 'destinationCode', required: false, type: String })
  listPromptsCanonical(@Query('destinationCode') destinationCode?: string) {
    return this.content.listPrompts(destinationCode);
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
  @ApiQuery({ name: 'destinationCode', required: false, type: String })
  listAttractionsCanonical(@Query('destinationCode') destinationCode?: string) {
    return this.content.listAttractions(destinationCode);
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

  @Get('routes')
  @ApiTags('routes')
  @ApiOperation({ operationId: 'listRoutesLegacy', deprecated: true })
  @ApiQuery({ name: 'destinationCode', required: false, type: String })
  listRoutes(@Query('destinationCode') destinationCode?: string) {
    return this.content.listRoutes(destinationCode);
  }

  @Post('routes')
  @HttpCode(200)
  @ApiTags('routes')
  @ApiOperation({ operationId: 'createRouteLegacy', deprecated: true })
  createRoute(@Body() dto: RouteDto) {
    return this.content.createRoute(dto);
  }

  @Put('routes/:id')
  @ApiTags('routes')
  @ApiOperation({ operationId: 'updateRouteLegacy', deprecated: true })
  updateRoute(@Param('id', ParseUUIDPipe) id: string, @Body() dto: Partial<RouteDto>) {
    return this.content.updateRoute(id, dto);
  }

  @Delete('routes/:id')
  @ApiTags('routes')
  @ApiOperation({ operationId: 'removeRouteLegacy', deprecated: true })
  removeRoute(@Param('id', ParseUUIDPipe) id: string) {
    return this.content.removeRoute(id);
  }

  @Get('prompts')
  @ApiTags('prompts')
  @ApiOperation({ operationId: 'listPromptsLegacy', deprecated: true })
  @ApiQuery({ name: 'destinationCode', required: false, type: String })
  listPrompts(@Query('destinationCode') destinationCode?: string) {
    return this.content.listPrompts(destinationCode);
  }

  @Post('prompts')
  @HttpCode(200)
  @ApiTags('prompts')
  @ApiOperation({ operationId: 'createPromptLegacy', deprecated: true })
  createPrompt(@Body() dto: PromptDto) {
    return this.content.createPrompt(dto);
  }

  @Put('prompts/:id')
  @ApiTags('prompts')
  @ApiOperation({ operationId: 'updatePromptLegacy', deprecated: true })
  updatePrompt(@Param('id', ParseUUIDPipe) id: string, @Body() dto: Partial<PromptDto>) {
    return this.content.updatePrompt(id, dto);
  }

  @Delete('prompts/:id')
  @ApiTags('prompts')
  @ApiOperation({ operationId: 'removePromptLegacy', deprecated: true })
  removePrompt(@Param('id', ParseUUIDPipe) id: string) {
    return this.content.removePrompt(id);
  }

  @Get('attractions')
  @ApiTags('attractions')
  @ApiOperation({ operationId: 'listAttractionsLegacy', deprecated: true })
  @ApiQuery({ name: 'destinationCode', required: false, type: String })
  listAttractions(@Query('destinationCode') destinationCode?: string) {
    return this.content.listAttractions(destinationCode);
  }

  @Post('attractions')
  @HttpCode(200)
  @ApiTags('attractions')
  @ApiOperation({ operationId: 'createAttractionLegacy', deprecated: true })
  createAttraction(@Body() dto: AttractionDto) {
    return this.content.createAttraction(dto);
  }

  @Put('attractions/:id')
  @ApiTags('attractions')
  @ApiOperation({ operationId: 'updateAttractionLegacy', deprecated: true })
  updateAttraction(@Param('id', ParseUUIDPipe) id: string, @Body() dto: Partial<AttractionDto>) {
    return this.content.updateAttraction(id, dto);
  }

  @Delete('attractions/:id')
  @ApiTags('attractions')
  @ApiOperation({ operationId: 'removeAttractionLegacy', deprecated: true })
  removeAttraction(@Param('id', ParseUUIDPipe) id: string) {
    return this.content.removeAttraction(id);
  }
}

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
import { AttractionDto, PromptDto, RouteDto } from './content.dto';
import { ConsoleContentService } from './content.service';

@Controller()
export class ConsoleContentController {
  constructor(private readonly content: ConsoleContentService) {}

  /** 规范五动作：routes / prompts / attractions 各自 list / create / update / delete。 */
  @Get('routes/list')
  listRoutesCanonical(@Query('destinationCode') destinationCode?: string) {
    return this.content.listRoutes(destinationCode);
  }

  @Post('routes/create')
  @HttpCode(200)
  createRouteCanonical(@Body() dto: RouteDto) {
    return this.content.createRoute(dto);
  }

  @Put('routes/update/:id')
  updateRouteCanonical(@Param('id', ParseUUIDPipe) id: string, @Body() dto: Partial<RouteDto>) {
    return this.content.updateRoute(id, dto);
  }

  @Delete('routes/delete/:id')
  removeRouteCanonical(@Param('id', ParseUUIDPipe) id: string) {
    return this.content.removeRoute(id);
  }

  @Get('prompts/list')
  listPromptsCanonical(@Query('destinationCode') destinationCode?: string) {
    return this.content.listPrompts(destinationCode);
  }

  @Post('prompts/create')
  @HttpCode(200)
  createPromptCanonical(@Body() dto: PromptDto) {
    return this.content.createPrompt(dto);
  }

  @Put('prompts/update/:id')
  updatePromptCanonical(@Param('id', ParseUUIDPipe) id: string, @Body() dto: Partial<PromptDto>) {
    return this.content.updatePrompt(id, dto);
  }

  @Delete('prompts/delete/:id')
  removePromptCanonical(@Param('id', ParseUUIDPipe) id: string) {
    return this.content.removePrompt(id);
  }

  @Get('attractions/list')
  listAttractionsCanonical(@Query('destinationCode') destinationCode?: string) {
    return this.content.listAttractions(destinationCode);
  }

  @Post('attractions/create')
  @HttpCode(200)
  createAttractionCanonical(@Body() dto: AttractionDto) {
    return this.content.createAttraction(dto);
  }

  @Put('attractions/update/:id')
  updateAttractionCanonical(@Param('id', ParseUUIDPipe) id: string, @Body() dto: Partial<AttractionDto>) {
    return this.content.updateAttraction(id, dto);
  }

  @Delete('attractions/delete/:id')
  removeAttractionCanonical(@Param('id', ParseUUIDPipe) id: string) {
    return this.content.removeAttraction(id);
  }

  @Get('routes')
  listRoutes(@Query('destinationCode') destinationCode?: string) {
    return this.content.listRoutes(destinationCode);
  }

  @Post('routes')
  @HttpCode(200)
  createRoute(@Body() dto: RouteDto) {
    return this.content.createRoute(dto);
  }

  @Put('routes/:id')
  updateRoute(@Param('id', ParseUUIDPipe) id: string, @Body() dto: Partial<RouteDto>) {
    return this.content.updateRoute(id, dto);
  }

  @Delete('routes/:id')
  removeRoute(@Param('id', ParseUUIDPipe) id: string) {
    return this.content.removeRoute(id);
  }

  @Get('prompts')
  listPrompts(@Query('destinationCode') destinationCode?: string) {
    return this.content.listPrompts(destinationCode);
  }

  @Post('prompts')
  @HttpCode(200)
  createPrompt(@Body() dto: PromptDto) {
    return this.content.createPrompt(dto);
  }

  @Put('prompts/:id')
  updatePrompt(@Param('id', ParseUUIDPipe) id: string, @Body() dto: Partial<PromptDto>) {
    return this.content.updatePrompt(id, dto);
  }

  @Delete('prompts/:id')
  removePrompt(@Param('id', ParseUUIDPipe) id: string) {
    return this.content.removePrompt(id);
  }

  @Get('attractions')
  listAttractions(@Query('destinationCode') destinationCode?: string) {
    return this.content.listAttractions(destinationCode);
  }

  @Post('attractions')
  @HttpCode(200)
  createAttraction(@Body() dto: AttractionDto) {
    return this.content.createAttraction(dto);
  }

  @Put('attractions/:id')
  updateAttraction(@Param('id', ParseUUIDPipe) id: string, @Body() dto: Partial<AttractionDto>) {
    return this.content.updateAttraction(id, dto);
  }

  @Delete('attractions/:id')
  removeAttraction(@Param('id', ParseUUIDPipe) id: string) {
    return this.content.removeAttraction(id);
  }
}

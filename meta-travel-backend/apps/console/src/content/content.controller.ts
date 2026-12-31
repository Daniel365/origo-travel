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

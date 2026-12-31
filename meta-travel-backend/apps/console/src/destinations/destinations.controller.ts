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
import { PageQueryDto } from '@travel/middleground';
import { DestinationDto } from './destinations.dto';
import { DestinationsService } from './destinations.service';

@Controller('destinations')
export class DestinationsController {
  constructor(private readonly destinations: DestinationsService) {}

  @Get()
  list(@Query() query: PageQueryDto) {
    return this.destinations.list({ query });
  }

  @Get(':id')
  detail(@Param('id', ParseUUIDPipe) id: string) {
    return this.destinations.getOrFail({ id });
  }

  @Post()
  @HttpCode(200)
  create(@Body() dto: DestinationDto) {
    return this.destinations.createDestination({ dto });
  }

  @Put(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: DestinationDto) {
    return this.destinations.updateDestination({ id, dto });
  }

  @Delete(':id')
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.destinations.removeDestination({ id });
  }
}

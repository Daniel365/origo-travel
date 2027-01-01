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
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiPageQueries, PageQueryDto } from '@travel/middleground';
import { DestinationDto } from './destinations.dto';
import { DestinationsService } from './destinations.service';
import {
  DestinationEntityResponseDto,
  DestinationPageResponseDto,
  IdDeletedResponseDto,
} from './destinations.response.dto';

@ApiTags('destinations')
@Controller('destinations')
export class DestinationsController {
  constructor(private readonly destinations: DestinationsService) {}

  /** 规范五动作：list / details / create / update / delete，与 shen-quan 对齐；旧 RESTful 路由保留兼容。 */
  @Get('list')
  @ApiOperation({ operationId: 'list' })
  @ApiOkResponse({ type: DestinationPageResponseDto })
  @ApiPageQueries()
  listCanonical(@Query() query: PageQueryDto) {
    return this.destinations.list({ query });
  }

  @Get('details/:id')
  @ApiOperation({ operationId: 'details' })
  @ApiOkResponse({ type: DestinationEntityResponseDto })
  detailCanonical(@Param('id', ParseUUIDPipe) id: string) {
    return this.destinations.getOrFail({ id });
  }

  @Post('create')
  @HttpCode(200)
  @ApiOperation({ operationId: 'create' })
  @ApiOkResponse({ type: DestinationEntityResponseDto })
  createCanonical(@Body() dto: DestinationDto) {
    return this.destinations.createDestination({ dto });
  }

  @Put('update/:id')
  @ApiOperation({ operationId: 'update' })
  @ApiOkResponse({ type: DestinationEntityResponseDto })
  updateCanonical(@Param('id', ParseUUIDPipe) id: string, @Body() dto: DestinationDto) {
    return this.destinations.updateDestination({ id, dto });
  }

  @Delete('delete/:id')
  @ApiOperation({ operationId: 'delete' })
  @ApiOkResponse({ type: IdDeletedResponseDto })
  removeCanonical(@Param('id', ParseUUIDPipe) id: string) {
    return this.destinations.removeDestination({ id });
  }

  @Get()
  @ApiOperation({ operationId: 'listLegacy', deprecated: true })
  @ApiPageQueries()
  list(@Query() query: PageQueryDto) {
    return this.destinations.list({ query });
  }

  @Get(':id')
  @ApiOperation({ operationId: 'detailsLegacy', deprecated: true })
  detail(@Param('id', ParseUUIDPipe) id: string) {
    return this.destinations.getOrFail({ id });
  }

  @Post()
  @HttpCode(200)
  @ApiOperation({ operationId: 'createLegacy', deprecated: true })
  create(@Body() dto: DestinationDto) {
    return this.destinations.createDestination({ dto });
  }

  @Put(':id')
  @ApiOperation({ operationId: 'updateLegacy', deprecated: true })
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: DestinationDto) {
    return this.destinations.updateDestination({ id, dto });
  }

  @Delete(':id')
  @ApiOperation({ operationId: 'deleteLegacy', deprecated: true })
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.destinations.removeDestination({ id });
  }
}

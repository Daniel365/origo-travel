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

  /** 规范五动作：list / details / create / update / delete。 */
  @Get('list')
  @ApiOperation({ operationId: 'list' })
  @ApiOkResponse({ type: DestinationPageResponseDto })
  @ApiPageQueries()
  @ApiQuery({ name: 'continent_code', required: false, type: String })
  @ApiQuery({ name: 'iso2', required: false, type: String })
  listCanonical(
    @Query() query: PageQueryDto & { continent_code?: string; iso2?: string },
  ) {
    return this.destinations.listDestinations({ query });
  }

  @Get('details/:id')
  @ApiOperation({ operationId: 'details' })
  @ApiOkResponse({ type: DestinationEntityResponseDto })
  detailCanonical(@Param('id', ParseUUIDPipe) id: string) {
    return this.destinations.getEnrichedOrFail({ id });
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
}

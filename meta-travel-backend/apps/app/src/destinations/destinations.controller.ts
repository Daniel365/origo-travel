import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { DestinationCacheService, Public } from '@travel/middleground';
import { DestinationBriefResponseDto } from './destinations.response.dto';

@ApiTags('destinations')
@Controller('destinations')
export class DestinationsController {
  constructor(private readonly destinations: DestinationCacheService) {}

  @Public()
  @Get('list')
  @ApiOperation({ operationId: 'list' })
  @ApiOkResponse({ type: [DestinationBriefResponseDto] })
  listCanonical() {
    return this.destinations.listEnabled();
  }

  @Public()
  @Get()
  @ApiOperation({ operationId: 'listLegacy', deprecated: true })
  list() {
    return this.destinations.listEnabled();
  }
}

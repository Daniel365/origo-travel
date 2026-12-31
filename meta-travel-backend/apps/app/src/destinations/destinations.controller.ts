import { Controller, Get } from '@nestjs/common';
import { DestinationCacheService, Public } from '@travel/middleground';

@Controller('destinations')
export class DestinationsController {
  constructor(private readonly destinations: DestinationCacheService) {}

  @Public()
  @Get('list')
  listCanonical() {
    return this.destinations.listEnabled();
  }

  @Public()
  @Get()
  list() {
    return this.destinations.listEnabled();
  }
}

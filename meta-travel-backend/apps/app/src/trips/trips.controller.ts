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
import { AuthPrincipal, CurrentUser, PageQueryDto } from '@travel/middleground';
import { ChecklistDto, GenerateDto, HotelsDto, ItineraryDto, OptimizeDto } from './trips.dto';
import { TripsService } from './trips.service';

@Controller('trips')
export class TripsController {
  constructor(private readonly trips: TripsService) {}

  /** 规范五动作：list / details / delete；generate / optimize / update* 为具名领域动作。 */
  @Get('list')
  listCanonical(@CurrentUser() user: AuthPrincipal, @Query() query: PageQueryDto) {
    return this.trips.list({ userId: user.id, page: query.page, pageSize: query.pageSize });
  }

  @Get('details/:id')
  detailCanonical(@CurrentUser() user: AuthPrincipal, @Param('id', ParseUUIDPipe) id: string) {
    return this.trips.detail({ userId: user.id, id });
  }

  @Delete('delete/:id')
  removeCanonical(@CurrentUser() user: AuthPrincipal, @Param('id', ParseUUIDPipe) id: string) {
    return this.trips.remove({ userId: user.id, id });
  }

  @Post('generate')
  @HttpCode(200)
  generate(@CurrentUser() user: AuthPrincipal, @Body() dto: GenerateDto) {
    return this.trips.generate({ userId: user.id, dto });
  }

  @Get()
  list(@CurrentUser() user: AuthPrincipal, @Query() query: PageQueryDto) {
    return this.trips.list({ userId: user.id, page: query.page, pageSize: query.pageSize });
  }

  @Get(':id')
  detail(@CurrentUser() user: AuthPrincipal, @Param('id', ParseUUIDPipe) id: string) {
    return this.trips.detail({ userId: user.id, id });
  }

  @Delete(':id')
  remove(@CurrentUser() user: AuthPrincipal, @Param('id', ParseUUIDPipe) id: string) {
    return this.trips.remove({ userId: user.id, id });
  }

  @Put(':id/itinerary')
  updateItinerary(
    @CurrentUser() user: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ItineraryDto,
  ) {
    return this.trips.updateItinerary({ userId: user.id, id, dto });
  }

  @Put(':id/hotels')
  updateHotels(
    @CurrentUser() user: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: HotelsDto,
  ) {
    return this.trips.updateHotels({ userId: user.id, id, dto });
  }

  @Put(':id/checklist')
  updateChecklist(
    @CurrentUser() user: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ChecklistDto,
  ) {
    return this.trips.updateChecklist({ userId: user.id, id, dto });
  }

  @Post(':id/optimize')
  @HttpCode(200)
  optimize(
    @CurrentUser() user: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: OptimizeDto,
  ) {
    return this.trips.optimize({ userId: user.id, id, dto });
  }
}

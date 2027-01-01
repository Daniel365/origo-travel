import { Body, Controller, Get, Put } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthPrincipal, CurrentUser, Public } from '@travel/middleground';
import { SaveBenefitsDto } from './membership.dto';
import { MembershipService } from './membership.service';
import {
  MembershipCatalogResponseDto,
  MembershipOverviewResponseDto,
} from './membership.response.dto';

@ApiTags('membership')
@Controller('membership')
export class MembershipController {
  constructor(private readonly membership: MembershipService) {}

  @Public()
  @Get('list')
  @ApiOperation({ operationId: 'list' })
  @ApiOkResponse({ type: MembershipCatalogResponseDto })
  catalogCanonical() {
    return this.membership.catalog();
  }

  @Get('details/me')
  @ApiOperation({ operationId: 'details' })
  @ApiOkResponse({ type: MembershipOverviewResponseDto })
  meCanonical(@CurrentUser() principal: AuthPrincipal) {
    return this.membership.overview({ userId: principal.id });
  }

  @Public()
  @Get()
  @ApiOperation({ operationId: 'listLegacy', deprecated: true })
  catalog() {
    return this.membership.catalog();
  }

  @Get('me')
  @ApiOperation({ operationId: 'detailsLegacy', deprecated: true })
  me(@CurrentUser() principal: AuthPrincipal) {
    return this.membership.overview({ userId: principal.id });
  }

  @Put('me/benefits')
  @ApiOperation({ operationId: 'saveBenefits' })
  @ApiOkResponse({ type: MembershipOverviewResponseDto })
  saveBenefits(@CurrentUser() principal: AuthPrincipal, @Body() dto: SaveBenefitsDto) {
    return this.membership.saveBenefits({ userId: principal.id, codes: dto.codes });
  }
}

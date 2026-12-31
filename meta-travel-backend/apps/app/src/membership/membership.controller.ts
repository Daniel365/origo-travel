import { Body, Controller, Get, Put } from '@nestjs/common';
import { AuthPrincipal, CurrentUser, Public } from '@travel/middleground';
import { SaveBenefitsDto } from './membership.dto';
import { MembershipService } from './membership.service';

@Controller('membership')
export class MembershipController {
  constructor(private readonly membership: MembershipService) {}

  @Public()
  @Get('list')
  catalogCanonical() {
    return this.membership.catalog();
  }

  @Get('details/me')
  meCanonical(@CurrentUser() principal: AuthPrincipal) {
    return this.membership.overview({ userId: principal.id });
  }

  @Public()
  @Get()
  catalog() {
    return this.membership.catalog();
  }

  @Get('me')
  me(@CurrentUser() principal: AuthPrincipal) {
    return this.membership.overview({ userId: principal.id });
  }

  @Put('me/benefits')
  saveBenefits(@CurrentUser() principal: AuthPrincipal, @Body() dto: SaveBenefitsDto) {
    return this.membership.saveBenefits({ userId: principal.id, codes: dto.codes });
  }
}

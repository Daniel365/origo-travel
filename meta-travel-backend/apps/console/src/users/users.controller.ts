import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Query } from '@nestjs/common';
import { AccountStatus, UserPlan } from '@travel/core';
import { PageQueryDto } from '@travel/middleground';
import { IsEnum, IsISO8601, IsOptional, IsString, Matches, ValidateIf } from 'class-validator';
import { MEMBERSHIP_PLAN_CODE_PATTERN } from '@travel/middleground';
import { UsersService } from './users.service';

export class UserStatusDto {
  @IsEnum(AccountStatus)
  status: AccountStatus;
}

export class UserPlanDto {
  @ValidateIf(dto => !dto.planCode)
  @IsEnum(UserPlan)
  plan: UserPlan;

  @IsOptional()
  @IsISO8601({ strict: true })
  memberUntil?: string | null;

  /** Assign a concrete membership specification; implies plan=member when non-free. */
  @IsOptional()
  @IsString()
  @Matches(MEMBERSHIP_PLAN_CODE_PATTERN)
  planCode?: string | null;
}

@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get('list')
  listCanonical(@Query() query: PageQueryDto) {
    return this.users.listUsers({ query });
  }

  /** 具名领域动作：状态/套餐变更，与 circle/admin/posts/update-status 对齐。 */
  @Patch('update-status/:id')
  setStatusCanonical(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UserStatusDto) {
    return this.setStatus(id, dto);
  }

  @Patch('update-plan/:id')
  setPlanCanonical(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UserPlanDto) {
    return this.setPlan(id, dto);
  }

  @Get()
  list(@Query() query: PageQueryDto) {
    return this.users.listUsers({ query });
  }

  @Patch(':id/status')
  setStatus(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UserStatusDto) {
    return this.users.change({ id, data: { status: dto.status } });
  }

  @Patch(':id/plan')
  setPlan(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UserPlanDto) {
    const data: {
      plan?: UserPlan;
      memberUntil?: string | null;
      planCode?: string | null;
    } = { plan: dto.plan };
    if (dto.memberUntil !== undefined) {
      data.memberUntil = dto.memberUntil;
    }
    if (dto.planCode !== undefined) {
      data.planCode = dto.planCode;
    }
    return this.users.change({ id, data });
  }
}

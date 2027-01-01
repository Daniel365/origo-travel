import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Query } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiProperty,
  ApiPropertyOptional,
  ApiTags,
} from '@nestjs/swagger';
import { AccountStatus, UserPlan } from '@travel/core';
import { ApiPageQueries, PageQueryDto } from '@travel/middleground';
import { IsEnum, IsISO8601, IsOptional, IsString, Matches, ValidateIf } from 'class-validator';
import { MEMBERSHIP_PLAN_CODE_PATTERN } from '@travel/middleground';
import { UsersService } from './users.service';
import { ConsoleUserPageResponseDto, ConsoleUserViewResponseDto } from './users.response.dto';

export class UserStatusDto {
  @ApiProperty({ enum: AccountStatus })
  @IsEnum(AccountStatus)
  status: AccountStatus;
}

export class UserPlanDto {
  @ApiPropertyOptional({ enum: UserPlan })
  @ValidateIf((dto: UserPlanDto) => !dto.planCode)
  @IsOptional()
  @IsEnum(UserPlan)
  plan?: UserPlan;

  @ApiProperty({ type: String, nullable: true, required: false })
  @IsOptional()
  @IsISO8601({ strict: true })
  memberUntil?: string | null;

  /** Assign a concrete membership specification; implies plan=member when non-free. */
  @ApiProperty({ type: String, nullable: true, required: false })
  @IsOptional()
  @IsString()
  @Matches(MEMBERSHIP_PLAN_CODE_PATTERN)
  planCode?: string | null;
}

@ApiTags('users')
@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get('list')
  @ApiOperation({ operationId: 'list' })
  @ApiOkResponse({ type: ConsoleUserPageResponseDto })
  @ApiPageQueries()
  listCanonical(@Query() query: PageQueryDto) {
    return this.users.listUsers({ query });
  }

  /** 具名领域动作：状态/套餐变更，与 circle/admin/posts/update-status 对齐。 */
  @Patch('update-status/:id')
  @ApiOperation({ operationId: 'updateStatus' })
  @ApiOkResponse({ type: ConsoleUserViewResponseDto })
  setStatusCanonical(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UserStatusDto) {
    return this.setStatus(id, dto);
  }

  @Patch('update-plan/:id')
  @ApiOperation({ operationId: 'updatePlan' })
  @ApiOkResponse({ type: ConsoleUserViewResponseDto })
  setPlanCanonical(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UserPlanDto) {
    return this.setPlan(id, dto);
  }

  @Get()
  @ApiOperation({ operationId: 'listLegacy', deprecated: true })
  @ApiPageQueries()
  list(@Query() query: PageQueryDto) {
    return this.users.listUsers({ query });
  }

  @Patch(':id/status')
  @ApiOperation({ operationId: 'updateStatusLegacy', deprecated: true })
  setStatus(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UserStatusDto) {
    return this.users.change({ id, data: { status: dto.status } });
  }

  @Patch(':id/plan')
  @ApiOperation({ operationId: 'updatePlanLegacy', deprecated: true })
  setPlan(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UserPlanDto) {
    const data: {
      plan?: UserPlan;
      memberUntil?: string | null;
      planCode?: string | null;
    } = { plan: dto.plan ?? (dto.planCode ? UserPlan.member : UserPlan.free) };
    if (dto.memberUntil !== undefined) {
      data.memberUntil = dto.memberUntil;
    }
    if (dto.planCode !== undefined) {
      data.planCode = dto.planCode;
    }
    return this.users.change({ id, data });
  }
}

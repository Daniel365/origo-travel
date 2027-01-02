import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Query } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiProperty,
  ApiPropertyOptional,
  ApiTags,
} from '@nestjs/swagger';
import { AccountStatus, UserPlan } from '@travel/core';
import { ApiPageQueries, AuthPrincipal, CurrentUser, PageQueryDto } from '@travel/middleground';
import { ConsoleRole } from '@travel/core';
import { IsIn, IsArray } from 'class-validator';
import { Roles } from '../auth/activeAdmin.guard';
import { IsEnum, IsISO8601, IsOptional, IsString, Matches, ValidateIf } from 'class-validator';
import { MEMBERSHIP_PLAN_CODE_PATTERN } from '@travel/middleground';
import { UsersService } from './users.service';
import { ConsoleUserPageResponseDto, ConsoleUserViewResponseDto } from './users.response.dto';

export class UserStatusDto {
  @ApiProperty({ enum: AccountStatus })
  @IsEnum(AccountStatus)
  status: AccountStatus;
}

export class UserListQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ enum: AccountStatus })
  @IsOptional()
  @IsEnum(AccountStatus)
  status?: AccountStatus;

  @ApiPropertyOptional({ description: '按 app_role.id 过滤持有该角色的用户' })
  @IsOptional()
  @IsString()
  role_id?: string;
}

export class UserRiskUpdateDto {
  @ApiProperty({ enum: ['normal', 'restricted'] })
  @IsIn(['normal', 'restricted'])
  risk_flag: 'normal' | 'restricted';
}

export class UserRolesUpdateDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  @IsString({ each: true })
  role_ids: string[];
}

export class UserPlanDto {
  @ApiPropertyOptional({ enum: UserPlan })
  @ValidateIf((dto: UserPlanDto) => !dto.plan_code)
  @IsOptional()
  @IsEnum(UserPlan)
  plan?: UserPlan;

  @ApiProperty({ type: String, nullable: true, required: false })
  @IsOptional()
  @IsISO8601({ strict: true })
  member_until?: string | null;

  /** Assign a concrete membership specification; implies plan=member when non-free. */
  @ApiProperty({ type: String, nullable: true, required: false })
  @IsOptional()
  @IsString()
  @Matches(MEMBERSHIP_PLAN_CODE_PATTERN)
  plan_code?: string | null;
}

@ApiTags('users')
@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get('list')
  @ApiOperation({ operationId: 'list' })
  @ApiOkResponse({ type: ConsoleUserPageResponseDto })
  @ApiPageQueries()
  listCanonical(@Query() query: UserListQueryDto) {
    return this.users.listUsers({ query });
  }

  @Patch('update-risk/:id')
  @Roles(ConsoleRole.admin)
  @ApiOperation({ operationId: 'updateRisk' })
  @ApiOkResponse({ type: ConsoleUserViewResponseDto })
  updateRiskCanonical(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UserRiskUpdateDto) {
    return this.users.updateRisk({ id, riskFlag: dto.risk_flag });
  }

  @Get('details/:id')
  @ApiOperation({ operationId: 'details' })
  @ApiOkResponse({ type: ConsoleUserViewResponseDto })
  detailsCanonical(@Param('id', ParseUUIDPipe) id: string) {
    return this.users.detailsUser({ id });
  }

  @Patch('update-roles/:id')
  @Roles(ConsoleRole.admin)
  @ApiOperation({ operationId: 'updateRoles' })
  @ApiOkResponse({ type: ConsoleUserViewResponseDto })
  updateRolesCanonical(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UserRolesUpdateDto,
    @CurrentUser() operator: AuthPrincipal,
  ) {
    return this.users.changeRoles({ id, roleIds: dto.role_ids, operatorId: operator.id });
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
    } = { plan: dto.plan ?? (dto.plan_code ? UserPlan.member : UserPlan.free) };
    if (dto.member_until !== undefined) {
      data.memberUntil = dto.member_until;
    }
    if (dto.plan_code !== undefined) {
      data.planCode = dto.plan_code;
    }
    return this.users.change({ id, data });
  }
}

import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
} from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  CreateBenefitDto,
  CreatePlanDto,
  SavePlanDto,
  SavePlansDto,
  UpdateBenefitDto,
} from './membership.dto';
import { MembershipService } from './membership.service';
import {
  CodeDeletedResponseDto,
  ConsoleMembershipBenefitViewResponseDto,
  ConsoleMembershipPlanViewResponseDto,
  IdDeletedResponseDto,
} from './membership.response.dto';

@Controller('membership')
export class MembershipController {
  constructor(private readonly membership: MembershipService) {}

  /** 规范五动作：plans / benefits 各自 list / create / update / delete；全量目录保存为 savePlans 领域动作。 */
  @Get('plans/list')
  @ApiTags('membershipPlans')
  @ApiOperation({ operationId: 'list' })
  @ApiOkResponse({ type: [ConsoleMembershipPlanViewResponseDto] })
  listPlansCanonical() {
    return this.membership.listPlans();
  }

  @Post('plans/create')
  @HttpCode(200)
  @ApiTags('membershipPlans')
  @ApiOperation({ operationId: 'create' })
  @ApiOkResponse({ type: ConsoleMembershipPlanViewResponseDto })
  createPlanCanonical(@Body() dto: CreatePlanDto) {
    return this.membership.createPlan({ dto });
  }

  @Put('plans/update/:code')
  @ApiTags('membershipPlans')
  @ApiOperation({ operationId: 'update' })
  @ApiOkResponse({ type: ConsoleMembershipPlanViewResponseDto })
  savePlanCanonical(@Param('code') code: string, @Body() dto: SavePlanDto) {
    return this.membership.savePlan({ code, dto });
  }

  @Delete('plans/delete/:code')
  @ApiTags('membershipPlans')
  @ApiOperation({ operationId: 'delete' })
  @ApiOkResponse({ type: CodeDeletedResponseDto })
  removePlanCanonical(@Param('code') code: string) {
    return this.membership.removePlan({ code });
  }

  @Get('benefits/list')
  @ApiTags('membershipBenefits')
  @ApiOperation({ operationId: 'list' })
  @ApiOkResponse({ type: [ConsoleMembershipBenefitViewResponseDto] })
  listBenefitsCanonical() {
    return this.membership.listBenefits();
  }

  @Post('benefits/create')
  @HttpCode(200)
  @ApiTags('membershipBenefits')
  @ApiOperation({ operationId: 'create' })
  @ApiOkResponse({ type: ConsoleMembershipBenefitViewResponseDto })
  createBenefitCanonical(@Body() dto: CreateBenefitDto) {
    return this.membership.createBenefit({ dto });
  }

  @Patch('benefits/update/:id')
  @ApiTags('membershipBenefits')
  @ApiOperation({ operationId: 'update' })
  @ApiOkResponse({ type: ConsoleMembershipBenefitViewResponseDto })
  updateBenefitCanonical(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateBenefitDto) {
    return this.membership.updateBenefit({ id, dto });
  }

  @Delete('benefits/delete/:id')
  @ApiTags('membershipBenefits')
  @ApiOperation({ operationId: 'delete' })
  @ApiOkResponse({ type: IdDeletedResponseDto })
  removeBenefitCanonical(@Param('id', ParseUUIDPipe) id: string) {
    return this.membership.removeBenefit({ id });
  }

  @Get('plans')
  @ApiTags('membershipPlans')
  @ApiOperation({ operationId: 'listPlansLegacy', deprecated: true })
  listPlans() {
    return this.membership.listPlans();
  }

  /** Full-catalog save: create/update/remove membership specifications in one transaction. */
  @Put('plans')
  @ApiTags('membershipPlans')
  @ApiOperation({ operationId: 'saveCatalog' })
  @ApiOkResponse({ type: [ConsoleMembershipPlanViewResponseDto] })
  savePlans(@Body() dto: SavePlansDto) {
    return this.membership.savePlans(dto);
  }

  @Post('plans')
  @HttpCode(200)
  @ApiTags('membershipPlans')
  @ApiOperation({ operationId: 'createPlanLegacy', deprecated: true })
  createPlan(@Body() dto: CreatePlanDto) {
    return this.membership.createPlan({ dto });
  }

  @Put('plans/:code')
  @ApiTags('membershipPlans')
  @ApiOperation({ operationId: 'updatePlanLegacy', deprecated: true })
  savePlan(@Param('code') code: string, @Body() dto: SavePlanDto) {
    return this.membership.savePlan({ code, dto });
  }

  @Delete('plans/:code')
  @ApiTags('membershipPlans')
  @ApiOperation({ operationId: 'deletePlanLegacy', deprecated: true })
  removePlan(@Param('code') code: string) {
    return this.membership.removePlan({ code });
  }

  @Get('benefits')
  @ApiTags('membershipBenefits')
  @ApiOperation({ operationId: 'listBenefitsLegacy', deprecated: true })
  listBenefits() {
    return this.membership.listBenefits();
  }

  @Post('benefits')
  @HttpCode(200)
  @ApiTags('membershipBenefits')
  @ApiOperation({ operationId: 'createBenefitLegacy', deprecated: true })
  createBenefit(@Body() dto: CreateBenefitDto) {
    return this.membership.createBenefit({ dto });
  }

  @Patch('benefits/:id')
  @ApiTags('membershipBenefits')
  @ApiOperation({ operationId: 'updateBenefitLegacy', deprecated: true })
  updateBenefit(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateBenefitDto) {
    return this.membership.updateBenefit({ id, dto });
  }

  @Delete('benefits/:id')
  @ApiTags('membershipBenefits')
  @ApiOperation({ operationId: 'deleteBenefitLegacy', deprecated: true })
  removeBenefit(@Param('id', ParseUUIDPipe) id: string) {
    return this.membership.removeBenefit({ id });
  }
}

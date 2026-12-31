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
import { CreateBenefitDto, CreatePlanDto, SavePlanDto, SavePlansDto, UpdateBenefitDto } from './membership.dto';
import { MembershipService } from './membership.service';

@Controller('membership')
export class MembershipController {
  constructor(private readonly membership: MembershipService) {}

  /** 规范五动作：plans / benefits 各自 list / create / update / delete；全量目录保存为 savePlans 领域动作。 */
  @Get('plans/list')
  listPlansCanonical() {
    return this.membership.listPlans();
  }

  @Post('plans/create')
  @HttpCode(200)
  createPlanCanonical(@Body() dto: CreatePlanDto) {
    return this.membership.createPlan({ dto });
  }

  @Put('plans/update/:code')
  savePlanCanonical(@Param('code') code: string, @Body() dto: SavePlanDto) {
    return this.membership.savePlan({ code, dto });
  }

  @Delete('plans/delete/:code')
  removePlanCanonical(@Param('code') code: string) {
    return this.membership.removePlan({ code });
  }

  @Get('benefits/list')
  listBenefitsCanonical() {
    return this.membership.listBenefits();
  }

  @Post('benefits/create')
  @HttpCode(200)
  createBenefitCanonical(@Body() dto: CreateBenefitDto) {
    return this.membership.createBenefit({ dto });
  }

  @Patch('benefits/update/:id')
  updateBenefitCanonical(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateBenefitDto) {
    return this.membership.updateBenefit({ id, dto });
  }

  @Delete('benefits/delete/:id')
  removeBenefitCanonical(@Param('id', ParseUUIDPipe) id: string) {
    return this.membership.removeBenefit({ id });
  }

  @Get('plans')
  listPlans() {
    return this.membership.listPlans();
  }

  /** Full-catalog save: create/update/remove membership specifications in one transaction. */
  @Put('plans')
  savePlans(@Body() dto: SavePlansDto) {
    return this.membership.savePlans(dto);
  }

  @Post('plans')
  @HttpCode(200)
  createPlan(@Body() dto: CreatePlanDto) {
    return this.membership.createPlan({ dto });
  }

  @Put('plans/:code')
  savePlan(@Param('code') code: string, @Body() dto: SavePlanDto) {
    return this.membership.savePlan({ code, dto });
  }

  @Delete('plans/:code')
  removePlan(@Param('code') code: string) {
    return this.membership.removePlan({ code });
  }

  @Get('benefits')
  listBenefits() {
    return this.membership.listBenefits();
  }

  @Post('benefits')
  @HttpCode(200)
  createBenefit(@Body() dto: CreateBenefitDto) {
    return this.membership.createBenefit({ dto });
  }

  @Patch('benefits/:id')
  updateBenefit(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateBenefitDto) {
    return this.membership.updateBenefit({ id, dto });
  }

  @Delete('benefits/:id')
  removeBenefit(@Param('id', ParseUUIDPipe) id: string) {
    return this.membership.removeBenefit({ id });
  }
}

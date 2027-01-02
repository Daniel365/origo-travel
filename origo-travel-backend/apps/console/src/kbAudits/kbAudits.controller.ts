import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiQuery, ApiTags, ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { CurrentUser, Roles } from './kbAudits.roles';
import type { AuthPrincipal } from '@travel/middleground';
import { ConsoleRole } from '@travel/core';
import {
  KbAuditDeletedResponseDto,
  KbAuditItemResponseDto,
  KbAuditPageResponseDto,
  KbAuditSummaryResponseDto,
  KbCollectJobResponseDto,
  KbCollectStartResponseDto,
  KbSourceOptionResponseDto,
  KbAutoAuditConfigViewDto,
  KbAutoAuditBatchStartResponseDto,
  KbAutoAuditBatchStatusDto,
} from './kbAudits.response.dto';
import { KbAuditListQueryDto, KbAutoAuditBatchDto, KbAutoAuditConfigDto, KbAutoAuditRunDto, KbCollectDto, KbReviewDto } from './kbAudits.dto';
import { KbAuditsService } from './kbAudits.service';

@ApiTags('kbAudits')
@Controller('kb-audits')
export class KbAuditsController {
  constructor(private readonly kbAudits: KbAuditsService) {}

  @Get('list')
  @Roles(ConsoleRole.admin, ConsoleRole.operator)
  @ApiOperation({ operationId: 'list' })
  @ApiOkResponse({ type: KbAuditPageResponseDto })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'destination_id', required: false })
  @ApiQuery({ name: 'destination_code', required: false })
  @ApiQuery({ name: 'keyword', required: false })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'page_size', required: false })
  list(@Query() query: KbAuditListQueryDto) {
    return this.kbAudits.list({ query });
  }

  @Get('summary')
  @Roles(ConsoleRole.admin, ConsoleRole.operator)
  @ApiOperation({ operationId: 'summary' })
  @ApiOkResponse({ type: KbAuditSummaryResponseDto })
  summary() {
    return this.kbAudits.summary();
  }

  @Get('source-options')
  @Roles(ConsoleRole.admin, ConsoleRole.operator)
  @ApiOperation({ operationId: 'sourceOptions' })
  @ApiOkResponse({ type: [KbSourceOptionResponseDto] })
  sourceOptions() {
    return this.kbAudits.sourceOptions();
  }


  @Get('auto-audit/config')
  @Roles(ConsoleRole.admin, ConsoleRole.operator)
  @ApiOperation({ operationId: 'autoAuditConfig' })
  @ApiOkResponse({ type: KbAutoAuditConfigViewDto })
  autoAuditConfig() {
    return this.kbAudits.autoAuditConfig();
  }

  @Put('auto-audit/config')
  @Roles(ConsoleRole.admin, ConsoleRole.operator)
  @ApiOperation({ operationId: 'updateAutoAuditConfig' })
  @ApiOkResponse({ type: KbAutoAuditConfigViewDto })
  updateAutoAuditConfig(@Body() dto: KbAutoAuditConfigDto) {
    return this.kbAudits.updateAutoAuditConfig(dto);
  }

  @Post('auto-audit/run/:id')
  @Roles(ConsoleRole.admin, ConsoleRole.operator)
  @ApiOperation({ operationId: 'autoAuditRun' })
  @ApiOkResponse({ type: KbAuditItemResponseDto })
  autoAuditRun(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: KbAutoAuditRunDto,
    @CurrentUser() user: AuthPrincipal,
  ) {
    return this.kbAudits.runAutoAuditOne({ id, dto, operatorId: user.id });
  }

  @Post('auto-audit/batch')
  @Roles(ConsoleRole.admin, ConsoleRole.operator)
  @ApiOperation({ operationId: 'autoAuditBatch' })
  @ApiOkResponse({ type: KbAutoAuditBatchStartResponseDto })
  autoAuditBatch(@Body() dto: KbAutoAuditBatchDto, @CurrentUser() _user: AuthPrincipal) {
    return this.kbAudits.startAutoAuditBatch({ dto });
  }

  @Get('auto-audit/batch-status')
  @Roles(ConsoleRole.admin, ConsoleRole.operator)
  @ApiOperation({ operationId: 'autoAuditBatchStatus' })
  @ApiOkResponse({ type: KbAutoAuditBatchStatusDto })
  @ApiQuery({ name: 'job_id', required: true })
  autoAuditBatchStatus(@Query('job_id') jobId: string) {
    return this.kbAudits.autoAuditBatchStatus(jobId);
  }

  // ---------- 下方为原审核 CRUD ----------

  @Get('details/:id')
  @Roles(ConsoleRole.admin, ConsoleRole.operator)
  @ApiOperation({ operationId: 'details' })
  @ApiOkResponse({ type: KbAuditItemResponseDto })
  details(@Param('id', ParseUUIDPipe) id: string) {
    return this.kbAudits.details(id);
  }

  @Post('collect')
  @Roles(ConsoleRole.admin, ConsoleRole.operator)
  @ApiOperation({ operationId: 'collect' })
  @ApiOkResponse({ type: KbCollectStartResponseDto })
  collect(@Body() dto: KbCollectDto) {
    return this.kbAudits.startCollect({ dto });
  }

  @Get('collect-status')
  @Roles(ConsoleRole.admin, ConsoleRole.operator)
  @ApiOperation({ operationId: 'collectStatus' })
  @ApiOkResponse({ type: KbCollectJobResponseDto })
  @ApiQuery({ name: 'job_id', required: true, type: String })
  collectStatus(@Query('job_id') jobId: string) {
    return this.kbAudits.collectStatus(jobId);
  }

  @Patch('review/:id')
  @Roles(ConsoleRole.admin, ConsoleRole.operator)
  @ApiOperation({ operationId: 'review' })
  @ApiOkResponse({ type: KbAuditItemResponseDto })
  review(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: KbReviewDto,
    @CurrentUser() user: AuthPrincipal,
  ) {
    return this.kbAudits.review({ id, dto, operatorId: user?.id });
  }

  @Delete('delete/:id')
  @Roles(ConsoleRole.admin)
  @ApiOperation({ operationId: 'delete' })
  @ApiOkResponse({ type: KbAuditDeletedResponseDto })
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.kbAudits.remove({ id });
  }
}

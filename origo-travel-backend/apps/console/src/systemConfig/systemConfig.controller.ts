import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { ConsoleRole } from '@travel/core';
import {
  ApiPageQueries,
  CreateSystemConfigDto,
  EmailService,
  PageQueryDto,
  RevealSecretDto,
  SystemConfigService,
  TestAiDto,
  TestEmailDto,
  UpdateSystemConfigDto,
} from '@travel/middleground';
import { Roles } from '../auth/activeAdmin.guard';
import { IdDeletedResponseDto } from '../common/response.dto';
import {
  RevealSecretResponseDto,
  SystemConfigPageResponseDto,
  SystemConfigViewResponseDto,
  TestAiResponseDto,
  TestEmailResponseDto,
} from './systemConfig.response.dto';

@ApiTags('systemConfig')
@Roles(ConsoleRole.admin)
@Controller('system-config')
export class SystemConfigController {
  constructor(
    private readonly configs: SystemConfigService,
    private readonly email: EmailService,
  ) {}

  @Get('list')
  @ApiOperation({ operationId: 'list' })
  @ApiPageQueries()
  @ApiQuery({ name: 'status', required: false, type: Number })
  @ApiOkResponse({ type: SystemConfigPageResponseDto })
  list(@Query() query: PageQueryDto & { status?: string }) {
    return this.configs.list({ query });
  }

  @Get('details/:id')
  @ApiOperation({ operationId: 'details' })
  @ApiOkResponse({ type: SystemConfigViewResponseDto })
  details(@Param('id', ParseUUIDPipe) id: string) {
    return this.configs.details({ id });
  }

  @Post('create')
  @ApiOperation({ operationId: 'create' })
  @ApiOkResponse({ type: SystemConfigViewResponseDto })
  create(@Body() dto: CreateSystemConfigDto) {
    return this.configs.create({ dto });
  }

  @Put('update/:id')
  @ApiOperation({ operationId: 'update' })
  @ApiOkResponse({ type: SystemConfigViewResponseDto })
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateSystemConfigDto) {
    return this.configs.update({ id, dto });
  }

  @Delete('delete/:id')
  @ApiOperation({ operationId: 'delete' })
  @ApiOkResponse({ type: IdDeletedResponseDto })
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.configs.remove({ id });
  }

  @Post('reveal-secret/:id')
  @ApiOperation({ operationId: 'revealSecret' })
  @ApiOkResponse({ type: RevealSecretResponseDto })
  revealSecret(@Param('id', ParseUUIDPipe) id: string, @Body() dto: RevealSecretDto) {
    return this.configs.revealSecret({ id, path: dto.path });
  }

  @Post('test-email')
  @ApiOperation({ operationId: 'testEmail' })
  @ApiOkResponse({ type: TestEmailResponseDto })
  testEmail(@Body() dto: TestEmailDto) {
    return this.email.sendTestEmail({ email: dto.email, draftConfig: dto.config });
  }

  @Post('test-ai')
  @ApiOperation({ operationId: 'testAi' })
  @ApiOkResponse({ type: TestAiResponseDto })
  testAi(@Body() dto: TestAiDto) {
    return this.configs.testAiConnection({ draft: dto.config });
  }
}

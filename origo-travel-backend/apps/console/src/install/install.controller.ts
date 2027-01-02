import { Body, Controller, Get, HttpCode, Ip, Post } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '@travel/middleground';
import {
  InstallCreateAdminDto,
  InstallCreateAdminResponseDto,
  InstallSchemaDto,
  InstallSchemaResponseDto,
  InstallStatusResponseDto,
} from './install.dto';
import { InstallService } from './install.service';

@ApiTags('install')
@Controller('install')
export class InstallController {
  constructor(private readonly install: InstallService) {}

  @Public()
  @Get('status')
  @HttpCode(200)
  @ApiOperation({ operationId: 'getInstallStatus' })
  @ApiOkResponse({ type: InstallStatusResponseDto })
  status(): Promise<InstallStatusResponseDto> {
    return this.install.getStatus();
  }

  @Public()
  @Post('schema')
  @HttpCode(200)
  @ApiOperation({ operationId: 'initInstallSchema' })
  @ApiOkResponse({ type: InstallSchemaResponseDto })
  schema(@Body() dto: InstallSchemaDto, @Ip() ip: string): Promise<InstallSchemaResponseDto> {
    return this.install.initSchema({ installToken: dto.install_token, ip });
  }

  @Public()
  @Post('create-admin')
  @HttpCode(200)
  @ApiOperation({ operationId: 'createInitialAdmin' })
  @ApiOkResponse({ type: InstallCreateAdminResponseDto })
  createAdmin(
    @Body() dto: InstallCreateAdminDto,
    @Ip() ip: string,
  ): Promise<InstallCreateAdminResponseDto> {
    return this.install.createAdmin({ dto, ip });
  }
}

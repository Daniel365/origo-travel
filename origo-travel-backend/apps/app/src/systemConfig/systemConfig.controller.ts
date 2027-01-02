import { Controller, Get, Param } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CodedError, ErrorCode } from '@travel/core';
import {
  EmailVerificationFlags,
  PUBLIC_SYSTEM_CONFIG_KEYS,
  Public,
  SYSTEM_CONFIG_KEYS,
  SystemConfigService,
  buildVerificationFlagsFromDb,
} from '@travel/middleground';

/** Public read-only whitelist; never exposes arbitrary configs or secret fields. */
@ApiTags('systemConfig')
@Controller('system-config')
export class PublicSystemConfigController {
  constructor(private readonly configs: SystemConfigService) {}

  @Public()
  @Get('details/:key')
  @ApiOperation({ operationId: 'getPublicConfig' })
  @ApiOkResponse({ description: 'Public whitelist config value' })
  async getPublicConfig(@Param('key') key: string): Promise<EmailVerificationFlags> {
    if (!(PUBLIC_SYSTEM_CONFIG_KEYS as readonly string[]).includes(key)) {
      throw new CodedError({ code: ErrorCode.SYSTEM_CONFIG_NOT_FOUND });
    }
    const stored = await this.configs.getConfig({ key: SYSTEM_CONFIG_KEYS.emailVerification });
    return buildVerificationFlagsFromDb({ stored });
  }
}

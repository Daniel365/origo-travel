import { Body, Controller, Get, Headers, HttpCode, Ip, Post } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CodedError, ErrorCode } from '@travel/core';
import { AllowGuest, AppGuest, CaptchaService, CurrentGuest, Public } from '@travel/middleground';
import { CreateGuestDto } from './guest.dto';
import { GuestSessionResponseDto, GuestProfileResponseDto } from './guest.response.dto';
import { GuestService } from './guest.service';

@ApiTags('guest')
@Controller('guest')
export class GuestController {
  constructor(private readonly guests: GuestService, private readonly captcha: CaptchaService) {}

  @Public()
  @Post('create')
  @HttpCode(200)
  @ApiOperation({ operationId: 'create' })
  @ApiOkResponse({ type: GuestSessionResponseDto })
  async create(
    @Body() dto: CreateGuestDto,
    @Ip() ip: string,
    @Headers('x-device-id') headerDeviceId?: string,
    @Headers('user-agent') userAgent?: string,
    @Headers('x-device-fingerprint') fpHeader?: string,
  ) {
    await this.captcha.verify({ token: dto.captcha_token, ip });
    return this.guests.createOrReuse({
      deviceFingerprint: fpHeader || dto.device_fingerprint || null,
      rawDeviceId: headerDeviceId || dto.device_id,
      language: dto.language,
      source: dto.source,
      ip,
      userAgent,
    });
  }

  @AllowGuest()
  @Get('account-info')
  @ApiOperation({ operationId: 'accountInfo' })
  @ApiOkResponse({ type: GuestProfileResponseDto })
  accountInfo(@CurrentGuest() guest: AppGuest | null) {
    if (!guest) {
      throw new CodedError({ code: ErrorCode.AUTH_GUEST_INVALID });
    }
    return this.guests.accountInfo({ guest });
  }
}

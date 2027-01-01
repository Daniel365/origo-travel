import { Body, Controller, HttpCode, Ip, Post } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { InjectRepository } from '@nestjs/typeorm';
import { CodedError, ErrorCode } from '@travel/core';
import {
  AuthPrincipal,
  ConsoleUser,
  CurrentUser,
  EmailService,
  EmailVerificationType,
  OptionalCurrentUser,
  Public,
  SendCodeDto,
  SendCodeResponseDto,
  VerifyCodeDto,
  VerifyCodeResponseDto,
} from '@travel/middleground';
import { Repository } from 'typeorm';

@ApiTags('email')
@Controller('email')
export class ConsoleEmailController {
  constructor(
    private readonly email: EmailService,
    @InjectRepository(ConsoleUser) private readonly admins: Repository<ConsoleUser>,
  ) {}

  @Public()
  @Post('send-code')
  @HttpCode(200)
  @ApiOperation({ operationId: 'sendCode' })
  @ApiOkResponse({ type: SendCodeResponseDto })
  async sendCode(
    @Body() dto: SendCodeDto,
    @Ip() ip: string,
    @OptionalCurrentUser() principal?: AuthPrincipal,
  ): Promise<SendCodeResponseDto> {
    if (dto.type === EmailVerificationType.bind_email) {
      if (!principal) {
        throw new CodedError({ code: ErrorCode.COMMON_UNAUTHORIZED });
      }
    } else if (dto.type !== EmailVerificationType.reset_password) {
      throw new CodedError({ code: ErrorCode.COMMON_FORBIDDEN });
    }
    if (!(await this.email.isVerificationEnabled({ type: dto.type }))) {
      return { sent: false, expiresIn: 0, localMode: false };
    }
    if (dto.type === EmailVerificationType.reset_password) {
      const owner = await this.admins.existsBy({ email: dto.email });
      if (!owner) {
        // Same response as a real send to avoid admin account enumeration.
        return { sent: true, expiresIn: 300, localMode: false };
      }
    }
    if (dto.type === EmailVerificationType.bind_email) {
      const taken = await this.admins.existsBy({ email: dto.email });
      if (taken) {
        throw new CodedError({ code: ErrorCode.CONSOLE_EMAIL_EXISTS });
      }
    }
    return this.email.sendCode({ email: dto.email, type: dto.type, ip });
  }

  @Post('verify-code')
  @HttpCode(200)
  @ApiOperation({ operationId: 'verifyCode' })
  @ApiOkResponse({ type: VerifyCodeResponseDto })
  async verifyCode(@Body() dto: VerifyCodeDto): Promise<VerifyCodeResponseDto> {
    await this.email.verifyCode({ email: dto.email, code: dto.code, type: dto.type });
    return { verified: true };
  }
}

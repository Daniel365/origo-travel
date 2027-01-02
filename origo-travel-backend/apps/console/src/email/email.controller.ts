import { Body, Controller, Get, HttpCode, Ip, Post } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { InjectRepository } from '@nestjs/typeorm';
import { CodedError, ErrorCode } from '@travel/core';
import {
  AuthPrincipal,
  ConsoleUser,
  CurrentUser,
  EmailService,
  EmailStatusResponseDto,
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
  @Get('status')
  @ApiOperation({ operationId: 'getEmailStatus' })
  @ApiOkResponse({ type: EmailStatusResponseDto })
  async status(): Promise<EmailStatusResponseDto> {
    const [register, reset_password, bind_email, login] = await Promise.all([
      this.email.isVerificationEnabled({ type: EmailVerificationType.register }),
      this.email.isVerificationEnabled({ type: EmailVerificationType.reset_password }),
      this.email.isVerificationEnabled({ type: EmailVerificationType.bind_email }),
      this.email.isVerificationEnabled({ type: EmailVerificationType.login }),
    ]);
    return {
      register,
      reset_password,
      bind_email,
      login,
      local_mode: await this.email.isLocalMode(),
    };
  }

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
    } else if (
      dto.type !== EmailVerificationType.reset_password &&
      dto.type !== EmailVerificationType.login
    ) {
      throw new CodedError({ code: ErrorCode.COMMON_FORBIDDEN });
    }
    if (!(await this.email.isVerificationEnabled({ type: dto.type }))) {
      return { sent: false, expires_in: 0, local_mode: false };
    }
    if (
      dto.type === EmailVerificationType.reset_password ||
      dto.type === EmailVerificationType.login
    ) {
      const owner = await this.admins.existsBy({ email: dto.email });
      if (!owner) {
        // Same response as a real send to avoid admin account enumeration.
        return {
          sent: true,
          expires_in: 300,
          local_mode: await this.email.isLocalMode(),
        };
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

import { Body, Controller, Get, HttpCode, Ip, Post, Res } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiProperty, ApiTags } from '@nestjs/swagger';
import { InjectRepository } from '@nestjs/typeorm';
import { AccountStatus, CodedError, ErrorCode } from '@travel/core';
import {
  AttemptLimiter,
  AuthCookieService,
  AuthPrincipal,
  ConsoleUser,
  CurrentUser,
  EmailService,
  EmailVerificationType,
  PasswordService,
  Public,
  TokenAudience,
  TokenService,
} from '@travel/middleground';
import { Transform } from 'class-transformer';
import { IsEmail, IsNotEmpty, IsString, Length, MaxLength } from 'class-validator';
import { FastifyReply } from 'fastify';
import { Repository } from 'typeorm';
import {
  ConsoleAuthChangedResponseDto,
  ConsoleAuthUserResponseDto,
} from './consoleAuth.response.dto';

function trimLower({ value }: { value: unknown }): unknown {
  return typeof value === 'string' ? value.trim().toLowerCase() : value;
}

export class ConsoleLoginDto {
  @ApiProperty({ maxLength: 64 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  username: string;

  @ApiProperty({ maxLength: 72 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(72)
  password: string;
}

export class ConsoleForgotPasswordDto {
  @ApiProperty({ format: 'email' })
  @Transform(trimLower)
  @IsEmail()
  @MaxLength(255)
  email: string;

  @ApiProperty({ minLength: 6, maxLength: 6 })
  @IsString()
  @Length(6, 6)
  code: string;

  @ApiProperty({ minLength: 8, maxLength: 72 })
  @IsString()
  @Length(8, 72)
  newPassword: string;
}

export class ConsoleBindEmailDto {
  @ApiProperty({ format: 'email' })
  @Transform(trimLower)
  @IsEmail()
  @MaxLength(255)
  email: string;

  @ApiProperty({ minLength: 6, maxLength: 6 })
  @IsString()
  @Length(6, 6)
  code: string;
}

@ApiTags('consoleAuth')
@Controller('auth')
export class ConsoleAuthController {
  private readonly tokens = new TokenService(TokenAudience.console);

  constructor(
    @InjectRepository(ConsoleUser) private readonly admins: Repository<ConsoleUser>,
    private readonly passwords: PasswordService,
    private readonly cookies: AuthCookieService,
    private readonly limiter: AttemptLimiter,
    private readonly email: EmailService,
  ) {}

  @Public()
  @Post('login')
  @HttpCode(200)
  @ApiOperation({ operationId: 'login' })
  @ApiOkResponse({ type: ConsoleAuthUserResponseDto })
  async login(
    @Body() dto: ConsoleLoginDto,
    @Ip() ip: string,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const loginName = dto.username.trim();
    const key = `login:console:${ip}:${loginName}`;
    await this.limiter.hit({ key, limit: 10, windowSeconds: 900 });
    const admin = loginName.includes('@')
      ? await this.admins.findOneBy({ email: loginName.toLowerCase() })
      : await this.admins.findOneBy({ username: loginName });
    const valid =
      admin && (await this.passwords.verify({ plain: dto.password, hash: admin.passwordHash }));
    if (!valid) {
      throw new CodedError({ code: ErrorCode.AUTH_INVALID_CREDENTIALS });
    }
    if (admin.status === AccountStatus.disabled) {
      throw new CodedError({ code: ErrorCode.AUTH_USER_DISABLED });
    }
    await this.limiter.reset({ key });
    const token = this.tokens.sign({ id: admin.id, role: admin.role, tv: admin.tokenVersion });
    this.cookies.set({ reply, audience: TokenAudience.console, token });
    return this.view({ admin });
  }

  @Public()
  @Post('logout')
  @HttpCode(200)
  @ApiOperation({ operationId: 'logout' })
  @ApiOkResponse({ description: '退出登录成功' })
  logout(@Res({ passthrough: true }) reply: FastifyReply) {
    this.cookies.clear({ reply, audience: TokenAudience.console });
    return null;
  }

  @Get('me')
  @ApiOperation({ operationId: 'me' })
  @ApiOkResponse({ type: ConsoleAuthUserResponseDto })
  async me(@CurrentUser() principal: AuthPrincipal) {
    const admin = await this.admins.findOneByOrFail({ id: principal.id });
    return this.view({ admin });
  }

  @Public()
  @Post('forgot-password')
  @HttpCode(200)
  @ApiOperation({ operationId: 'forgotPassword' })
  @ApiOkResponse({ type: ConsoleAuthChangedResponseDto })
  async forgotPassword(@Body() dto: ConsoleForgotPasswordDto): Promise<{ changed: true }> {
    await this.limiter.hit({ key: `forgot:console:${dto.email}`, limit: 5, windowSeconds: 900 });
    const admin = await this.admins.findOneBy({ email: dto.email });
    if (!admin) {
      throw new CodedError({ code: ErrorCode.EMAIL_CODE_INVALID_OR_EXPIRED });
    }
    await this.email.verifyCode({
      email: dto.email,
      code: dto.code,
      type: EmailVerificationType.reset_password,
    });
    const passwordHash = await this.passwords.hash({ plain: dto.newPassword });
    await this.admins.manager.transaction(async (manager) => {
      await manager.update(ConsoleUser, { id: admin.id }, { passwordHash });
      await manager.increment(ConsoleUser, { id: admin.id }, 'tokenVersion', 1);
    });
    return { changed: true };
  }

  @Post('email/bind')
  @HttpCode(200)
  @ApiOperation({ operationId: 'bindEmail' })
  @ApiOkResponse({ type: ConsoleAuthUserResponseDto })
  async bindEmail(
    @CurrentUser() principal: AuthPrincipal,
    @Body() dto: ConsoleBindEmailDto,
  ) {
    await this.limiter.hit({ key: `bind:console:${principal.id}`, limit: 5, windowSeconds: 900 });
    const admin = await this.admins.findOneByOrFail({ id: principal.id });
    if (admin.email === dto.email && admin.emailVerifiedAt) {
      return this.view({ admin });
    }
    if (await this.admins.existsBy({ email: dto.email })) {
      throw new CodedError({ code: ErrorCode.CONSOLE_EMAIL_EXISTS });
    }
    await this.email.verifyCode({
      email: dto.email,
      code: dto.code,
      type: EmailVerificationType.bind_email,
    });
    const emailVerifiedAt = new Date();
    try {
      await this.admins.update({ id: admin.id }, { email: dto.email, emailVerifiedAt });
    } catch (err) {
      const driver = err as { driverError?: { code?: string } };
      if (driver.driverError?.code === '23505') {
        throw new CodedError({ code: ErrorCode.CONSOLE_EMAIL_EXISTS });
      }
      throw err;
    }
    admin.email = dto.email;
    admin.emailVerifiedAt = emailVerifiedAt;
    return this.view({ admin });
  }

  private view({ admin }: { admin: ConsoleUser }): ConsoleAuthUserResponseDto {
    return {
      id: admin.id,
      username: admin.username,
      role: admin.role,
      email: admin.email,
      emailBound: Boolean(admin.email),
      emailVerifiedAt: admin.emailVerifiedAt ? admin.emailVerifiedAt.toISOString() : null,
    };
  }
}

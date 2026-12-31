import { Body, Controller, Get, HttpCode, Ip, Post, Res } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { AccountStatus, CodedError, ErrorCode } from '@travel/core';
import {
  AttemptLimiter,
  AuthCookieService,
  AuthPrincipal,
  ConsoleUser,
  CurrentUser,
  PasswordService,
  Public,
  TokenAudience,
  TokenService,
} from '@travel/middleground';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { FastifyReply } from 'fastify';
import { Repository } from 'typeorm';

export class ConsoleLoginDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  username: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(72)
  password: string;
}

@Controller('auth')
export class ConsoleAuthController {
  private readonly tokens = new TokenService(TokenAudience.console);

  constructor(
    @InjectRepository(ConsoleUser) private readonly admins: Repository<ConsoleUser>,
    private readonly passwords: PasswordService,
    private readonly cookies: AuthCookieService,
    private readonly limiter: AttemptLimiter,
  ) {}

  @Public()
  @Post('login')
  @HttpCode(200)
  async login(
    @Body() dto: ConsoleLoginDto,
    @Ip() ip: string,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const key = `login:console:${ip}:${dto.username}`;
    await this.limiter.hit({ key, limit: 10, windowSeconds: 900 });
    const admin = await this.admins.findOneBy({ username: dto.username });
    const valid =
      admin && (await this.passwords.verify({ plain: dto.password, hash: admin.passwordHash }));
    if (!valid) {
      throw new CodedError({ code: ErrorCode.AUTH_INVALID_CREDENTIALS });
    }
    if (admin.status === AccountStatus.disabled) {
      throw new CodedError({ code: ErrorCode.AUTH_USER_DISABLED });
    }
    await this.limiter.reset({ key });
    const token = this.tokens.sign({ id: admin.id, role: admin.role });
    this.cookies.set({ reply, audience: TokenAudience.console, token });
    return { id: admin.id, username: admin.username, role: admin.role };
  }

  @Public()
  @Post('logout')
  @HttpCode(200)
  logout(@Res({ passthrough: true }) reply: FastifyReply) {
    this.cookies.clear({ reply, audience: TokenAudience.console });
    return null;
  }

  @Get('me')
  async me(@CurrentUser() principal: AuthPrincipal) {
    const admin = await this.admins.findOneByOrFail({ id: principal.id });
    return { id: admin.id, username: admin.username, role: admin.role };
  }
}

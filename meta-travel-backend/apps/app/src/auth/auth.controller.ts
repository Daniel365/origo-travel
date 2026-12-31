import { Body, Controller, Delete, Get, HttpCode, Ip, Patch, Post, Put } from '@nestjs/common';
import { AuthPrincipal, CurrentUser, Public } from '@travel/middleground';
import {
  LoginDto,
  RegisterDto,
  UpdateEmailDto,
  UpdatePasswordDto,
  UpdatePreferencesDto,
  UpdateProfileDto,
  WechatBindDto,
} from './auth.dto';
import { AuthService } from './auth.service';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Post('register')
  @HttpCode(200)
  register(@Body() dto: RegisterDto, @Ip() ip: string) {
    return this.auth.register({ dto, ip });
  }

  @Public()
  @Post('login')
  @HttpCode(200)
  login(@Body() dto: LoginDto, @Ip() ip: string) {
    return this.auth.login({ dto, ip });
  }

  @Get('me')
  me(@CurrentUser() principal: AuthPrincipal) {
    return this.auth.profile({ userId: principal.id });
  }

  @Patch('profile')
  updateProfile(@CurrentUser() principal: AuthPrincipal, @Body() dto: UpdateProfileDto) {
    return this.auth.updateNickname({ userId: principal.id, dto });
  }

  @Put('email')
  updateEmail(@CurrentUser() principal: AuthPrincipal, @Body() dto: UpdateEmailDto) {
    return this.auth.updateEmail({ userId: principal.id, dto });
  }

  @Put('password')
  updatePassword(@CurrentUser() principal: AuthPrincipal, @Body() dto: UpdatePasswordDto) {
    return this.auth.updatePassword({ userId: principal.id, dto });
  }

  @Put('preferences')
  updatePreferences(@CurrentUser() principal: AuthPrincipal, @Body() dto: UpdatePreferencesDto) {
    return this.auth.updatePreferences({ userId: principal.id, dto });
  }

  @Post('wechat/bind')
  @HttpCode(200)
  bindWechat(@CurrentUser() principal: AuthPrincipal, @Body() dto: WechatBindDto) {
    return this.auth.bindWechat({ userId: principal.id, dto });
  }

  @Delete('wechat/bind')
  unbindWechat(@CurrentUser() principal: AuthPrincipal) {
    return this.auth.unbindWechat({ userId: principal.id });
  }
}

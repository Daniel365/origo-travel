import { Body, Controller, Delete, Get, HttpCode, Ip, Patch, Post, Put } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthPrincipal, CurrentUser, Public } from '@travel/middleground';
import {
  ForgotPasswordDto,
  LoginDto,
  RegisterDto,
  UpdateEmailDto,
  UpdatePasswordDto,
  UpdatePreferencesDto,
  UpdateProfileDto,
  WechatBindDto,
} from './auth.dto';
import { AuthService } from './auth.service';
import {
  AuthSessionResponseDto,
  PasswordChangedResponseDto,
  UserProfileResponseDto,
} from './auth.response.dto';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Post('register')
  @HttpCode(200)
  @ApiOperation({ operationId: 'register' })
  @ApiOkResponse({ type: AuthSessionResponseDto })
  register(@Body() dto: RegisterDto, @Ip() ip: string) {
    return this.auth.register({ dto, ip });
  }

  @Public()
  @Post('forgot-password')
  @HttpCode(200)
  @ApiOperation({ operationId: 'forgotPassword' })
  @ApiOkResponse({ type: PasswordChangedResponseDto })
  forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.auth.forgotPassword({ dto });
  }

  @Public()
  @Post('login')
  @HttpCode(200)
  @ApiOperation({ operationId: 'login' })
  @ApiOkResponse({ type: AuthSessionResponseDto })
  login(@Body() dto: LoginDto, @Ip() ip: string) {
    return this.auth.login({ dto, ip });
  }

  @Get('me')
  @ApiOperation({ operationId: 'me' })
  @ApiOkResponse({ type: UserProfileResponseDto })
  me(@CurrentUser() principal: AuthPrincipal) {
    return this.auth.profile({ userId: principal.id });
  }

  @Patch('profile')
  @ApiOperation({ operationId: 'updateProfile' })
  @ApiOkResponse({ type: UserProfileResponseDto })
  updateProfile(@CurrentUser() principal: AuthPrincipal, @Body() dto: UpdateProfileDto) {
    return this.auth.updateNickname({ userId: principal.id, dto });
  }

  @Put('email')
  @ApiOperation({ operationId: 'updateEmail' })
  @ApiOkResponse({ type: UserProfileResponseDto })
  updateEmail(@CurrentUser() principal: AuthPrincipal, @Body() dto: UpdateEmailDto) {
    return this.auth.updateEmail({ userId: principal.id, dto });
  }

  @Put('password')
  @ApiOperation({ operationId: 'updatePassword' })
  @ApiOkResponse({ type: PasswordChangedResponseDto })
  updatePassword(@CurrentUser() principal: AuthPrincipal, @Body() dto: UpdatePasswordDto) {
    return this.auth.updatePassword({ userId: principal.id, dto });
  }

  @Put('preferences')
  @ApiOperation({ operationId: 'updatePreferences' })
  @ApiOkResponse({ type: UserProfileResponseDto })
  updatePreferences(@CurrentUser() principal: AuthPrincipal, @Body() dto: UpdatePreferencesDto) {
    return this.auth.updatePreferences({ userId: principal.id, dto });
  }

  @Post('wechat/bind')
  @HttpCode(200)
  @ApiOperation({ operationId: 'bindWechat' })
  @ApiOkResponse({ type: UserProfileResponseDto })
  bindWechat(@CurrentUser() principal: AuthPrincipal, @Body() dto: WechatBindDto) {
    return this.auth.bindWechat({ userId: principal.id, dto });
  }

  @Delete('wechat/bind')
  @ApiOperation({ operationId: 'unbindWechat' })
  @ApiOkResponse({ type: UserProfileResponseDto })
  unbindWechat(@CurrentUser() principal: AuthPrincipal) {
    return this.auth.unbindWechat({ userId: principal.id });
  }
}

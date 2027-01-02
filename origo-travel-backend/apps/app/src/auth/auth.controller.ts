import { Body, Controller, Get, Headers, HttpCode, Ip, Patch, Post, Put } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthPrincipal, CurrentUser, Public } from '@travel/middleground';
import {
  EmailLoginDto,
  ForgotPasswordDto,
  LoginDto,
  RegisterDto,
  UpdateEmailDto,
  UpdatePasswordDto,
  UpdatePreferencesDto,
  UpdateProfileDto,
  WechatBindDto,
  WechatLoginDto,
  WechatResetPasswordDto,
  WechatUnbindDto,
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
  register(
    @Body() dto: RegisterDto,
    @Ip() ip: string,
    @Headers('x-device-id') headerDeviceId?: string,
    @Headers('x-device-fingerprint') fpHeader?: string,
  ) {
    return this.auth.register({ dto, ip, deviceId: headerDeviceId, deviceFingerprint: fpHeader });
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

  @Public()
  @Post('email-login')
  @HttpCode(200)
  @ApiOperation({ operationId: 'emailLogin' })
  @ApiOkResponse({ type: AuthSessionResponseDto })
  emailLogin(@Body() dto: EmailLoginDto, @Ip() ip: string) {
    return this.auth.emailLogin({ dto, ip });
  }

  @Public()
  @Post('wechat/login')
  @HttpCode(200)
  @ApiOperation({ operationId: 'wechatLogin' })
  @ApiOkResponse({ type: AuthSessionResponseDto })
  wechatLogin(@Body() dto: WechatLoginDto) {
    return this.auth.wechatLogin({ dto });
  }

  @Public()
  @Post('wechat/reset-password')
  @HttpCode(200)
  @ApiOperation({ operationId: 'wechatResetPassword' })
  @ApiOkResponse({ type: AuthSessionResponseDto })
  wechatResetPassword(@Body() dto: WechatResetPasswordDto) {
    return this.auth.wechatResetPassword({ dto });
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

  @Post('wechat/unbind')
  @HttpCode(200)
  @ApiOperation({ operationId: 'unbindWechat' })
  @ApiOkResponse({ type: UserProfileResponseDto })
  unbindWechat(@CurrentUser() principal: AuthPrincipal, @Body() dto: WechatUnbindDto) {
    return this.auth.unbindWechat({ userId: principal.id, dto });
  }
}

import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { InjectRepository } from '@nestjs/typeorm';
import { AccountStatus, CodedError, ErrorCode } from '@travel/core';
import {
  AppGuest,
  AppGuestStatus,
  AuthedRequest,
  IS_PUBLIC_KEY,
  TokenAudience,
  UserJwtGuard,
} from '@travel/middleground';
import { Repository } from 'typeorm';
import { AppUser } from '@travel/middleground';

/** JWT check plus account/guest status, so disabling a user or guest takes effect immediately. */
@Injectable()
export class ActiveUserGuard implements CanActivate {
  private readonly jwtGuard: UserJwtGuard;

  constructor(
    private readonly reflector: Reflector,
    @InjectRepository(AppUser) private readonly users: Repository<AppUser>,
    @InjectRepository(AppGuest) private readonly guests: Repository<AppGuest>,
  ) {
    this.jwtGuard = new UserJwtGuard(reflector);
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    this.jwtGuard.canActivate(context);
    const request = context.switchToHttp().getRequest<AuthedRequest>();
    // @Public() 路由不能被失效旧 cookie/token 拦死，登录/注册成功后会覆盖。
    if (isPublic) {
      return true;
    }
    const { principal } = request;
    if (!principal) {
      return true; // @Public route
    }
    if (principal.principalType === 'guest' && principal.aud === TokenAudience.user) {
      const guest = await this.guests.findOneBy({ id: principal.id });
      if (
        !guest ||
        guest.status !== AppGuestStatus.active ||
        guest.bound_user_id ||
        guest.expires_at.getTime() <= Date.now()
      ) {
        throw new CodedError({ code: ErrorCode.AUTH_GUEST_INVALID });
      }
      request.guest = guest;
      request.principal = {
        id: '',
        guestId: guest.id,
        aud: TokenAudience.user,
        principalType: 'guest',
      };
      return true;
    }
    const user = await this.users.findOne({
      where: { id: principal.id },
      select: { id: true, status: true, token_version: true },
    });
    if (!user) {
      throw new CodedError({ code: ErrorCode.COMMON_UNAUTHORIZED });
    }
    if (user.status === AccountStatus.disabled) {
      throw new CodedError({ code: ErrorCode.AUTH_USER_DISABLED });
    }
    if (user.token_version !== (principal.tv ?? 0)) {
      throw new CodedError({ code: ErrorCode.COMMON_UNAUTHORIZED });
    }
    return true;
  }
}

import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { InjectRepository } from '@nestjs/typeorm';
import { AccountStatus, CodedError, ErrorCode } from '@travel/core';
import { AppUser, AuthedRequest, IS_PUBLIC_KEY, UserJwtGuard } from '@travel/middleground';
import { Repository } from 'typeorm';

/** JWT check plus account status, so disabling a user takes effect immediately. */
@Injectable()
export class ActiveUserGuard implements CanActivate {
  private readonly jwtGuard: UserJwtGuard;

  constructor(
    private readonly reflector: Reflector,
    @InjectRepository(AppUser) private readonly users: Repository<AppUser>,
  ) {
    this.jwtGuard = new UserJwtGuard(reflector);
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    this.jwtGuard.canActivate(context);
    // @Public() 路由不能被失效旧 cookie 拦死，登录/注册成功后会覆盖 cookie。
    if (isPublic) {
      return true;
    }
    const { principal } = context.switchToHttp().getRequest<AuthedRequest>();
    if (!principal) {
      return true; // @Public route
    }
    const user = await this.users.findOne({
      where: { id: principal.id },
      select: { id: true, status: true, tokenVersion: true },
    });
    if (!user) {
      throw new CodedError({ code: ErrorCode.COMMON_UNAUTHORIZED });
    }
    if (user.status === AccountStatus.disabled) {
      throw new CodedError({ code: ErrorCode.AUTH_USER_DISABLED });
    }
    if (user.tokenVersion !== (principal.tv ?? 0)) {
      throw new CodedError({ code: ErrorCode.COMMON_UNAUTHORIZED });
    }
    return true;
  }
}

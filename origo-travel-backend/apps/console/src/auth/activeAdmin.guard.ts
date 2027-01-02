import { CanActivate, ExecutionContext, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { InjectRepository } from '@nestjs/typeorm';
import { AccountStatus, CodedError, ConsoleRole, ErrorCode } from '@travel/core';
import { AuthedRequest, ConsoleJwtGuard, ConsoleUser, IS_PUBLIC_KEY } from '@travel/middleground';
import { Repository } from 'typeorm';

export const CONSOLE_ROLES_KEY = 'console:roles';
/** Restrict a console endpoint to the given roles; defaults to any active console role. */
export const Roles = (...roles: ConsoleRole[]) => SetMetadata(CONSOLE_ROLES_KEY, roles);

@Injectable()
export class ActiveAdminGuard implements CanActivate {
  private readonly jwtGuard: ConsoleJwtGuard;

  constructor(
    private readonly reflector: Reflector,
    @InjectRepository(ConsoleUser) private readonly admins: Repository<ConsoleUser>,
  ) {
    this.jwtGuard = new ConsoleJwtGuard(reflector);
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    this.jwtGuard.canActivate(context);
    // @Public() 路由（如 login / forgot-password / 发验证码）不能被失效旧 cookie 拦死：
    // jwtGuard 已 best-effort 解析 principal，登录成功后会下发新 cookie 覆盖旧值。
    if (isPublic) {
      return true;
    }
    const { principal } = context.switchToHttp().getRequest<AuthedRequest>();
    if (!principal) {
      return true; // @Public route
    }
    const admin = await this.admins.findOneBy({ id: principal.id });
    if (!admin || admin.status !== AccountStatus.active) {
      throw new CodedError({ code: ErrorCode.COMMON_UNAUTHORIZED });
    }
    if (admin.token_version !== (principal.tv ?? 0)) {
      throw new CodedError({ code: ErrorCode.COMMON_UNAUTHORIZED });
    }
    const required = this.reflector.getAllAndOverride<ConsoleRole[] | undefined>(
      CONSOLE_ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (required?.length && !required.includes(admin.role)) {
      throw new CodedError({ code: ErrorCode.COMMON_FORBIDDEN });
    }
    return true;
  }
}

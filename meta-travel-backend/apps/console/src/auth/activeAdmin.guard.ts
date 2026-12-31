import { CanActivate, ExecutionContext, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { InjectRepository } from '@nestjs/typeorm';
import { AccountStatus, CodedError, ConsoleRole, ErrorCode } from '@travel/core';
import { AuthedRequest, ConsoleJwtGuard, ConsoleUser } from '@travel/middleground';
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
    this.jwtGuard.canActivate(context);
    const { principal } = context.switchToHttp().getRequest<AuthedRequest>();
    if (!principal) {
      return true; // @Public route
    }
    const admin = await this.admins.findOneBy({ id: principal.id });
    if (!admin || admin.status !== AccountStatus.active) {
      throw new CodedError({ code: ErrorCode.COMMON_UNAUTHORIZED });
    }
    const required = this.reflector.getAllAndOverride<ConsoleRole[] | undefined>(CONSOLE_ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (required?.length && !required.includes(admin.role)) {
      throw new CodedError({ code: ErrorCode.COMMON_FORBIDDEN });
    }
    return true;
  }
}

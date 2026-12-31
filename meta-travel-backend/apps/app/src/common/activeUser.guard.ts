import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { InjectRepository } from '@nestjs/typeorm';
import { AccountStatus, CodedError, ErrorCode } from '@travel/core';
import { AppUser, AuthedRequest, UserJwtGuard } from '@travel/middleground';
import { Repository } from 'typeorm';

/** JWT check plus account status, so disabling a user takes effect immediately. */
@Injectable()
export class ActiveUserGuard implements CanActivate {
  private readonly jwtGuard: UserJwtGuard;

  constructor(
    reflector: Reflector,
    @InjectRepository(AppUser) private readonly users: Repository<AppUser>,
  ) {
    this.jwtGuard = new UserJwtGuard(reflector);
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    this.jwtGuard.canActivate(context);
    const { principal } = context.switchToHttp().getRequest<AuthedRequest>();
    if (!principal) {
      return true; // @Public route
    }
    const user = await this.users.findOne({
      where: { id: principal.id },
      select: { id: true, status: true },
    });
    if (!user) {
      throw new CodedError({ code: ErrorCode.COMMON_UNAUTHORIZED });
    }
    if (user.status === AccountStatus.disabled) {
      throw new CodedError({ code: ErrorCode.AUTH_USER_DISABLED });
    }
    return true;
  }
}

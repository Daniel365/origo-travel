import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { InjectRepository } from '@nestjs/typeorm';
import { AccountStatus, CodedError, ErrorCode } from '@travel/core';
import { AuthedRequest, ConsoleJwtGuard, ConsoleUser } from '@travel/middleground';
import { Repository } from 'typeorm';

@Injectable()
export class ActiveAdminGuard implements CanActivate {
  private readonly jwtGuard: ConsoleJwtGuard;

  constructor(
    reflector: Reflector,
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
    const active = await this.admins.existsBy({ id: principal.id, status: AccountStatus.active });
    if (!active) {
      throw new CodedError({ code: ErrorCode.COMMON_UNAUTHORIZED });
    }
    return true;
  }
}

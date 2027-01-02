import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { CodedError, ErrorCode } from '@travel/core';
import { AppAccessService } from './appAccess.service';
import { AuthedRequest } from './jwtAuth.guard';
import { REQUIRE_PERMISSION_KEY } from './requirePermission.decorator';

@Injectable()
export class AppPermissionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly access: AppAccessService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const required = this.reflector.getAllAndOverride<string | undefined>(REQUIRE_PERMISSION_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!required) return true;

    const req = context.switchToHttp().getRequest<AuthedRequest>();
    const principal = req.principal;
    if (!principal) {
      throw new CodedError({ code: ErrorCode.APP_PERMISSION_DENIED });
    }
    const perms = await this.access.permissionsForPrincipal({
      id: principal.id,
      principalType: principal.principalType,
      guestId: principal.guestId,
    });
    if (!perms.includes(required)) {
      throw new CodedError({ code: ErrorCode.APP_PERMISSION_DENIED });
    }
    return true;
  }
}

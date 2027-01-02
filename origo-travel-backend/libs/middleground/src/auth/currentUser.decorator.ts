import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { CodedError, ErrorCode } from '@travel/core';
import type { AppGuest } from '../entities/appGuest.entity';
import { AuthedRequest, AuthPrincipal } from './jwtAuth.guard';

export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthPrincipal => {
    const request = context.switchToHttp().getRequest<AuthedRequest>();
    if (!request.principal) {
      throw new CodedError({ code: ErrorCode.COMMON_UNAUTHORIZED });
    }
    return request.principal;
  },
);

/** Same principal lookup for @Public() endpoints: returns undefined for anonymous callers. */
export const OptionalCurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthPrincipal | undefined => {
    const request = context.switchToHttp().getRequest<AuthedRequest>();
    return request.principal;
  },
);

/** 读取经守卫验证后的当前访客实体（须配合 @AllowGuest() 或 @Public() 路由使用）。 */
export const CurrentGuest = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AppGuest | null => {
    const request = context.switchToHttp().getRequest<AuthedRequest>();
    return request.guest ?? null;
  },
);

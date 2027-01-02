import { CanActivate, ExecutionContext, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { CodedError, ConsoleRole, ErrorCode } from '@travel/core';
import { FastifyRequest } from 'fastify';
import type { AppGuest } from '../entities/appGuest.entity';

export enum TokenAudience {
  user = 'user',
  console = 'console',
}

export interface AuthPrincipal {
  id: string;
  aud: TokenAudience;
  role?: string;
  tv?: number;
  principalType?: 'user' | 'guest';
  guestId?: string;
}

export interface AuthedRequest extends FastifyRequest {
  principal?: AuthPrincipal;
  guest?: AppGuest;
}

export const IS_PUBLIC_KEY = 'tc:isPublic';
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
export const ALLOW_GUEST_KEY = 'tc:allowGuest';
/** 显式允许访客 token 访问的受保护路由；未标此注解的非 Public 路由一律拒绝访客。 */
export const AllowGuest = () => SetMetadata(ALLOW_GUEST_KEY, true);

interface AudienceConfig {
  cookie: string;
  secretEnv: string;
  expiresEnv: string;
  defaultExpires: string;
}

export const AUDIENCE_CONFIG: Record<TokenAudience, AudienceConfig> = {
  [TokenAudience.user]: {
    cookie: 'tc_token',
    secretEnv: 'JWT_SECRET',
    expiresEnv: 'JWT_EXPIRES_IN',
    defaultExpires: '7d',
  },
  [TokenAudience.console]: {
    cookie: 'tc_console_token',
    secretEnv: 'CONSOLE_JWT_SECRET',
    expiresEnv: 'CONSOLE_JWT_EXPIRES_IN',
    defaultExpires: '1d',
  },
};

interface TokenClaims {
  sub: string;
  aud: string;
  role?: string;
  tv?: number;
  pt?: 'user' | 'guest';
}

/** Signs/verifies JWTs for one audience; secrets differ per audience and `aud` is enforced. */
export class TokenService {
  private readonly jwt = new JwtService();

  constructor(readonly audience: TokenAudience) {}

  secret(): string {
    return process.env[AUDIENCE_CONFIG[this.audience].secretEnv] || '';
  }

  expiresSeconds(): number {
    const config = AUDIENCE_CONFIG[this.audience];
    const raw = process.env[config.expiresEnv] || config.defaultExpires;
    const match = /^(\d+)([smhd]?)$/.exec(raw);
    if (!match) {
      return 86400;
    }
    const units: Record<string, number> = { '': 1, s: 1, m: 60, h: 3600, d: 86400 };
    return Number(match[1]) * units[match[2]];
  }

  sign({
    id,
    role,
    tv,
    guest,
    expiresInSeconds,
  }: {
    id: string;
    role?: string;
    tv?: number;
    guest?: boolean;
    expiresInSeconds?: number;
  }): string {
    const claims: TokenClaims = { sub: id, aud: this.audience };
    if (role) {
      claims.role = role;
    }
    if (tv !== undefined) {
      claims.tv = tv;
    }
    if (guest) {
      claims.pt = 'guest';
    }
    return this.jwt.sign(claims, {
      secret: this.secret(),
      expiresIn: expiresInSeconds ?? this.expiresSeconds(),
    });
  }

  verify({ token }: { token: string }): AuthPrincipal {
    let claims: TokenClaims;
    try {
      claims = this.jwt.verify<TokenClaims>(token, {
        secret: this.secret(),
        audience: this.audience,
      });
    } catch (err) {
      if (err instanceof Error && err.name === 'TokenExpiredError') {
        throw new CodedError({ code: ErrorCode.AUTH_TOKEN_EXPIRED });
      }
      throw new CodedError({ code: ErrorCode.COMMON_UNAUTHORIZED });
    }
    return {
      id: claims.sub,
      aud: this.audience,
      role: claims.role,
      tv: claims.tv,
      principalType: claims.pt === 'guest' ? 'guest' : 'user',
    };
  }
}

export abstract class BaseJwtGuard implements CanActivate {
  protected abstract readonly audience: TokenAudience;

  constructor(protected readonly reflector: Reflector) {}

  tokens(): TokenService {
    return new TokenService(this.audience);
  }

  extract({ request }: { request: FastifyRequest }): string | null {
    const header = request.headers.authorization;
    if (header && header.startsWith('Bearer ')) {
      return header.slice(7).trim();
    }
    const cookies = request.cookies || {};
    const value = cookies[AUDIENCE_CONFIG[this.audience].cookie];
    if (value) {
      return value;
    }
    return null;
  }

  authorize({ principal }: { principal: AuthPrincipal }): boolean {
    return principal.aud === this.audience;
  }

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    const allowGuest = this.reflector.getAllAndOverride<boolean>(ALLOW_GUEST_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    const request = context.switchToHttp().getRequest<AuthedRequest>();
    const token = this.extract({ request });
    if (isPublic) {
      // @Public() endpoints may still want the caller identity (e.g. bind_email send-code);
      // accept a valid token of this audience best-effort without rejecting anonymous callers.
      if (token) {
        try {
          const principal = this.tokens().verify({ token });
          if (this.authorize({ principal })) {
            if (principal.principalType === 'guest') {
              request.principal = {
                id: '',
                aud: principal.aud,
                principalType: 'guest',
                guestId: principal.id,
              };
            } else {
              request.principal = principal;
            }
          }
        } catch {
          // Ignore invalid/expired tokens on public endpoints.
        }
      }
      return true;
    }
    if (!token) {
      throw new CodedError({ code: ErrorCode.COMMON_UNAUTHORIZED });
    }
    const principal = this.tokens().verify({ token });
    if (!this.authorize({ principal })) {
      throw new CodedError({ code: ErrorCode.COMMON_FORBIDDEN });
    }
    if (principal.principalType === 'guest' && !allowGuest) {
      throw new CodedError({ code: ErrorCode.AUTH_GUEST_NOT_ALLOWED });
    }
    request.principal = principal;
    return true;
  }
}

@Injectable()
export class UserJwtGuard extends BaseJwtGuard {
  protected readonly audience = TokenAudience.user;
}

@Injectable()
export class ConsoleJwtGuard extends BaseJwtGuard {
  protected readonly audience = TokenAudience.console;

  authorize({ principal }: { principal: AuthPrincipal }): boolean {
    const allowed: string[] = [ConsoleRole.admin, ConsoleRole.operator];
    return principal.aud === this.audience && !!principal.role && allowed.includes(principal.role);
  }
}

import { Injectable } from '@nestjs/common';
import { FastifyReply } from 'fastify';
import { AUDIENCE_CONFIG, TokenAudience, TokenService } from './jwtAuth.guard';

@Injectable()
export class AuthCookieService {
  secure(): boolean {
    return process.env.NODE_ENV === 'production';
  }

  set({
    reply,
    audience,
    token,
  }: {
    reply: FastifyReply;
    audience: TokenAudience;
    token: string;
  }): void {
    void reply.setCookie(AUDIENCE_CONFIG[audience].cookie, token, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      secure: this.secure(),
      maxAge: new TokenService(audience).expiresSeconds(),
    });
  }

  clear({ reply, audience }: { reply: FastifyReply; audience: TokenAudience }): void {
    void reply.clearCookie(AUDIENCE_CONFIG[audience].cookie, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      secure: this.secure(),
    });
  }
}

import { Injectable, Logger } from '@nestjs/common';
import { CodedError, ErrorCode } from '@travel/core';

/** 可选人机验证（Cloudflare Turnstile 兼容）：未配置 CAPTCHA_SECRET_KEY 时完全跳过，不影响本地开发。 */
@Injectable()
export class CaptchaService {
  private readonly logger = new Logger(CaptchaService.name);

  async verify({ token, ip }: { token?: string | null; ip?: string }): Promise<void> {
    const secret = (process.env.CAPTCHA_SECRET_KEY || '').trim();
    if (!secret) return;
    if (!token || !token.trim()) {
      throw new CodedError({ code: ErrorCode.COMMON_FORBIDDEN });
    }
    try {
      const body = new URLSearchParams({ secret, response: token.trim() });
      if (ip) body.set('remoteip', ip);
      const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: body.toString(),
        signal: AbortSignal.timeout(5000),
      });
      const data = (await res.json()) as { success?: boolean };
      if (!data.success) {
        throw new CodedError({ code: ErrorCode.COMMON_FORBIDDEN });
      }
    } catch (err) {
      if (err instanceof CodedError) throw err;
      this.logger.warn(`captcha verify error: ${(err as Error).message}`);
      throw new CodedError({ code: ErrorCode.COMMON_FORBIDDEN });
    }
  }
}

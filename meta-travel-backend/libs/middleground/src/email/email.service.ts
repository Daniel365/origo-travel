import { randomInt } from 'crypto';
import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { CodedError, ErrorCode } from '@travel/core';
import { AttemptLimiter } from '../auth/attemptLimiter';
import { EmailCaptcha, EmailVerificationType } from '../entities/emailCaptcha.entity';
import {
  buildEmailConfigFromDb,
  EmailProvider,
  isLocalEmailMode,
  SYSTEM_CONFIG_KEYS,
} from '../systemConfig/emailConfig';
import { SystemConfigService } from '../systemConfig/systemConfig.service';
import { buildEmailTemplate } from './emailTemplate';
import nodemailer from 'nodemailer';
import { Repository } from 'typeorm';

export interface SendCodeResult {
  sent: boolean;
  expiresIn: number;
  localMode: boolean;
  /** Only present outside production so developers can finish the flow without SMTP. */
  devCode?: string;
}

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);

  constructor(
    @InjectRepository(EmailCaptcha) private readonly captchas: Repository<EmailCaptcha>,
    private readonly configs: SystemConfigService,
    private readonly limiter: AttemptLimiter,
  ) {}

  private async settings(): Promise<{
    codeLength: number;
    codeTtlSeconds: number;
    sendIntervalSeconds: number;
    maxSendsPerHour: number;
    maxVerifyAttempts: number;
  }> {
    const stored = await this.configs.getConfig<Record<string, unknown>>({
      key: SYSTEM_CONFIG_KEYS.emailVerification,
    });
    const num = (value: unknown, fallback: number, min: number, max: number): number => {
      const parsed = Number(value);
      return Number.isFinite(parsed)
        ? Math.min(max, Math.max(min, Math.trunc(parsed)))
        : fallback;
    };
    return {
      codeLength: num(stored?.codeLength, 6, 4, 8),
      codeTtlSeconds: num(stored?.codeTtlSeconds, 300, 30, 3600),
      sendIntervalSeconds: num(stored?.sendIntervalSeconds, 60, 10, 3600),
      maxSendsPerHour: num(stored?.maxSendsPerHour, 10, 1, 100),
      maxVerifyAttempts: num(stored?.maxVerifyAttempts, 5, 1, 50),
    };
  }

  async isLocalMode(): Promise<boolean> {
    const stored = await this.configs.getConfig({ key: SYSTEM_CONFIG_KEYS.emailConfig });
    return isLocalEmailMode({
      config: buildEmailConfigFromDb({ stored }),
      nodeEnv: process.env.NODE_ENV || 'development',
    });
  }

  async sendCode({
    email,
    type,
    ip,
  }: {
    email: string;
    type: EmailVerificationType;
    ip: string;
  }): Promise<SendCodeResult> {
    const normalized = email.trim().toLowerCase();
    const settings = await this.settings();
    await this.limiter.hit({
      key: `email-code:${ip}:${normalized}:${type}`,
      limit: settings.maxSendsPerHour,
      windowSeconds: 3600,
    });
    const since = new Date(Date.now() - settings.sendIntervalSeconds * 1000);
    const recent = await this.captchas
      .createQueryBuilder('e')
      .where('e.email = :email AND e.type = :type AND e.createdAt >= :since', {
        email: normalized,
        type,
        since,
      })
      .getOne();
    if (recent) {
      throw new CodedError({ code: ErrorCode.EMAIL_CODE_SEND_TOO_FREQUENT });
    }

    const stored = await this.configs.getConfig({ key: SYSTEM_CONFIG_KEYS.emailConfig });
    const config = buildEmailConfigFromDb({ stored });
    const localMode = isLocalEmailMode({ config, nodeEnv: process.env.NODE_ENV || 'development' });
    if (!localMode && config.provider !== EmailProvider.smtp) {
      throw new CodedError({ code: ErrorCode.EMAIL_NOT_CONFIGURED });
    }
    if (!localMode && (!config.smtp_host || !config.smtp_user || !config.smtp_pass)) {
      throw new CodedError({ code: ErrorCode.EMAIL_NOT_CONFIGURED });
    }

    const code = randomInt(0, 10 ** settings.codeLength)
      .toString()
      .padStart(settings.codeLength, '0');
    const expiresAt = new Date(Date.now() + settings.codeTtlSeconds * 1000);
    await this.captchas.save(
      this.captchas.create({
        email: normalized,
        code,
        type,
        isUsed: false,
        expiresAt,
        expiresTimestamp: String(expiresAt.getTime()),
      }),
    );

    const template = buildEmailTemplate({ type, code, fromName: config.from_name });
    if (localMode) {
      this.logger.warn(`[email:local] type=${type} email=${normalized} code=${code}`);
    } else {
      try {
        const transporter = nodemailer.createTransport({
          host: config.smtp_host,
          port: config.smtp_port,
          secure: config.smtp_secure,
          auth: { user: config.smtp_user, pass: config.smtp_pass },
          connectionTimeout: 10_000,
        });
        await transporter.sendMail({
          from: { name: config.from_name, address: config.smtp_user },
          to: normalized,
          subject: template.subject,
          text: template.text,
          html: template.html,
        });
      } catch (err) {
        this.logger.warn(
          `smtp send failed: ${err instanceof Error ? err.name : 'unknown error'}`,
        );
        throw new CodedError({ code: ErrorCode.EMAIL_CODE_SEND_FAILED });
      }
    }
    return {
      sent: true,
      expiresIn: settings.codeTtlSeconds,
      localMode,
      ...(process.env.NODE_ENV === 'production' ? {} : { devCode: code }),
    };
  }

  /** Single-use atomic verification; consumes the code even on a mismatched expiry. */
  async verifyCode({
    email,
    code,
    type,
  }: {
    email: string;
    code: string;
    type: EmailVerificationType;
  }): Promise<void> {
    const normalized = email.trim().toLowerCase();
    const settings = await this.settings();
    const row = await this.captchas.findOne({
      where: { email: normalized, code, type, isUsed: false },
      order: { createdAt: 'DESC' },
    });
    if (!row || Number(row.expiresTimestamp) < Date.now()) {
      throw new CodedError({ code: ErrorCode.EMAIL_CODE_INVALID_OR_EXPIRED });
    }
    const attemptKey = `email-verify:${row.id}`;
    await this.limiter.hit({
      key: attemptKey,
      limit: settings.maxVerifyAttempts,
      windowSeconds: 900,
    });
    const result = await this.captchas.update(
      { id: row.id, isUsed: false },
      { isUsed: true },
    );
    if (result.affected !== 1) {
      throw new CodedError({ code: ErrorCode.EMAIL_CODE_INVALID_OR_EXPIRED });
    }
    await this.limiter.reset({ key: attemptKey });
  }

  /** Feature switch for a verification type; defaults to enabled when config is missing. */
  async isVerificationEnabled({
    type,
  }: {
    type: EmailVerificationType;
  }): Promise<boolean> {
    const stored = await this.configs.getConfig<Record<string, unknown>>({
      key: SYSTEM_CONFIG_KEYS.emailVerification,
    });
    if (!stored || typeof stored[type] !== 'boolean') {
      // Only register/reset_password/bind_email are wired; login-by-code is reserved.
      return type !== EmailVerificationType.login;
    }
    return stored[type] as boolean;
  }
}

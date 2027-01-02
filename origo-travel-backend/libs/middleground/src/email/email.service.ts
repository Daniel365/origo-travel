import { randomInt } from 'crypto';
import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { CodedError, ErrorCode } from '@travel/core';
import { AttemptLimiter } from '../auth/attemptLimiter';
import { EmailCaptcha, EmailVerificationType } from '../entities/emailCaptcha.entity';
import {
  buildEmailConfigFromDb,
  type EmailConfig,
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
  expires_in: number;
  local_mode: boolean;
  /** Only present outside production so developers can finish the flow without SMTP. */
  devCode?: string;
}

export interface SendTestEmailResult {
  ok: boolean;
  local_mode: boolean;
  message: string;
  email: string;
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

  /**
   * Admin SMTP connectivity probe: never writes EmailCaptcha rows and never consumes
   * verification rate limits. Tests the draft config so unsaved edits can be verified first.
   */
  async sendTestEmail({
    email,
    draftConfig,
  }: {
    email: string;
    draftConfig?: Record<string, unknown>;
  }): Promise<SendTestEmailResult> {
    const normalized = email.trim().toLowerCase();
    const storedRaw =
      (await this.configs.getConfig<Record<string, unknown>>({
        key: SYSTEM_CONFIG_KEYS.emailConfig,
      })) ?? {};
    const draft = draftConfig && typeof draftConfig === 'object' ? draftConfig : undefined;
    const typedPass = draft && typeof draft.smtp_pass === 'string' ? draft.smtp_pass : '';
    const mergedRaw: Record<string, unknown> = {
      ...(draft ? { ...storedRaw, ...draft } : storedRaw),
      smtp_pass:
        typedPass && typedPass !== '******'
          ? typedPass
          : storedRaw.smtp_pass ?? '',
    };
    const config: EmailConfig = buildEmailConfigFromDb({ stored: mergedRaw });

    if (config.provider !== EmailProvider.smtp) {
      this.logger.warn(
        `[email:test:local] to=${normalized} from=${config.from_name} provider=${config.provider}（本地模式未真实外发）`,
      );
      return {
        ok: true,
        local_mode: true,
        message: '当前为本地模式（provider=local）：未真实外发邮件，测试内容已写入后端日志',
        email: normalized,
      };
    }

    if (!config.smtp_host || !config.smtp_user) {
      return {
        ok: false,
        local_mode: false,
        message: 'SMTP 配置不完整：请填写 SMTP 主机与 SMTP 账号后再测试',
        email: normalized,
      };
    }

    const startedAt = Date.now();
    try {
      const transporter = nodemailer.createTransport({
        host: config.smtp_host,
        port: config.smtp_port,
        secure: config.smtp_secure,
        auth: { user: config.smtp_user, pass: config.smtp_pass },
        connectionTimeout: 10_000,
        socketTimeout: 15_000,
      });
      const nowText = new Date().toISOString();
      await transporter.sendMail({
        from: { name: config.from_name, address: config.smtp_user },
        to: normalized,
        subject: `【${config.from_name}】SMTP 发信配置测试`,
        text: `这是一封来自沅弈游管理后台的测试邮件。\n发件通道：SMTP ${config.smtp_host}:${config.smtp_port}\n触发时间：${nowText}\n收到此邮件说明当前 SMTP 配置可正常发信。`,
        html: `<div style="font-family:sans-serif;line-height:1.7"><h3>SMTP 发信配置测试</h3><p>这是一封来自沅弈游管理后台的测试邮件。</p><ul><li>发件通道：SMTP ${config.smtp_host}:${config.smtp_port}</li><li>发件账号：${config.smtp_user}</li><li>触发时间：${nowText}</li></ul><p>收到此邮件说明当前 SMTP 配置可正常发信。</p></div>`,
      });
      const latencyMs = Date.now() - startedAt;
      this.logger.log(
        `[email:test] smtp ok to=${normalized} host=${config.smtp_host}:${config.smtp_port} latency=${latencyMs}ms`,
      );
      return {
        ok: true,
        local_mode: false,
        message: `测试邮件已通过 SMTP 发送至 ${normalized}（耗时 ${latencyMs} ms）`,
        email: normalized,
      };
    } catch (err) {
      let detail = err instanceof Error ? err.message : String(err);
      if (config.smtp_pass) {
        detail = detail.split(config.smtp_pass).join('***');
      }
      detail = detail.slice(0, 300);
      this.logger.warn(`[email:test] smtp failed to=${normalized} err=${detail}`);
      return {
        ok: false,
        local_mode: false,
        message: `SMTP 发信失败：${detail}`,
        email: normalized,
      };
    }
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
      .where('e.email = :email AND e.type = :type AND e.created_at >= :since', {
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
        is_used: false,
        expires_at: expiresAt,
        expires_timestamp: String(expiresAt.getTime()),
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
      expires_in: settings.codeTtlSeconds,
      local_mode: localMode,
      ...(process.env.NODE_ENV === 'production' ? {} : { dev_code: code }),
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
      where: { email: normalized, code, type, is_used: false },
      order: { created_at: 'DESC' },
    });
    if (!row || Number(row.expires_timestamp) < Date.now()) {
      throw new CodedError({ code: ErrorCode.EMAIL_CODE_INVALID_OR_EXPIRED });
    }
    const attemptKey = `email-verify:${row.id}`;
    await this.limiter.hit({
      key: attemptKey,
      limit: settings.maxVerifyAttempts,
      windowSeconds: 900,
    });
    const result = await this.captchas.update(
      { id: row.id, is_used: false },
      { is_used: true },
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
      // login-by-code requires explicit switch opt-in; other flows default on.
      return type !== EmailVerificationType.login;
    }
    return stored[type] as boolean;
  }
}

import { Injectable, Logger, Optional } from '@nestjs/common';
import { CacheService } from '@travel/redis';

export type WechatTemplateStatus = 'sent' | 'failed' | 'skipped';

export interface WechatSendResult {
  status: WechatTemplateStatus;
  error?: string;
}

export interface WechatTemplateSendInput {
  /** 接收者 openid */
  touser: string;
  templateId: string;
  /** 小程序 page 或公众号 url，为空则不下发 */
  page?: string;
  /** 已按微信模板字段组装好的 data */
  data: Record<string, { value: string }>;
}

interface TokenPayload {
  access_token?: string;
  expires_in?: number;
  errcode?: number;
  errmsg?: string;
}

interface MessagePayload {
  errcode?: number;
  errmsg?: string;
}

type WechatMode = 'miniProgram' | 'officialAccount' | 'off';

interface TokenResult {
  ok: boolean;
  value?: string;
  error?: string;
}

interface PostResult {
  ok: boolean;
  tokenInvalid?: boolean;
  /** 可重试的瞬时错误：系统繁忙 -1 / 网络异常 / HTTP 429 / 5xx */
  retryable?: boolean;
  /** 43101：用户未订阅或已取消订阅，属于正常业务结果，不重试、不告警 */
  unsubscribed?: boolean;
  error?: string;
}

const WECHAT_API_BASE = 'https://api.weixin.qq.com';
const WECHAT_TIMEOUT_MS = 8000;
/** CacheService 会追加 tc: 前缀，最终 Redis 键为 tc:wechat:access_token */
const TOKEN_CACHE_KEY = 'wechat:access_token';
const TOKEN_REFRESH_AHEAD_SECONDS = 300;
const DEFAULT_TOKEN_TTL_SECONDS = 7200;
const TOKEN_INVALID_ERRCODES = [40001, 42001];
/** 微信系统繁忙：可退避重试（与 WxJava BaseWxMaServiceImpl 对齐） */
const SYSTEM_BUSY_ERRCODE = -1;
/** 用户未订阅 / 已取消订阅一次性订阅消息 */
const UNSUBSCRIBED_ERRCODE = 43101;
const MAX_TRANSIENT_RETRIES = 2;
const RETRY_BASE_MS = 1000;

/**
 * 微信模板消息 Provider（小程序订阅消息 / 公众号模板消息）。
 *
 * 平台限制：小程序一次性订阅消息需要用户在小程序内主动订阅授权后才能下发；模板字段类型
 * （thing / name / time 等）与字数上限必须与微信公众平台后台配置的模板匹配，否则微信会返回
 * errcode。本服务只如实返回 sent / failed / skipped，不伪造成功；任何环境变量缺失、模式为
 * off、无 openid、无模板 ID 都返回 skipped。
 */
@Injectable()
export class WechatTemplateService {
  private readonly logger = new Logger(WechatTemplateService.name);
  /** Redis 不可用时的进程内兜底缓存（单实例） */
  private readonly memoryToken: { value: string; expiresAt: number } = { value: '', expiresAt: 0 };
  /** 单飞：并发请求同时遇到 token 缺失时只打一次微信 token 接口 */
  private tokenInflight: Promise<TokenResult> | null = null;

  constructor(@Optional() private readonly cache?: CacheService) {}

  async send(input: WechatTemplateSendInput): Promise<WechatSendResult> {
    try {
      return await this.doSend(input);
    } catch (err) {
      return { status: 'failed', error: `wechat send exception: ${this.describeError(err)}` };
    }
  }

  private async doSend(input: WechatTemplateSendInput): Promise<WechatSendResult> {
    const mode = this.readMode();
    if (!mode.mode) {
      return { status: 'skipped', error: mode.error || 'invalid WECHAT_TEMPLATE_MODE' };
    }
    if (mode.mode === 'off') {
      return { status: 'skipped', error: 'WECHAT_TEMPLATE_MODE=off' };
    }
    const appId = (process.env.WECHAT_APP_ID || '').trim();
    const appSecret = (process.env.WECHAT_APP_SECRET || '').trim();
    if (!appId || !appSecret) {
      return { status: 'skipped', error: 'WECHAT_APP_ID/WECHAT_APP_SECRET not configured' };
    }
    const touser = (input.touser || '').trim();
    if (!touser) {
      return { status: 'skipped', error: 'missing openid' };
    }
    const templateId = (input.templateId || '').trim();
    if (!templateId) {
      return { status: 'skipped', error: 'missing template id' };
    }

    let token = await this.getAccessToken({ appId, appSecret, force: false });
    if (!token.ok || !token.value) {
      return { status: 'failed', error: token.error || 'failed to get access_token' };
    }
    let result = await this.postMessage({
      mode: mode.mode,
      accessToken: token.value,
      input: { ...input, touser, templateId },
    });
    if (!result.ok && result.tokenInvalid) {
      // token 过期或失效：清缓存后强制刷新，仅重试一次
      await this.invalidateToken();
      token = await this.getAccessToken({ appId, appSecret, force: true });
      if (!token.ok || !token.value) {
        return { status: 'failed', error: token.error || 'failed to refresh access_token' };
      }
      result = await this.postMessage({
        mode: mode.mode,
        accessToken: token.value,
        input: { ...input, touser, templateId },
      });
    }
    // 瞬时错误退避重试：1s、2s；tokenInvalid 已单独处理一次，不在此列
    for (
      let attempt = 0;
      attempt < MAX_TRANSIENT_RETRIES && !result.ok && result.retryable;
      attempt += 1
    ) {
      await this.sleep(RETRY_BASE_MS * 2 ** attempt);
      result = await this.postMessage({
        mode: mode.mode,
        accessToken: token.value,
        input: { ...input, touser, templateId },
      });
      if (!result.ok && result.tokenInvalid) {
        // 重试期间 token 恰好失效：最多再刷新一次，不进入退避循环
        await this.invalidateToken();
        const refreshed = await this.getAccessToken({ appId, appSecret, force: true });
        if (!refreshed.ok || !refreshed.value) {
          return { status: 'failed', error: refreshed.error || 'failed to refresh access_token' };
        }
        token = refreshed;
        result = await this.postMessage({
          mode: mode.mode,
          accessToken: token.value,
          input: { ...input, touser, templateId },
        });
      }
    }
    if (!result.ok) {
      if (result.unsubscribed) {
        return { status: 'skipped', error: result.error || 'wechat user unsubscribed' };
      }
      return {
        status: 'failed',
        error: result.error || 'wechat template send failed',
      };
    }
    return { status: 'sent' };
  }

  private readMode(): { mode: WechatMode | null; error?: string } {
    const raw = (process.env.WECHAT_TEMPLATE_MODE || 'miniProgram').trim();
    if (raw === 'miniProgram' || raw === 'officialAccount' || raw === 'off') {
      return { mode: raw };
    }
    return { mode: null, error: `unsupported WECHAT_TEMPLATE_MODE: ${raw}` };
  }

  private readMpState(): 'formal' | 'developer' | 'trial' {
    const raw = (process.env.WECHAT_MP_STATE || 'developer').trim();
    if (raw === 'formal' || raw === 'trial' || raw === 'developer') {
      return raw;
    }
    return 'developer';
  }

  private async getAccessToken({
    appId,
    appSecret,
    force,
  }: {
    appId: string;
    appSecret: string;
    force: boolean;
  }): Promise<TokenResult> {
    if (!force) {
      const cached = await this.readTokenCache();
      if (cached) {
        return { ok: true, value: cached };
      }
    }
    if (this.tokenInflight !== null) {
      return this.tokenInflight;
    }
    const inflight = this.fetchAndCacheToken({ appId, appSecret });
    this.tokenInflight = inflight;
    void inflight
      .catch(() => undefined)
      .then(() => {
        if (this.tokenInflight === inflight) {
          this.tokenInflight = null;
        }
      });
    return inflight;
  }

  private async fetchAndCacheToken({
    appId,
    appSecret,
  }: {
    appId: string;
    appSecret: string;
  }): Promise<TokenResult> {
    const url = new URL('/cgi-bin/token', WECHAT_API_BASE);
    url.searchParams.set('grant_type', 'client_credential');
    url.searchParams.set('appid', appId);
    url.searchParams.set('secret', appSecret);
    let response: Response;
    try {
      response = await fetch(url, {
        method: 'GET',
        signal: AbortSignal.timeout(WECHAT_TIMEOUT_MS),
      });
    } catch (err) {
      // 不记录 URL：其中带有 app secret
      return { ok: false, error: `token request failed: ${this.describeError(err)}` };
    }
    if (!response.ok) {
      return { ok: false, error: `token http ${response.status}` };
    }
    let payload: TokenPayload;
    try {
      payload = (await response.json()) as TokenPayload;
    } catch (err) {
      return { ok: false, error: `token response invalid: ${this.describeError(err)}` };
    }
    if (payload.errcode || !payload.access_token) {
      return {
        ok: false,
        error: `token errcode=${payload.errcode || 0} errmsg=${payload.errmsg || 'empty access_token'}`,
      };
    }
    let expiresIn = DEFAULT_TOKEN_TTL_SECONDS;
    if (typeof payload.expires_in === 'number' && payload.expires_in > 0) {
      expiresIn = payload.expires_in;
    }
    let ttl = expiresIn - TOKEN_REFRESH_AHEAD_SECONDS;
    if (ttl < 60) {
      ttl = 60;
    }
    await this.writeTokenCache(payload.access_token, ttl);
    return { ok: true, value: payload.access_token };
  }

  private async postMessage({
    mode,
    accessToken,
    input,
  }: {
    mode: WechatMode;
    accessToken: string;
    input: WechatTemplateSendInput;
  }): Promise<PostResult> {
    const isMiniProgram = mode === 'miniProgram';
    let path = '/cgi-bin/message/template/send';
    if (isMiniProgram) {
      path = '/cgi-bin/message/subscribe/send';
    }
    const url = new URL(path, WECHAT_API_BASE);
    url.searchParams.set('access_token', accessToken);

    const body: Record<string, unknown> = {
      touser: input.touser,
      template_id: input.templateId,
      data: input.data,
    };
    const page = (input.page || '').trim();
    if (isMiniProgram) {
      if (page) {
        body.page = page;
      }
      body.miniprogram_state = this.readMpState();
    } else if (page) {
      body.url = page;
    }

    let response: Response;
    try {
      response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(WECHAT_TIMEOUT_MS),
      });
    } catch (err) {
      return {
        ok: false,
        retryable: true,
        error: `wechat request failed: ${this.describeError(err)}`,
      };
    }
    if (!response.ok) {
      const retryable = response.status === 429 || response.status >= 500;
      return { ok: false, retryable, error: `wechat http ${response.status}` };
    }
    let payload: MessagePayload;
    try {
      payload = (await response.json()) as MessagePayload;
    } catch (err) {
      return { ok: false, error: `wechat response invalid: ${this.describeError(err)}` };
    }
    const errcode = payload.errcode ?? 0;
    if (errcode === 0) {
      return { ok: true };
    }
    const error = `wechat errcode=${errcode} errmsg=${payload.errmsg || ''}`;
    if (TOKEN_INVALID_ERRCODES.includes(errcode)) {
      return { ok: false, tokenInvalid: true, error };
    }
    if (errcode === UNSUBSCRIBED_ERRCODE) {
      this.logger.debug(`wechat template skipped (unsubscribed): ${error}`);
      return { ok: false, unsubscribed: true, error };
    }
    if (errcode === SYSTEM_BUSY_ERRCODE) {
      return { ok: false, retryable: true, error };
    }
    return { ok: false, error };
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => {
      const timer = setTimeout(resolve, ms);
      timer.unref?.();
    });
  }

  private async readTokenCache(): Promise<string | null> {
    if (this.cache) {
      try {
        const value = await this.cache.get({ key: TOKEN_CACHE_KEY });
        if (value) {
          return value;
        }
        return null;
      } catch (err) {
        this.logger.warn(`wechat token cache read failed: ${this.describeError(err)}`);
      }
    }
    if (this.memoryToken.value && Date.now() < this.memoryToken.expiresAt) {
      return this.memoryToken.value;
    }
    return null;
  }

  private async writeTokenCache(token: string, ttlSeconds: number): Promise<void> {
    this.memoryToken.value = token;
    this.memoryToken.expiresAt = Date.now() + ttlSeconds * 1000;
    if (!this.cache) {
      return;
    }
    try {
      await this.cache.set({ key: TOKEN_CACHE_KEY, value: token, ttl: ttlSeconds });
    } catch (err) {
      this.logger.warn(`wechat token cache write failed: ${this.describeError(err)}`);
    }
  }

  private async invalidateToken(): Promise<void> {
    this.memoryToken.value = '';
    this.memoryToken.expiresAt = 0;
    if (!this.cache) {
      return;
    }
    try {
      await this.cache.del({ key: TOKEN_CACHE_KEY });
    } catch (err) {
      this.logger.warn(`wechat token cache clear failed: ${this.describeError(err)}`);
    }
  }

  private describeError(err: unknown): string {
    if (err instanceof Error) {
      return `${err.name}: ${err.message}`;
    }
    return 'unknown error';
  }
}

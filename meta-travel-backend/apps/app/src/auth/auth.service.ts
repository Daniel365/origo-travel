import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { AccountStatus, CodedError, ErrorCode, Prefs, UserPlan } from '@travel/core';
import {
  AppUser,
  AttemptLimiter,
  EmailService,
  EmailVerificationType,
  PasswordService,
  resolveEffectivePlan,
  TokenAudience,
  TokenService,
} from '@travel/middleground';
import { QueryFailedError, Repository } from 'typeorm';
import { QuotaService } from '../trips/quota.service';
import {
  ForgotPasswordDto,
  LoginDto,
  RegisterDto,
  UpdateEmailDto,
  UpdatePasswordDto,
  UpdatePreferencesDto,
  UpdateProfileDto,
  WechatBindDto,
} from './auth.dto';

const PG_UNIQUE_VIOLATION = '23505';
const WECHAT_JSCODE2SESSION_URL = 'https://api.weixin.qq.com/sns/jscode2session';
const WECHAT_TIMEOUT_MS = 8000;

export interface UserProfile {
  id: string;
  email: string;
  nickname: string;
  plan: UserPlan;
  planCode: string | null;
  dailyGenerateLimit: number;
  generatedToday: number;
  prefs: Prefs | null;
  wechatBound: boolean;
  wechatNickname: string | null;
  phoneBound: boolean;
  memberUntil: string | null;
}

/** The app is cross-platform (mini programs have no cookie jar), so it uses bearer tokens. */
export interface AuthSession {
  token: string;
  user: UserProfile;
}

interface WechatSession {
  openid: string;
  unionid: string | null;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly tokens = new TokenService(TokenAudience.user);

  constructor(
    @InjectRepository(AppUser) private readonly users: Repository<AppUser>,
    private readonly passwords: PasswordService,
    private readonly quota: QuotaService,
    private readonly limiter: AttemptLimiter,
    private readonly email: EmailService,
  ) {}

  async register({ dto, ip }: { dto: RegisterDto; ip: string }): Promise<AuthSession> {
    await this.limiter.hit({ key: `register:${ip}`, limit: 20, windowSeconds: 3600 });
    const email = dto.email.trim().toLowerCase();
    if (await this.users.existsBy({ email })) {
      throw new CodedError({ code: ErrorCode.AUTH_EMAIL_EXISTS });
    }
    if (await this.email.isVerificationEnabled({ type: EmailVerificationType.register })) {
      if (!dto.code) {
        throw new CodedError({ code: ErrorCode.EMAIL_CODE_INVALID_OR_EXPIRED });
      }
      await this.email.verifyCode({ email, code: dto.code, type: EmailVerificationType.register });
    }
    const passwordHash = await this.passwords.hash({ plain: dto.password });
    const nickname = dto.nickname?.trim() || email.split('@')[0].slice(0, 32);
    try {
      const user = await this.users.save(this.users.create({ email, passwordHash, nickname }));
      return this.session({ user });
    } catch (err) {
      if (this.isUniqueViolation({ err })) {
        throw new CodedError({ code: ErrorCode.AUTH_EMAIL_EXISTS });
      }
      throw err;
    }
  }

  async forgotPassword({ dto }: { dto: ForgotPasswordDto }): Promise<{ changed: true }> {
    await this.limiter.hit({ key: `forgot:user:${dto.email}`, limit: 5, windowSeconds: 900 });
    const user = await this.users.findOneBy({ email: dto.email });
    if (!user) {
      throw new CodedError({ code: ErrorCode.EMAIL_CODE_INVALID_OR_EXPIRED });
    }
    await this.email.verifyCode({
      email: dto.email,
      code: dto.code,
      type: EmailVerificationType.reset_password,
    });
    const passwordHash = await this.passwords.hash({ plain: dto.newPassword });
    await this.users.manager.transaction(async (manager) => {
      await manager.update(AppUser, { id: user.id }, { passwordHash });
      await manager.increment(AppUser, { id: user.id }, 'tokenVersion', 1);
    });
    return { changed: true };
  }

  async login({ dto, ip }: { dto: LoginDto; ip: string }): Promise<AuthSession> {
    const email = dto.email.trim().toLowerCase();
    const key = `login:user:${ip}:${email}`;
    await this.limiter.hit({ key, limit: 10, windowSeconds: 900 });
    const user = await this.users.findOneBy({ email });
    const valid =
      user && (await this.passwords.verify({ plain: dto.password, hash: user.passwordHash }));
    if (!valid) {
      throw new CodedError({ code: ErrorCode.AUTH_INVALID_CREDENTIALS });
    }
    if (user.status === AccountStatus.disabled) {
      throw new CodedError({ code: ErrorCode.AUTH_USER_DISABLED });
    }
    await this.limiter.reset({ key });
    return this.session({ user });
  }

  async profile({ userId }: { userId: string }): Promise<UserProfile> {
    const user = await this.userOrFail({ userId });
    return this.toProfile({ user });
  }

  async updateNickname({
    userId,
    dto,
  }: {
    userId: string;
    dto: UpdateProfileDto;
  }): Promise<UserProfile> {
    await this.limiter.hit({ key: `profile:nickname:${userId}`, limit: 20, windowSeconds: 900 });
    const user = await this.userOrFail({ userId });
    user.nickname = dto.nickname;
    await this.users.update({ id: userId }, { nickname: dto.nickname });
    return this.toProfile({ user });
  }

  async updateEmail({
    userId,
    dto,
  }: {
    userId: string;
    dto: UpdateEmailDto;
  }): Promise<UserProfile> {
    await this.limiter.hit({ key: `profile:email:${userId}`, limit: 5, windowSeconds: 900 });
    const user = await this.userOrFail({ userId });
    const valid = await this.passwords.verify({
      plain: dto.currentPassword,
      hash: user.passwordHash,
    });
    if (!valid) {
      throw new CodedError({ code: ErrorCode.AUTH_CURRENT_PASSWORD_INVALID });
    }
    const email = dto.email;
    if (email !== user.email) {
      if (await this.email.isVerificationEnabled({ type: EmailVerificationType.bind_email })) {
        if (!dto.code) {
          throw new CodedError({ code: ErrorCode.EMAIL_CODE_INVALID_OR_EXPIRED });
        }
        await this.email.verifyCode({
          email,
          code: dto.code,
          type: EmailVerificationType.bind_email,
        });
      }
    }
    if (email !== user.email) {
      const taken = await this.users.findOneBy({ email });
      if (taken && taken.id !== userId) {
        throw new CodedError({ code: ErrorCode.AUTH_EMAIL_EXISTS });
      }
      try {
        await this.users.update({ id: userId }, { email });
      } catch (err) {
        if (this.isUniqueViolation({ err })) {
          throw new CodedError({ code: ErrorCode.AUTH_EMAIL_EXISTS });
        }
        throw err;
      }
      user.email = email;
    }
    return this.toProfile({ user });
  }

  async updatePassword({
    userId,
    dto,
  }: {
    userId: string;
    dto: UpdatePasswordDto;
  }): Promise<{ changed: true }> {
    await this.limiter.hit({ key: `profile:password:${userId}`, limit: 5, windowSeconds: 900 });
    const user = await this.userOrFail({ userId });
    const valid = await this.passwords.verify({
      plain: dto.currentPassword,
      hash: user.passwordHash,
    });
    if (!valid) {
      throw new CodedError({ code: ErrorCode.AUTH_CURRENT_PASSWORD_INVALID });
    }
    const passwordHash = await this.passwords.hash({ plain: dto.newPassword });
    await this.users.update({ id: userId }, { passwordHash });
    return { changed: true };
  }

  async updatePreferences({
    userId,
    dto,
  }: {
    userId: string;
    dto: UpdatePreferencesDto;
  }): Promise<UserProfile> {
    const user = await this.userOrFail({ userId });
    await this.users.update(
      { id: userId },
      {
        prefGroup: dto.group,
        prefPace: dto.pace,
        prefLevel: dto.level,
        prefInterests: dto.interests ?? [],
      },
    );
    user.prefGroup = dto.group;
    user.prefPace = dto.pace;
    user.prefLevel = dto.level;
    user.prefInterests = dto.interests ?? [];
    return this.toProfile({ user });
  }

  async bindWechat({ userId, dto }: { userId: string; dto: WechatBindDto }): Promise<UserProfile> {
    const appId = (process.env.WECHAT_APP_ID || '').trim();
    const appSecret = (process.env.WECHAT_APP_SECRET || '').trim();
    if (!appId || !appSecret) {
      throw new CodedError({ code: ErrorCode.AUTH_WECHAT_NOT_CONFIGURED });
    }
    const wechat = await this.jscode2session({ appId, appSecret, code: dto.code });
    const user = await this.userOrFail({ userId });
    if (user.wechatOpenId === wechat.openid) {
      // Same openid already bound to this account: idempotent success.
      return this.toProfile({ user });
    }
    if (user.wechatOpenId) {
      // Bound to another openid: ask the user to unbind first.
      throw new CodedError({ code: ErrorCode.AUTH_WECHAT_ALREADY_BOUND });
    }
    const owner = await this.users.findOneBy({ wechatOpenId: wechat.openid });
    if (owner && owner.id !== userId) {
      throw new CodedError({ code: ErrorCode.AUTH_WECHAT_ALREADY_BOUND });
    }
    const boundAt = new Date();
    try {
      await this.users.update(
        { id: userId },
        {
          wechatOpenId: wechat.openid,
          wechatUnionId: wechat.unionid,
          wechatBoundAt: boundAt,
        },
      );
    } catch (err) {
      if (this.isUniqueViolation({ err })) {
        throw new CodedError({ code: ErrorCode.AUTH_WECHAT_ALREADY_BOUND });
      }
      throw err;
    }
    user.wechatOpenId = wechat.openid;
    user.wechatUnionId = wechat.unionid;
    user.wechatBoundAt = boundAt;
    return this.toProfile({ user });
  }

  async unbindWechat({ userId }: { userId: string }): Promise<UserProfile> {
    const user = await this.userOrFail({ userId });
    if (user.wechatOpenId || user.wechatUnionId || user.wechatBoundAt) {
      await this.users.update(
        { id: userId },
        { wechatOpenId: null, wechatUnionId: null, wechatBoundAt: null },
      );
      user.wechatOpenId = null;
      user.wechatUnionId = null;
      user.wechatBoundAt = null;
    }
    return this.toProfile({ user });
  }

  private async jscode2session({
    appId,
    appSecret,
    code,
  }: {
    appId: string;
    appSecret: string;
    code: string;
  }): Promise<WechatSession> {
    const url = new URL(WECHAT_JSCODE2SESSION_URL);
    url.searchParams.set('appid', appId);
    url.searchParams.set('secret', appSecret);
    url.searchParams.set('js_code', code);
    url.searchParams.set('grant_type', 'authorization_code');
    let payload: { openid?: string; unionid?: string; errcode?: number; errmsg?: string };
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(WECHAT_TIMEOUT_MS) });
      if (!response.ok) {
        throw new Error(`wechat http ${response.status}`);
      }
      payload = (await response.json()) as typeof payload;
    } catch (err) {
      // Never log the request URL: it carries the app secret and the login code.
      let reason = 'unknown error';
      if (err instanceof Error) {
        reason = err.name;
      }
      this.logger.warn(`wechat jscode2session failed: ${reason}`);
      throw new CodedError({ code: ErrorCode.AUTH_WECHAT_BIND_FAILED });
    }
    if (payload.errcode || !payload.openid) {
      this.logger.warn(`wechat jscode2session rejected: errcode=${payload.errcode || 0}`);
      throw new CodedError({ code: ErrorCode.AUTH_WECHAT_BIND_FAILED });
    }
    return { openid: payload.openid, unionid: payload.unionid || null };
  }

  private async userOrFail({ userId }: { userId: string }): Promise<AppUser> {
    const user = await this.users.findOneBy({ id: userId });
    if (!user) {
      throw new CodedError({ code: ErrorCode.COMMON_UNAUTHORIZED });
    }
    return user;
  }

  private isUniqueViolation({ err }: { err: unknown }): boolean {
    const driver = err instanceof QueryFailedError && (err.driverError as { code?: string });
    return Boolean(driver && driver.code === PG_UNIQUE_VIOLATION);
  }

  private async session({ user }: { user: AppUser }): Promise<AuthSession> {
    return {
      token: this.tokens.sign({ id: user.id, tv: user.tokenVersion }),
      user: await this.toProfile({ user }),
    };
  }

  private prefsOf({ user }: { user: AppUser }): Prefs | null {
    if (user.prefGroup && user.prefPace && user.prefLevel) {
      return {
        group: user.prefGroup,
        pace: user.prefPace,
        level: user.prefLevel,
        interests: user.prefInterests ?? [],
      };
    }
    return null;
  }

  private async toProfile({ user }: { user: AppUser }): Promise<UserProfile> {
    const plan = resolveEffectivePlan({ plan: user.plan, memberUntil: user.memberUntil });
    let memberUntil: string | null = null;
    if (user.memberUntil) {
      memberUntil = user.memberUntil.toISOString();
    }
    return {
      id: user.id,
      email: user.email,
      nickname: user.nickname,
      plan,
      planCode: plan === UserPlan.member ? user.planCode || null : null,
      dailyGenerateLimit: await this.quota.limitFor({ plan, planCode: user.planCode }),
      generatedToday: await this.quota.used({ userId: user.id }),
      prefs: this.prefsOf({ user }),
      wechatBound: Boolean(user.wechatOpenId),
      wechatNickname: null,
      phoneBound: false,
      memberUntil,
    };
  }
}

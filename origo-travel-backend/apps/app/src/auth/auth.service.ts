import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { AccountStatus, CodedError, ErrorCode, Prefs, UserPlan } from '@travel/core';
import {
  AppAccessService,
  AppUser,
  AppUserIdentity,
  AttemptLimiter,
  CaptchaService,
  EmailService,
  EmailVerificationType,
  PasswordService,
  resolveEffectivePlan,
  TokenAudience,
  TokenService,
} from '@travel/middleground';
import { QueryFailedError, Repository } from 'typeorm';
import { QuotaService } from '../trips/quota.service';
import { GuestService } from '../guest/guest.service';
import {
  EmailLoginDto,
  ForgotPasswordDto,
  LoginDto,
  RegisterDto,
  UpdateEmailDto,
  UpdatePasswordDto,
  UpdatePreferencesDto,
  UpdateProfileDto,
  WechatBindDto,
  WechatLoginDto,
  WechatResetPasswordDto,
  WechatUnbindDto,
} from './auth.dto';

const PG_UNIQUE_VIOLATION = '23505';
const WECHAT_JSCODE2SESSION_URL = 'https://api.weixin.qq.com/sns/jscode2session';
const WECHAT_TIMEOUT_MS = 8000;

export interface UserProfile {
  id: string;
  email: string;
  nickname: string;
  role_ids: string[];
  plan: UserPlan;
  plan_code: string | null;
  daily_generate_limit: number;
  generated_today: number;
  prefs: Prefs | null;
  wechat_bound: boolean;
  wechat_nickname: string | null;
  phone_bound: boolean;
  member_until: string | null;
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
    @InjectRepository(AppUserIdentity)
    private readonly identities: Repository<AppUserIdentity>,
    private readonly passwords: PasswordService,
    private readonly quota: QuotaService,
    private readonly limiter: AttemptLimiter,
    private readonly email: EmailService,
    private readonly guests: GuestService,
    private readonly access: AppAccessService,
    private readonly captcha: CaptchaService,
  ) {}

  async register({
    dto,
    ip,
    deviceId,
    deviceFingerprint,
  }: {
    dto: RegisterDto;
    ip: string;
    deviceId?: string | null;
    deviceFingerprint?: string | null;
  }): Promise<AuthSession> {
    await this.captcha.verify({ token: dto.captcha_token, ip });
    await this.limiter.hit({
      key: `register:${ip}`,
      limit: Number(process.env.REGISTER_IP_HOURLY_LIMIT || 6),
      windowSeconds: 3600,
    });
    const rawDev = (deviceFingerprint || '').trim() || (deviceId || '').trim();
    const devHash = rawDev ? GuestService.hashClientId(rawDev) : null;
    if (devHash) {
      await this.limiter.hit({
        key: `reg-device:${devHash}`,
        limit: Number(process.env.REGISTER_DEVICE_DAILY_LIMIT || 3),
        windowSeconds: 86400,
      });
    }
    const email = dto.email.trim().toLowerCase();
    if (await this.users.existsBy({ email })) {
      throw new CodedError({ code: ErrorCode.AUTH_EMAIL_EXISTS });
    }
    if (dto.privacy_accepted !== true) {
      throw new CodedError({ code: ErrorCode.AUTH_PRIVACY_REQUIRED });
    }
    if (await this.email.isVerificationEnabled({ type: EmailVerificationType.register })) {
      if (!dto.code) {
        throw new CodedError({ code: ErrorCode.EMAIL_CODE_INVALID_OR_EXPIRED });
      }
      await this.email.verifyCode({ email, code: dto.code, type: EmailVerificationType.register });
    }
    const passwordHash = await this.passwords.hash({ plain: dto.password });
    const requestedNickname = dto.nickname?.trim();
    let nickname: string;
    if (requestedNickname) {
      if (await this.nicknameTaken({ nickname: requestedNickname })) {
        throw new CodedError({ code: ErrorCode.AUTH_NICKNAME_EXISTS });
      }
      nickname = requestedNickname;
    } else {
      nickname = await this.generateUniqueNickname({ email });
    }
    try {
      const userRole = await this.access.getOrCreateUserRole();
      const user = await this.users.save(
        this.users.create({
          email,
          password_hash: passwordHash,
          nickname,
          role_ids: [userRole.id],
          register_ip: ip || null,
          register_device_hash: devHash,
          risk_flag: 'normal',
        }),
      );
      await this.guests.mergeIntoUser({ guestToken: dto.guest_token, userId: user.id });
      return this.session({ user });
    } catch (err) {
      if (this.isUniqueViolation({ err })) {
        if (requestedNickname && (await this.nicknameTaken({ nickname }))) {
          throw new CodedError({ code: ErrorCode.AUTH_NICKNAME_EXISTS });
        }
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
    const passwordHash = await this.passwords.hash({ plain: dto.new_password });
    await this.users.manager.transaction(async (manager) => {
      await manager.update(AppUser, { id: user.id }, { password_hash: passwordHash });
      await manager.increment(AppUser, { id: user.id }, 'token_version', 1);
    });
    return { changed: true };
  }

  async login({ dto, ip }: { dto: LoginDto; ip: string }): Promise<AuthSession> {
    const identifier = (dto.identifier || dto.email || '').trim();
    if (!identifier) {
      throw new CodedError({ code: ErrorCode.AUTH_INVALID_CREDENTIALS });
    }
    const key = `login:user:${ip}:${identifier.toLowerCase()}`;
    await this.limiter.hit({ key, limit: 10, windowSeconds: 900 });
    const user = await this.findByLoginIdentifier({ identifier });
    const valid =
      user && (await this.passwords.verify({ plain: dto.password, hash: user.password_hash }));
    if (!valid) {
      throw new CodedError({ code: ErrorCode.AUTH_INVALID_CREDENTIALS });
    }
    if (user.status === AccountStatus.disabled) {
      throw new CodedError({ code: ErrorCode.AUTH_USER_DISABLED });
    }
    await this.limiter.reset({ key });
    await this.guests.mergeIntoUser({ guestToken: dto.guest_token, userId: user.id });
    return this.session({ user });
  }

  async emailLogin({ dto, ip }: { dto: EmailLoginDto; ip: string }): Promise<AuthSession> {
    const enabled = await this.email.isVerificationEnabled({
      type: EmailVerificationType.login,
    });
    if (!enabled) {
      throw new CodedError({ code: ErrorCode.EMAIL_VERIFICATION_DISABLED });
    }
    const email = dto.email.trim().toLowerCase();
    const key = `email-login:${ip}:${email}`;
    await this.limiter.hit({ key, limit: 10, windowSeconds: 900 });
    await this.email.verifyCode({ email, code: dto.code, type: EmailVerificationType.login });
    const user = await this.users.findOneBy({ email });
    if (!user) {
      throw new CodedError({ code: ErrorCode.AUTH_INVALID_CREDENTIALS });
    }
    if (user.status === AccountStatus.disabled) {
      throw new CodedError({ code: ErrorCode.AUTH_USER_DISABLED });
    }
    await this.limiter.reset({ key });
    await this.guests.mergeIntoUser({ guestToken: dto.guest_token, userId: user.id });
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
    const nickname = dto.nickname.trim();
    if (!nickname) {
      throw new CodedError({ code: ErrorCode.COMMON_VALIDATION_FAILED });
    }
    if (nickname.toLowerCase() !== user.nickname.toLowerCase()) {
      if (await this.nicknameTaken({ nickname, excludeUserId: userId })) {
        throw new CodedError({ code: ErrorCode.AUTH_NICKNAME_EXISTS });
      }
    }
    try {
      await this.users.update({ id: userId }, { nickname });
    } catch (err) {
      if (this.isUniqueViolation({ err })) {
        throw new CodedError({ code: ErrorCode.AUTH_NICKNAME_EXISTS });
      }
      throw err;
    }
    user.nickname = nickname;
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
      plain: dto.current_password,
      hash: user.password_hash,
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
  }): Promise<{ changed: true; token: string }> {
    await this.limiter.hit({ key: `profile:password:${userId}`, limit: 5, windowSeconds: 900 });
    const user = await this.userOrFail({ userId });
    const valid = await this.passwords.verify({
      plain: dto.current_password,
      hash: user.password_hash,
    });
    if (!valid) {
      throw new CodedError({ code: ErrorCode.AUTH_CURRENT_PASSWORD_INVALID });
    }
    const passwordHash = await this.passwords.hash({ plain: dto.new_password });
    await this.users.manager.transaction(async (manager) => {
      await manager.update(AppUser, { id: userId }, { password_hash: passwordHash });
      await manager.increment(AppUser, { id: userId }, 'token_version', 1);
    });
    user.token_version += 1;
    return {
      changed: true,
      token: this.tokens.sign({ id: user.id, tv: user.token_version }),
    };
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
        pref_group: dto.group,
        pref_pace: dto.pace,
        pref_level: dto.level,
        pref_interests: dto.interests ?? [],
      },
    );
    user.pref_group = dto.group;
    user.pref_pace = dto.pace;
    user.pref_level = dto.level;
    user.pref_interests = dto.interests ?? [];
    return this.toProfile({ user });
  }

  async bindWechat({ userId, dto }: { userId: string; dto: WechatBindDto }): Promise<UserProfile> {
    const user = await this.userOrFail({ userId });
    const valid = await this.passwords.verify({
      plain: dto.password,
      hash: user.password_hash,
    });
    if (!valid) {
      throw new CodedError({ code: ErrorCode.AUTH_CURRENT_PASSWORD_INVALID });
    }
    const wechat = await this.resolveWechatSession({ code: dto.code });
    if (user.wechat_open_id === wechat.openid) {
      await this.upsertWechatIdentity({
        userId: user.id,
        openid: wechat.openid,
        unionId: wechat.unionid,
      });
      return this.toProfile({ user });
    }
    if (user.wechat_open_id) {
      throw new CodedError({ code: ErrorCode.AUTH_WECHAT_ALREADY_BOUND });
    }
    const owner = await this.findUserByWechatOpenId({ openid: wechat.openid });
    if (owner && owner.id !== userId) {
      throw new CodedError({ code: ErrorCode.AUTH_WECHAT_ALREADY_BOUND });
    }
    const boundAt = new Date();
    try {
      await this.users.manager.transaction(async (manager) => {
        await manager.delete(AppUserIdentity, { user_id: userId, provider: 'wechat' });
        await manager.save(
          AppUserIdentity,
          manager.create(AppUserIdentity, {
            user_id: userId,
            provider: 'wechat',
            identifier: wechat.openid,
            union_id: wechat.unionid,
            bound_at: boundAt,
          }),
        );
        await manager.update(
          AppUser,
          { id: userId },
          {
            wechat_open_id: wechat.openid,
            wechat_union_id: wechat.unionid,
            wechat_bound_at: boundAt,
          },
        );
      });
    } catch (err) {
      if (this.isUniqueViolation({ err })) {
        throw new CodedError({ code: ErrorCode.AUTH_WECHAT_ALREADY_BOUND });
      }
      throw err;
    }
    user.wechat_open_id = wechat.openid;
    user.wechat_union_id = wechat.unionid;
    user.wechat_bound_at = boundAt;
    return this.toProfile({ user });
  }

  async unbindWechat({
    userId,
    dto,
  }: {
    userId: string;
    dto: WechatUnbindDto;
  }): Promise<UserProfile> {
    const user = await this.userOrFail({ userId });
    const valid = await this.passwords.verify({
      plain: dto.password,
      hash: user.password_hash,
    });
    if (!valid) {
      throw new CodedError({ code: ErrorCode.AUTH_CURRENT_PASSWORD_INVALID });
    }
    await this.users.manager.transaction(async (manager) => {
      await manager.delete(AppUserIdentity, { user_id: userId, provider: 'wechat' });
      if (user.wechat_open_id || user.wechat_union_id || user.wechat_bound_at) {
        await manager.update(
          AppUser,
          { id: userId },
          { wechat_open_id: null, wechat_union_id: null, wechat_bound_at: null },
        );
      }
    });
    user.wechat_open_id = null;
    user.wechat_union_id = null;
    user.wechat_bound_at = null;
    return this.toProfile({ user });
  }

  async wechatLogin({ dto }: { dto: WechatLoginDto }): Promise<AuthSession> {
    const wechat = await this.resolveWechatSession({ code: dto.code });
    const user = await this.findUserByWechatOpenId({ openid: wechat.openid });
    if (!user) {
      // Never auto-create accounts from WeChat login.
      throw new CodedError({ code: ErrorCode.AUTH_WECHAT_NOT_BOUND });
    }
    if (user.status === AccountStatus.disabled) {
      throw new CodedError({ code: ErrorCode.AUTH_USER_DISABLED });
    }
    await this.guests.mergeIntoUser({ guestToken: dto.guest_token, userId: user.id });
    return this.session({ user });
  }

  async wechatResetPassword({
    dto,
  }: {
    dto: WechatResetPasswordDto;
  }): Promise<AuthSession> {
    const wechat = await this.resolveWechatSession({ code: dto.code });
    const user = await this.findUserByWechatOpenId({ openid: wechat.openid });
    if (!user) {
      throw new CodedError({ code: ErrorCode.AUTH_WECHAT_NOT_BOUND });
    }
    if (user.status === AccountStatus.disabled) {
      throw new CodedError({ code: ErrorCode.AUTH_USER_DISABLED });
    }
    const passwordHash = await this.passwords.hash({ plain: dto.new_password });
    await this.users.manager.transaction(async (manager) => {
      await manager.update(AppUser, { id: user.id }, { password_hash: passwordHash });
      await manager.increment(AppUser, { id: user.id }, 'token_version', 1);
    });
    const fresh = await this.userOrFail({ userId: user.id });
    return this.session({ user: fresh });
  }

  private async resolveWechatSession({ code }: { code: string }): Promise<WechatSession> {
    const appId = (process.env.WECHAT_APP_ID || '').trim();
    const appSecret = (process.env.WECHAT_APP_SECRET || '').trim();
    if (!appId || !appSecret) {
      throw new CodedError({ code: ErrorCode.AUTH_WECHAT_NOT_CONFIGURED });
    }
    return this.jscode2session({ appId, appSecret, code });
  }

  private async findByLoginIdentifier({
    identifier,
  }: {
    identifier: string;
  }): Promise<AppUser | null> {
    if (identifier.includes('@')) {
      return this.users.findOneBy({ email: identifier.toLowerCase() });
    }
    return this.users
      .createQueryBuilder('u')
      .where('LOWER(u.nickname) = LOWER(:nickname)', { nickname: identifier })
      .getOne();
  }

  private async nicknameTaken({
    nickname,
    excludeUserId,
  }: {
    nickname: string;
    excludeUserId?: string;
  }): Promise<boolean> {
    const qb = this.users
      .createQueryBuilder('u')
      .where('LOWER(u.nickname) = LOWER(:nickname)', { nickname });
    if (excludeUserId) {
      qb.andWhere('u.id != :excludeUserId', { excludeUserId });
    }
    return (await qb.getCount()) > 0;
  }

  private async generateUniqueNickname({ email }: { email: string }): Promise<string> {
    const base = (email.split('@')[0] || 'traveler').replace(/\s+/g, '').slice(0, 24) || 'traveler';
    if (!(await this.nicknameTaken({ nickname: base }))) {
      return base;
    }
    for (let i = 0; i < 10; i += 1) {
      const candidate = `${base.slice(0, 26)}${String(Math.floor(1000 + Math.random() * 9000))}`;
      if (!(await this.nicknameTaken({ nickname: candidate }))) {
        return candidate;
      }
    }
    return `${base.slice(0, 20)}_${Date.now().toString(36).slice(-8)}`;
  }

  private async upsertWechatIdentity({
    userId,
    openid,
    unionId,
  }: {
    userId: string;
    openid: string;
    unionId: string | null;
  }): Promise<void> {
    const existing = await this.identities.findOneBy({
      user_id: userId,
      provider: 'wechat',
    });
    if (existing) {
      if (existing.identifier !== openid || existing.union_id !== unionId) {
        await this.identities.update(
          { id: existing.id },
          { identifier: openid, union_id: unionId },
        );
      }
      return;
    }
    try {
      await this.identities.save(
        this.identities.create({
          user_id: userId,
          provider: 'wechat',
          identifier: openid,
          union_id: unionId,
          bound_at: new Date(),
        }),
      );
    } catch (err) {
      if (!this.isUniqueViolation({ err })) throw err;
    }
  }

  private async findUserByWechatOpenId({
    openid,
  }: {
    openid: string;
  }): Promise<AppUser | null> {
    const identity = await this.identities.findOneBy({
      provider: 'wechat',
      identifier: openid,
    });
    if (identity) {
      return this.users.findOneBy({ id: identity.user_id });
    }
    // Legacy fallback for rows bound before app_user_identity existed.
    const legacy = await this.users.findOneBy({ wechat_open_id: openid });
    if (legacy) {
      await this.upsertWechatIdentity({
        userId: legacy.id,
        openid: legacy.wechat_open_id as string,
        unionId: legacy.wechat_union_id ?? null,
      });
    }
    return legacy;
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
      token: this.tokens.sign({ id: user.id, tv: user.token_version }),
      user: await this.toProfile({ user }),
    };
  }

  private prefsOf({ user }: { user: AppUser }): Prefs | null {
    if (user.pref_group && user.pref_pace && user.pref_level) {
      return {
        group: user.pref_group,
        pace: user.pref_pace,
        level: user.pref_level,
        interests: user.pref_interests ?? [],
      };
    }
    return null;
  }

  private async toProfile({ user }: { user: AppUser }): Promise<UserProfile> {
    const plan = resolveEffectivePlan({ plan: user.plan, memberUntil: user.member_until });
    let memberUntil: string | null = null;
    if (user.member_until) {
      memberUntil = user.member_until.toISOString();
    }
    return {
      id: user.id,
      email: user.email,
      nickname: user.nickname,
      role_ids: user.role_ids ?? [],
      plan,
      plan_code: plan === UserPlan.member ? user.plan_code || null : null,
      daily_generate_limit: await this.quota.limitFor({ plan, planCode: user.plan_code }),
      generated_today: await this.quota.used({ userId: user.id }),
      prefs: this.prefsOf({ user }),
      wechat_bound: Boolean(user.wechat_open_id),
      wechat_nickname: null,
      phone_bound: Boolean(user.phone),
      member_until: memberUntil,
    };
  }
}

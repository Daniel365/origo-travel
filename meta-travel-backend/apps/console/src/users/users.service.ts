import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { AccountStatus, CodedError, ErrorCode, ErrorCodeValue, UserPlan } from '@travel/core';
import {
  AppUser,
  BaseCrudService,
  MEMBERSHIP_BASE_PLAN_CODE,
  MembershipPlan,
  MembershipPlanService,
  PageQuery,
  PageResult,
  resolveEffectivePlan,
} from '@travel/middleground';
import { Repository, SelectQueryBuilder } from 'typeorm';

export interface ConsoleUserView {
  id: string;
  email: string;
  nickname: string;
  plan: UserPlan;
  planCode: string | null;
  memberUntil: string | null;
  effectivePlan: UserPlan;
  status: AccountStatus;
  createdAt: Date;
}

interface UserQuery extends PageQuery {
  status?: string;
}

const DAY_MS = 24 * 3600 * 1000;

/** App users as seen by operators; password hashes never leave this service. */
@Injectable()
export class UsersService extends BaseCrudService<AppUser> {
  protected readonly notFoundCode: ErrorCodeValue = ErrorCode.COMMON_NOT_FOUND;

  constructor(
    @InjectRepository(AppUser) repo: Repository<AppUser>,
    private readonly plans: MembershipPlanService,
  ) {
    super(repo);
  }

  protected keywordColumns(): string[] {
    return ['email', 'nickname'];
  }

  protected applyFilters({ qb, query }: { qb: SelectQueryBuilder<AppUser>; query: UserQuery }) {
    if (query.status) {
      qb.andWhere('e.status = :status', { status: query.status });
    }
  }

  async listUsers({ query }: { query: UserQuery }): Promise<PageResult<ConsoleUserView>> {
    const { list, pageInfo } = await this.list({ query });
    return { list: list.map((user) => this.view({ user })), pageInfo };
  }

  async change({
    id,
    data,
  }: {
    id: string;
    data: {
      status?: AccountStatus;
      plan?: UserPlan;
      planCode?: string | null;
      memberUntil?: string | null;
    };
  }): Promise<ConsoleUserView> {
    const user = await this.getOrFail({ id });
    if (data.status !== undefined) {
      user.status = data.status;
    }
    if (data.plan !== undefined || data.planCode !== undefined) {
      await this.applyPlan({
        user,
        plan: data.plan,
        planCode: data.planCode,
        memberUntil: data.memberUntil,
      });
    }
    const saved = await this.repo.save(user);
    return this.view({ user: saved });
  }

  /** Assign the free baseline or a concrete enabled membership specification. */
  private async applyPlan({
    user,
    plan,
    planCode,
    memberUntil,
  }: {
    user: AppUser;
    plan?: UserPlan;
    planCode?: string | null;
    memberUntil?: string | null;
  }): Promise<void> {
    if (planCode === null || (plan === UserPlan.free && !planCode)) {
      user.plan = UserPlan.free;
      user.planCode = null;
      user.memberUntil = null;
      return;
    }

    let spec: MembershipPlan | null = null;
    if (planCode) {
      if (planCode !== MEMBERSHIP_BASE_PLAN_CODE) {
        spec = await this.plans.findPlanBy({ code: planCode, enabled: true });
        if (!spec) {
          throw new CodedError({ code: ErrorCode.COMMON_VALIDATION_FAILED });
        }
      }
    } else if (plan === UserPlan.member) {
      spec =
        (await this.plans.findPlanBy({ isDefault: true, enabled: true }))
        || (await this.plans.findPlanBy({ code: 'member' }));
    }

    if (!spec && planCode === MEMBERSHIP_BASE_PLAN_CODE) {
      user.plan = UserPlan.free;
      user.planCode = null;
      user.memberUntil = null;
      return;
    }

    const wasEffectiveMember =
      resolveEffectivePlan({ plan: user.plan, memberUntil: user.memberUntil }) === UserPlan.member;
    user.plan = UserPlan.member;
    user.planCode = spec ? spec.code : user.planCode || null;
    if (memberUntil !== undefined) {
      user.memberUntil = this.parseDate({ value: memberUntil });
      return;
    }
    if (wasEffectiveMember) {
      return;
    }
    const periodDays = spec?.periodDays ?? 30;
    if (periodDays <= 0) {
      user.memberUntil = null;
      return;
    }
    user.memberUntil = new Date(Date.now() + periodDays * DAY_MS);
  }

  private parseDate({ value }: { value: string | null }): Date | null {
    if (value === null) {
      return null;
    }
    return new Date(value);
  }

  private view({ user }: { user: AppUser }): ConsoleUserView {
    const { id, email, nickname, plan, planCode, status, createdAt } = user;
    let memberUntil: string | null = null;
    if (user.memberUntil) {
      memberUntil = user.memberUntil.toISOString();
    }
    return {
      id,
      email,
      nickname,
      plan,
      planCode,
      memberUntil,
      effectivePlan: resolveEffectivePlan({ plan: user.plan, memberUntil: user.memberUntil }),
      status,
      createdAt,
    };
  }
}

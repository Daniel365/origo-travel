import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { AccountStatus, CodedError, ErrorCode, ErrorCodeValue, UserPlan } from '@travel/core';
import {
  AppRole,
  AppUser,
  AppUserRoleLog,
  BaseCrudService,
  MEMBERSHIP_BASE_PLAN_CODE,
  MembershipPlan,
  MembershipPlanService,
  PageQuery,
  PageResult,
  resolveEffectivePlan,
} from '@travel/middleground';
import { In, Repository, SelectQueryBuilder } from 'typeorm';

export interface ConsoleUserView {
  id: string;
  email: string;
  nickname: string;
  plan: UserPlan;
  plan_code: string | null;
  member_until: string | null;
  effective_plan: UserPlan;
  status: AccountStatus;
  created_at: Date;
  role_ids: string[];
  roles: { id: string; code: string; name: string }[];
  register_ip: string | null;
  risk_flag: 'normal' | 'restricted';
}

interface UserQuery extends PageQuery {
  status?: string;
  role_id?: string;
}

const DAY_MS = 24 * 3600 * 1000;

/** App users as seen by operators; password hashes never leave this service. */
@Injectable()
export class UsersService extends BaseCrudService<AppUser> {
  protected readonly notFoundCode: ErrorCodeValue = ErrorCode.COMMON_NOT_FOUND;

  constructor(
    @InjectRepository(AppUser) repo: Repository<AppUser>,
    private readonly plans: MembershipPlanService,
    @InjectRepository(AppRole) private readonly rolesRepo: Repository<AppRole>,
    @InjectRepository(AppUserRoleLog) private readonly roleLogs: Repository<AppUserRoleLog>,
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
    if (query.role_id) {
      qb.andWhere('e.role_ids @> jsonb_build_array(:rid::text)', { rid: query.role_id });
    }
  }

  async listUsers({ query }: { query: UserQuery }): Promise<PageResult<ConsoleUserView>> {
    const { list, page_info } = await this.list({ query });
    return { list: await this.views({ users: list }), page_info };
  }

  async updateRisk({ id, riskFlag }: { id: string; riskFlag: 'normal' | 'restricted' }): Promise<ConsoleUserView> {
    const user = await this.getOrFail({ id });
    if (user.risk_flag !== riskFlag) {
      await this.repo.update({ id }, { risk_flag: riskFlag });
    }
    return this.detailsUser({ id });
  }

  async detailsUser({ id }: { id: string }): Promise<ConsoleUserView> {
    const user = await this.getOrFail({ id });
    const [item] = await this.views({ users: [user] });
    return item;
  }

  /** 修改 C 端用户角色并写审计日志；GUEST 角色与非启用角色禁止分配。 */
  async changeRoles({
    id,
    roleIds,
    operatorId,
  }: {
    id: string;
    roleIds: string[];
    operatorId: string;
  }): Promise<ConsoleUserView> {
    const user = await this.getOrFail({ id });
    const nextIds = Array.from(new Set(roleIds || []));
    const roles = nextIds.length
      ? await this.rolesRepo.findBy({ id: In(nextIds) })
      : [];
    if (roles.length !== nextIds.length) {
      throw new CodedError({ code: ErrorCode.APP_ROLE_NOT_FOUND });
    }
    const byId = new Map(roles.map((r) => [r.id, r]));
    for (const rid of nextIds) {
      const r = byId.get(rid)!;
      if (r.code === 'GUEST' || r.type === 'guest') {
        throw new CodedError({ code: ErrorCode.APP_ROLE_GUEST_NOT_ASSIGNABLE });
      }
      if (r.status !== AccountStatus.active) {
        throw new CodedError({ code: ErrorCode.COMMON_VALIDATION_FAILED });
      }
    }
    const oldIds = (user.role_ids || []).slice().sort();
    const sortedNext = nextIds.slice().sort();
    if (JSON.stringify(oldIds) !== JSON.stringify(sortedNext)) {
      await this.repo.manager.transaction(async (manager) => {
        await manager.update(AppUser, { id }, { role_ids: nextIds });
        await manager.insert(AppUserRoleLog, {
          user_id: id,
          old_role_ids: oldIds,
          new_role_ids: sortedNext,
          operator_id: operatorId,
        });
      });
    }
    return this.detailsUser({ id });
  }

  private async views({ users }: { users: AppUser[] }): Promise<ConsoleUserView[]> {
    const allRoleIds = Array.from(
      new Set(users.flatMap((u) => u.role_ids || []).filter(Boolean)),
    );
    const roleRows = allRoleIds.length
      ? await this.rolesRepo.findBy({ id: In(allRoleIds) })
      : [];
    const roleMap = new Map(roleRows.map((r) => [r.id, { id: r.id, code: r.code, name: r.name }]));
    return users.map((u) => ({
      ...this.view({ user: u }),
      role_ids: u.role_ids || [],
      roles: (u.role_ids || [])
        .map((rid) => roleMap.get(rid))
        .filter((r): r is { id: string; code: string; name: string } => Boolean(r)),
    }));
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
      user.plan_code = null;
      user.member_until = null;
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
        (await this.plans.findPlanBy({ is_default: true, enabled: true })) ||
        (await this.plans.findPlanBy({ code: 'member' }));
    }

    if (!spec && planCode === MEMBERSHIP_BASE_PLAN_CODE) {
      user.plan = UserPlan.free;
      user.plan_code = null;
      user.member_until = null;
      return;
    }

    const wasEffectiveMember =
      resolveEffectivePlan({ plan: user.plan, memberUntil: user.member_until }) === UserPlan.member;
    user.plan = UserPlan.member;
    user.plan_code = spec ? spec.code : user.plan_code || null;
    if (memberUntil !== undefined) {
      user.member_until = this.parseDate({ value: memberUntil });
      return;
    }
    if (wasEffectiveMember) {
      return;
    }
    const periodDays = spec?.period_days ?? 30;
    if (periodDays <= 0) {
      user.member_until = null;
      return;
    }
    user.member_until = new Date(Date.now() + periodDays * DAY_MS);
  }

  private parseDate({ value }: { value: string | null }): Date | null {
    if (value === null) {
      return null;
    }
    return new Date(value);
  }

  private view({ user }: { user: AppUser }): ConsoleUserView {
    const { id, email, nickname, plan, plan_code, status, created_at } = user;
    let memberUntil: string | null = null;
    if (user.member_until) {
      memberUntil = user.member_until.toISOString();
    }
    return {
      id,
      email,
      nickname,
      plan,
      plan_code,
      member_until: memberUntil,
      effective_plan: resolveEffectivePlan({ plan: user.plan, memberUntil: user.member_until }),
      status,
      register_ip: user.register_ip || null,
      risk_flag: user.risk_flag || 'normal',
      created_at,
      role_ids: user.role_ids || [],
      roles: [],
    };
  }
}

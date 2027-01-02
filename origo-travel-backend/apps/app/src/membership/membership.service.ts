import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { CodedError, ErrorCode, UserPlan } from '@travel/core';
import {
  AppUser,
  MEMBERSHIP_CUSTOMIZABLE_LIMIT,
  MembershipBenefit,
  MembershipPlan,
  resolveEffectivePlan,
  UserBenefitSelection,
} from '@travel/middleground';
import { DataSource, In, Repository } from 'typeorm';
import { QuotaService } from '../trips/quota.service';
import {
  MembershipBenefitView,
  MembershipBenefitPersonalView,
  MembershipOverview,
  MembershipPlanView,
  toMembershipBenefitView,
  toMembershipPlanView,
} from './membership.view';

@Injectable()
export class MembershipService {
  constructor(
    @InjectRepository(MembershipPlan) private readonly plans: Repository<MembershipPlan>,
    @InjectRepository(MembershipBenefit) private readonly benefits: Repository<MembershipBenefit>,
    @InjectRepository(UserBenefitSelection)
    private readonly selections: Repository<UserBenefitSelection>,
    @InjectRepository(AppUser) private readonly users: Repository<AppUser>,
    private readonly quota: QuotaService,
    private readonly dataSource: DataSource,
  ) {}

  async catalog(): Promise<{ plans: MembershipPlanView[]; benefits: MembershipBenefitView[] }> {
    const [plans, benefits] = await Promise.all([this.plans.find(), this.enabledBenefits()]);
    plans.sort((a, b) => {
      if (a.code === 'free') {
        return -1;
      }
      if (b.code === 'free') {
        return 1;
      }
      return a.sort_order - b.sort_order || a.code.localeCompare(b.code);
    });
    return {
      plans: plans.filter((plan) => plan.enabled).map((plan) => toMembershipPlanView(plan)),
      benefits: benefits.map((benefit) => toMembershipBenefitView(benefit)),
    };
  }

  async overview({ userId }: { userId: string }): Promise<MembershipOverview> {
    const user = await this.users.findOneBy({ id: userId });
    if (!user) {
      throw new CodedError({ code: ErrorCode.COMMON_UNAUTHORIZED });
    }
    const plan = resolveEffectivePlan({ plan: user.plan, memberUntil: user.member_until });
    const [planRow, benefits, selections, dailyGenerateLimit, generatedToday] = await Promise.all([
      this.resolvePlanRow({ user, plan }),
      this.enabledBenefits(),
      this.selections.findBy({ user_id: userId }),
      this.quota.limitFor({ plan, planCode: user.plan_code }),
      this.quota.used({ userId }),
    ]);
    const selectedIds = new Set(selections.map((row) => row.benefit_id));
    const isMember = plan === UserPlan.member;
    const personal: MembershipBenefitPersonalView[] = benefits.map((benefit) => {
      let selected = false;
      if (isMember) {
        // Fixed (non-customizable) benefits always belong to an active member.
        selected = !benefit.customizable || selectedIds.has(benefit.id);
      }
      return { ...toMembershipBenefitView(benefit), selected };
    });
    const selectedCodes = benefits
      .filter((benefit) => benefit.customizable && selectedIds.has(benefit.id))
      .map((benefit) => benefit.code);
    return {
      plan,
      plan_code: user.plan_code || null,
      plan_name: this.planName({ planRow, plan }),
      member_until: this.isoOrNull({ value: user.member_until }),
      daily_generate_limit: dailyGenerateLimit,
      generated_today: generatedToday,
      customizable_limit: MEMBERSHIP_CUSTOMIZABLE_LIMIT,
      selected_codes: selectedCodes,
      benefits: personal,
    };
  }

  async saveBenefits({
    userId,
    codes,
  }: {
    userId: string;
    codes: string[];
  }): Promise<MembershipOverview> {
    const user = await this.users.findOneBy({ id: userId });
    if (!user) {
      throw new CodedError({ code: ErrorCode.COMMON_UNAUTHORIZED });
    }
    const plan = resolveEffectivePlan({ plan: user.plan, memberUntil: user.member_until });
    if (plan !== UserPlan.member) {
      throw new CodedError({ code: ErrorCode.MEMBERSHIP_REQUIRED });
    }
    const uniqueCodes = Array.from(new Set(codes));
    if (uniqueCodes.length > MEMBERSHIP_CUSTOMIZABLE_LIMIT) {
      throw new CodedError({ code: ErrorCode.MEMBERSHIP_BENEFIT_LIMIT });
    }
    let chosen: MembershipBenefit[] = [];
    if (uniqueCodes.length > 0) {
      chosen = await this.benefits.find({
        where: { code: In(uniqueCodes), enabled: true, customizable: true },
      });
      if (chosen.length !== uniqueCodes.length) {
        throw new CodedError({ code: ErrorCode.MEMBERSHIP_BENEFIT_INVALID });
      }
    }
    await this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(UserBenefitSelection);
      await repo.delete({ user_id: userId });
      if (chosen.length > 0) {
        await repo.insert(chosen.map((benefit) => ({ user_id: userId, benefit_id: benefit.id })));
      }
    });
    return this.overview({ userId });
  }

  private enabledBenefits(): Promise<MembershipBenefit[]> {
    return this.benefits.find({
      where: { enabled: true },
      order: { sort_order: 'ASC', created_at: 'ASC' },
    });
  }

  /** Prefer the concrete assigned spec, then fall back to the effective plan tier. */
  private resolvePlanRow({
    user,
    plan,
  }: {
    user: AppUser;
    plan: UserPlan;
  }): Promise<MembershipPlan | null> {
    if (user.plan_code) {
      return this.plans.findOneBy({ code: user.plan_code });
    }
    return this.plans.findOneBy({ code: plan });
  }

  private planName({ planRow, plan }: { planRow: MembershipPlan | null; plan: UserPlan }): string {
    if (planRow && planRow.name) {
      return planRow.name;
    }
    if (plan === UserPlan.member) {
      return '会员';
    }
    return '免费版';
  }

  private isoOrNull({ value }: { value: Date | null }): string | null {
    if (value) {
      return value.toISOString();
    }
    return null;
  }
}

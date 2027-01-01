import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { UserPlan } from '@travel/core';
import { Repository } from 'typeorm';
import { MembershipPlan } from '../entities/membershipPlan.entity';
import { defaultDailyGenerateLimit } from './plan';

/**
 * Read-only access to configured plans. Kept in middleground so both apps (quota,
 * profile, membership) can resolve limits without importing each other.
 */
@Injectable()
export class MembershipPlanService {
  constructor(
    @InjectRepository(MembershipPlan) private readonly plans: Repository<MembershipPlan>,
  ) {}

  async findPlan({ code }: { code: string }): Promise<MembershipPlan | null> {
    return this.plans.findOneBy({ code });
  }

  async findPlanBy(
    where: Partial<Pick<MembershipPlan, 'code' | 'enabled' | 'isDefault'>>,
  ): Promise<MembershipPlan | null> {
    return this.plans.findOneBy(where);
  }

  /** Enabled plan with a positive limit wins; otherwise fall back to env defaults. */
  async dailyLimitFor({
    plan,
    planCode,
  }: {
    plan: UserPlan;
    planCode?: string | null;
  }): Promise<number> {
    const row = planCode
      ? await this.plans.findOneBy({ code: planCode })
      : await this.plans.findOneBy({ code: plan });
    if (row && row.enabled && row.dailyGenerateLimit > 0) {
      return row.dailyGenerateLimit;
    }
    if (planCode) {
      return this.dailyLimitFor({ plan });
    }
    return defaultDailyGenerateLimit({ plan });
  }
}

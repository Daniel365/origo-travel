import { UserPlan } from '@travel/core';

export const MEMBERSHIP_CUSTOMIZABLE_LIMIT = 4;
/** `free` is the baseline spec; paid specs are operator-defined (e.g. member_30d, member_365d). */
export const MEMBERSHIP_BASE_PLAN_CODE = 'free';
export const MEMBERSHIP_PLAN_CODES = [MEMBERSHIP_BASE_PLAN_CODE] as const;
export const MEMBERSHIP_PLAN_CODE_PATTERN = /^[a-z][a-z0-9_]{2,49}$/;
export const MEMBERSHIP_DEFAULT_PERIOD_DAYS = 30;

export interface PlanLike {
  plan: UserPlan;
  memberUntil?: Date | string | null;
}

/**
 * Effective plan: `member` only while the plan is member and the expiry is absent
 * (long-term) or still in the future. Expired members fall back to `free`.
 */
export function resolveEffectivePlan({
  plan,
  memberUntil,
  now = new Date(),
}: PlanLike & { now?: Date }): UserPlan {
  if (plan !== UserPlan.member) {
    return UserPlan.free;
  }
  if (!memberUntil) {
    return UserPlan.member;
  }
  let until: Date;
  if (memberUntil instanceof Date) {
    until = memberUntil;
  } else {
    until = new Date(memberUntil);
  }
  if (Number.isNaN(until.getTime()) || until.getTime() <= now.getTime()) {
    return UserPlan.free;
  }
  return UserPlan.member;
}

export function defaultDailyGenerateLimit({ plan }: { plan: UserPlan }): number {
  if (plan === UserPlan.member) {
    return Number(process.env.MEMBER_DAILY_GENERATE_LIMIT || 50);
  }
  return Number(process.env.FREE_DAILY_GENERATE_LIMIT || 3);
}

export interface DefaultBenefitSeed {
  code: string;
  title: string;
  description: string;
  icon: string;
  customizable: boolean;
  enabled: boolean;
  sortOrder: number;
}

export const DEFAULT_MEMBERSHIP_BENEFITS: DefaultBenefitSeed[] = [
  {
    code: 'generate_more',
    title: '更充裕的行程生成',
    description: '每天更多次 AI 行程生成额度，让灵感随时落地',
    icon: 'thunderbolt',
    customizable: false,
    enabled: true,
    sortOrder: 0,
  },
  {
    code: 'smart_optimize',
    title: '智能行程优化',
    description: '一键调整节奏、预算与舒适度，让成形的计划继续贴合你',
    icon: 'compass',
    customizable: false,
    enabled: true,
    sortOrder: 1,
  },
  {
    code: 'export_pack',
    title: '完整旅行资料导出',
    description: '签证、待办、行李与酒店信息一次整理导出',
    icon: 'file',
    customizable: false,
    enabled: true,
    sortOrder: 2,
  },
  {
    code: 'photo_notes',
    title: '摄影机位提示',
    description: '为重要场景补充光线与机位建议',
    icon: 'camera',
    customizable: true,
    enabled: true,
    sortOrder: 3,
  },
  {
    code: 'slow_day',
    title: '慢节奏备选日',
    description: '为高强度行程预留一段松弛的备选安排',
    icon: 'compass',
    customizable: true,
    enabled: true,
    sortOrder: 4,
  },
  {
    code: 'local_flavor',
    title: '本地风味笔记',
    description: '把值得停留的本地餐桌写进旅行记忆',
    icon: 'heart',
    customizable: true,
    enabled: true,
    sortOrder: 5,
  },
  {
    code: 'quiet_hours',
    title: '静音时段规划',
    description: '为休息与独处保留不被打扰的时间',
    icon: 'lock',
    customizable: true,
    enabled: true,
    sortOrder: 6,
  },
];

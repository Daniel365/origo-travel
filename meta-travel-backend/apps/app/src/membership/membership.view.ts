import { UserPlan } from '@travel/core';
import { MembershipBenefit, MembershipPlan } from '@travel/middleground';

export interface MembershipPlanView {
  code: string;
  name: string;
  tagline: string;
  description: string;
  priceCny: number;
  originalPriceCny: number;
  periodDays: number;
  dailyGenerateLimit: number;
  sortOrder: number;
  isDefault: boolean;
  enabled: boolean;
}

export interface MembershipBenefitView {
  id: string;
  code: string;
  title: string;
  description: string;
  icon: string;
  customizable: boolean;
  sortOrder: number;
}

export interface MembershipBenefitPersonalView extends MembershipBenefitView {
  selected: boolean;
}

export interface MembershipOverview {
  plan: UserPlan;
  planCode: string | null;
  planName: string;
  memberUntil: string | null;
  dailyGenerateLimit: number;
  generatedToday: number;
  customizableLimit: number;
  selectedCodes: string[];
  benefits: MembershipBenefitPersonalView[];
}

export function toMembershipPlanView(plan: MembershipPlan): MembershipPlanView {
  return {
    code: plan.code,
    name: plan.name,
    tagline: plan.tagline,
    description: plan.description,
    priceCny: plan.priceCny,
    originalPriceCny: plan.originalPriceCny,
    periodDays: plan.periodDays,
    dailyGenerateLimit: plan.dailyGenerateLimit,
    sortOrder: plan.sortOrder,
    isDefault: plan.isDefault,
    enabled: plan.enabled,
  };
}

export function toMembershipBenefitView(benefit: MembershipBenefit): MembershipBenefitView {
  return {
    id: benefit.id,
    code: benefit.code,
    title: benefit.title,
    description: benefit.description,
    icon: benefit.icon,
    customizable: benefit.customizable,
    sortOrder: benefit.sortOrder,
  };
}

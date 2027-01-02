import { UserPlan } from '@travel/core';
import { MembershipBenefit, MembershipPlan } from '@travel/middleground';

export interface MembershipPlanView {
  code: string;
  name: string;
  tagline: string;
  description: string;
  price_cny: number;
  original_price_cny: number;
  period_days: number;
  daily_generate_limit: number;
  sort_order: number;
  is_default: boolean;
  enabled: boolean;
}

export interface MembershipBenefitView {
  id: string;
  code: string;
  title: string;
  description: string;
  icon: string;
  customizable: boolean;
  sort_order: number;
}

export interface MembershipBenefitPersonalView extends MembershipBenefitView {
  selected: boolean;
}

export interface MembershipOverview {
  plan: UserPlan;
  plan_code: string | null;
  plan_name: string;
  member_until: string | null;
  daily_generate_limit: number;
  generated_today: number;
  customizable_limit: number;
  selected_codes: string[];
  benefits: MembershipBenefitPersonalView[];
}

export function toMembershipPlanView(plan: MembershipPlan): MembershipPlanView {
  return {
    code: plan.code,
    name: plan.name,
    tagline: plan.tagline,
    description: plan.description,
    price_cny: plan.price_cny,
    original_price_cny: plan.original_price_cny,
    period_days: plan.period_days,
    daily_generate_limit: plan.daily_generate_limit,
    sort_order: plan.sort_order,
    is_default: plan.is_default,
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
    sort_order: benefit.sort_order,
  };
}

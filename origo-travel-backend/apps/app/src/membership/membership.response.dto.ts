import { ApiProperty } from '@nestjs/swagger';
import { UserPlan } from '@travel/core';

export class MembershipPlanViewResponseDto {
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

export class MembershipBenefitViewResponseDto {
  id: string;
  code: string;
  title: string;
  description: string;
  icon: string;
  customizable: boolean;
  sort_order: number;
}

export class MembershipBenefitPersonalViewResponseDto extends MembershipBenefitViewResponseDto {
  selected: boolean;
}

export class MembershipCatalogResponseDto {
  plans: MembershipPlanViewResponseDto[];
  benefits: MembershipBenefitViewResponseDto[];
}

export class MembershipOverviewResponseDto {
  @ApiProperty({ enum: UserPlan })
  plan: string;
  plan_code: string | null;
  plan_name: string;
  member_until: string | null;
  daily_generate_limit: number;
  generated_today: number;
  customizable_limit: number;
  selected_codes: string[];
  benefits: MembershipBenefitPersonalViewResponseDto[];
}

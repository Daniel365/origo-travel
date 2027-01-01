import { ApiProperty } from '@nestjs/swagger';
import { UserPlan } from '@travel/core';

export class MembershipPlanViewResponseDto {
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

export class MembershipBenefitViewResponseDto {
  id: string;
  code: string;
  title: string;
  description: string;
  icon: string;
  customizable: boolean;
  sortOrder: number;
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
  planCode: string | null;
  planName: string;
  memberUntil: string | null;
  dailyGenerateLimit: number;
  generatedToday: number;
  customizableLimit: number;
  selectedCodes: string[];
  benefits: MembershipBenefitPersonalViewResponseDto[];
}

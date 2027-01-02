import { CodeDeletedResponseDto, IdDeletedResponseDto } from '../common/response.dto';

export { CodeDeletedResponseDto, IdDeletedResponseDto };

export class ConsoleMembershipPlanViewResponseDto {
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
  created_at: string;
  updated_at: string;
}

export class ConsoleMembershipBenefitViewResponseDto {
  id: string;
  code: string;
  title: string;
  description: string;
  icon: string;
  customizable: boolean;
  enabled: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

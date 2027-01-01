import { CodeDeletedResponseDto, IdDeletedResponseDto } from '../common/response.dto';

export { CodeDeletedResponseDto, IdDeletedResponseDto };

export class ConsoleMembershipPlanViewResponseDto {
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
  createdAt: string;
  updatedAt: string;
}

export class ConsoleMembershipBenefitViewResponseDto {
  id: string;
  code: string;
  title: string;
  description: string;
  icon: string;
  customizable: boolean;
  enabled: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

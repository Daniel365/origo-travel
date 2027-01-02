import type {
  ConsoleAuthUserResponseDto,
  SystemConfigViewResponseDto,
  ConsoleGenerationLogResponseDto,
  ConsoleTripReportResponseDto,
  ConsoleUserViewResponseDto,
  SystemUserViewResponseDto,
} from "@/api/globals";
import type { AccountStatus, ConsoleRole } from "./enums";

export type AdminProfile = ConsoleAuthUserResponseDto;

export interface LoginInput {
  username: string;
  password: string;
}

export interface DashboardStats {
  users: number;
  trips: number;
  generations_today: number;
  failed_today: number;
  destinations: number;
}

export type ConsoleUser = ConsoleUserViewResponseDto;
export type SystemUser = SystemUserViewResponseDto;
export type SystemConfig = SystemConfigViewResponseDto;

export interface SystemConfigInput {
  key: string;
  name?: string;
  description?: string;
  type: "string" | "number" | "boolean" | "json";
  value: string;
  status?: number;
  extra?: Record<string, unknown>;
}

export type SystemConfigUpdate = Partial<Omit<SystemConfigInput, "key">>;

export interface SystemUserInput {
  username: string;
  password: string;
  role: ConsoleRole;
  email?: string;
}

export type SystemUserUpdate = Partial<SystemUserInput> & { status?: AccountStatus };

export interface MembershipPlan {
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
  grant_role_code?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface MembershipPlanInput {
  code: string;
  name: string;
  tagline?: string;
  description?: string;
  price_cny: number;
  original_price_cny?: number;
  period_days: number;
  daily_generate_limit: number;
  sort_order?: number;
  is_default?: boolean;
  enabled: boolean;
  grant_role_code?: string | null;
}

export interface MembershipBenefit {
  id: string;
  code: string;
  title: string;
  description: string;
  icon: string;
  customizable: boolean;
  enabled: boolean;
  sort_order: number;
  created_at?: string;
  updated_at?: string;
}

export interface MembershipBenefitInput {
  code: string;
  title: string;
  description?: string;
  icon?: string;
  customizable?: boolean;
  enabled?: boolean;
  sort_order?: number;
}

export type MembershipBenefitUpdate = Partial<Omit<MembershipBenefitInput, "code">>;

export interface ConsoleTrip {
  id: string;
  title: string;
  destination_code: string;
  days: number;
  start_date: string;
  wedding: boolean;
  total_cny: number;
  created_at: string;
  user_email: string;
}

export type ConsoleTripReport = ConsoleTripReportResponseDto;
export type GenerationLog = ConsoleGenerationLogResponseDto;

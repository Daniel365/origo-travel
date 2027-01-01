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
  generationsToday: number;
  failedToday: number;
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
  priceCny: number;
  originalPriceCny: number;
  periodDays: number;
  dailyGenerateLimit: number;
  sortOrder: number;
  isDefault: boolean;
  enabled: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface MembershipPlanInput {
  code: string;
  name: string;
  tagline?: string;
  description?: string;
  priceCny: number;
  originalPriceCny?: number;
  periodDays: number;
  dailyGenerateLimit: number;
  sortOrder?: number;
  isDefault?: boolean;
  enabled: boolean;
}

export interface MembershipBenefit {
  id: string;
  code: string;
  title: string;
  description: string;
  icon: string;
  customizable: boolean;
  enabled: boolean;
  sortOrder: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface MembershipBenefitInput {
  code: string;
  title: string;
  description?: string;
  icon?: string;
  customizable?: boolean;
  enabled?: boolean;
  sortOrder?: number;
}

export type MembershipBenefitUpdate = Partial<Omit<MembershipBenefitInput, "code">>;

export interface ConsoleTrip {
  id: string;
  title: string;
  destinationCode: string;
  days: number;
  startDate: string;
  wedding: boolean;
  totalCny: number;
  createdAt: string;
  userEmail: string;
}

export type ConsoleTripReport = ConsoleTripReportResponseDto;
export type GenerationLog = ConsoleGenerationLogResponseDto;

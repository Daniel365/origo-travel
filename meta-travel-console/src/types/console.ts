import type { AccountStatus, ConsoleRole, GenerationStatus, UserPlan } from "./enums";

export interface AdminProfile {
  id: string;
  username: string;
  role: ConsoleRole;
}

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

export interface ConsoleUser {
  id: string;
  email: string;
  nickname: string;
  plan: UserPlan;
  planCode: string | null;
  effectivePlan: UserPlan;
  memberUntil: string | null;
  status: AccountStatus;
  createdAt: string;
}

export interface SystemUser {
  id: string;
  username: string;
  role: ConsoleRole;
  status: AccountStatus;
  createdAt: string;
  updatedAt: string;
}

export interface SystemUserInput {
  username: string;
  password: string;
  role: ConsoleRole;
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

export interface GenerationLog {
  id: string;
  userId: string;
  tripId: string | null;
  query: string;
  provider: string;
  model: string;
  status: GenerationStatus;
  durationMs: number;
  errorCode: string | null;
  createdAt: string;
}

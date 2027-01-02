export interface RecommendedRoute {
  id: string;
  code: string;
  destination_code: string;
  title: string;
  subtitle: string;
  days: number;
  theme: string;
  cities: string[];
  highlights: string[];
  prompt_code: string | null;
  cover_url: string;
  enabled: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface PromptTemplate {
  id: string;
  code: string;
  title: string;
  content: string;
  destination_code: string | null;
  route_code: string | null;
  tag: string;
  enabled: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface Attraction {
  id: string;
  code: string;
  destination_code: string;
  region_code: string;
  name: string;
  category: string;
  summary: string;
  recommended_min: number;
  tags: string[];
  enabled: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

import type { AdminCircleCommentResponseDto, AdminCirclePostResponseDto } from "@/api/globals";

export type CirclePost = AdminCirclePostResponseDto;
export type CircleComment = AdminCircleCommentResponseDto;

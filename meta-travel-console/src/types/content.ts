export interface RecommendedRoute {
  id: string;
  code: string;
  destinationCode: string;
  title: string;
  subtitle: string;
  days: number;
  theme: string;
  cities: string[];
  highlights: string[];
  promptCode: string | null;
  coverUrl: string;
  enabled: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface PromptTemplate {
  id: string;
  code: string;
  title: string;
  content: string;
  destinationCode: string | null;
  routeCode: string | null;
  tag: string;
  enabled: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface Attraction {
  id: string;
  code: string;
  destinationCode: string;
  regionCode: string;
  name: string;
  category: string;
  summary: string;
  recommendedMin: number;
  tags: string[];
  enabled: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

import type { AdminCircleCommentResponseDto, AdminCirclePostResponseDto } from "@/api/globals";

export type CirclePost = AdminCirclePostResponseDto;
export type CircleComment = AdminCircleCommentResponseDto;

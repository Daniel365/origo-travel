export class ContentRouteResponseDto {
  id: string;
  createdAt: string;
  updatedAt: string;
  code: string;
  destinationCode: string;
  title: string;
  subtitle: string;
  theme: string;
  coverUrl: string;
  days: number;
  cities: string[];
  highlights: string[];
  promptCode: string | null;
  enabled: boolean;
  sortOrder: number;
}

export class ContentPromptResponseDto {
  id: string;
  createdAt: string;
  updatedAt: string;
  code: string;
  title: string;
  content: string;
  tag: string;
  destinationCode: string | null;
  routeCode: string | null;
  enabled: boolean;
  sortOrder: number;
}

export class ContentAttractionResponseDto {
  id: string;
  createdAt: string;
  updatedAt: string;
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
}

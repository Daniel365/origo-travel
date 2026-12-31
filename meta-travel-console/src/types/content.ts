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

export interface CirclePost {
  id: string;
  userId: string;
  type: "plan" | "photo";
  title: string;
  content: string;
  tripId: string | null;
  destinationCode: string | null;
  planSnapshot: {
    title: string;
    destinationCode: string;
    days: number;
    startDate: string;
    totalCny?: number;
  } | null;
  images: string[];
  tags: string[];
  status: "active" | "hidden";
  likeCount: number;
  commentCount: number;
  favoriteCount: number;
  createdAt: string;
  author: { id: string; nickname: string; email?: string };
}

export interface CircleComment {
  id: string;
  postId: string;
  userId: string;
  content: string;
  status: "active" | "hidden";
  createdAt: string;
  author: { id: string; nickname: string };
}

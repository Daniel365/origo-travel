import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { CircleCommentStatus, CirclePostStatus } from '@travel/middleground';

export class CircleAuthorResponseDto {
  id: string;
  nickname: string;
}

export class CirclePlanSnapshotResponseDto {
  title: string;
  destinationCode: string;
  days: number;
  startDate: string;
  totalCny?: number;
}

export class CirclePostResponseDto {
  id: string;
  createdAt: string;
  updatedAt: string;
  userId: string;
  @ApiProperty({ enum: ['plan', 'photo', 'general'] })
  type: string;
  title: string;
  content: string;
  tripId: string | null;
  destinationCode: string | null;
  planSnapshot: CirclePlanSnapshotResponseDto | null;
  images: string[];
  tags: string[];
  @ApiProperty({ enum: CirclePostStatus })
  status: string;
  likeCount: number;
  commentCount: number;
  favoriteCount: number;
  author: CircleAuthorResponseDto;
  liked: boolean;
  favorited: boolean;
  likedByMe: boolean;
  favoritedByMe: boolean;
  mine: boolean;
  tripPublic: boolean;
  reviewMethod: string;
  riskLevel: string;
  riskType: string | null;
  matchedWords: string[];
  matchedRules: string[];
  auditReason: string | null;
  auditedAt: string | null;
}

export class CircleCommentResponseDto {
  id: string;
  createdAt: string;
  updatedAt: string;
  postId: string;
  userId: string;
  content: string;
  @ApiProperty({ enum: CircleCommentStatus })
  status: string;
  reviewMethod: string;
  riskLevel: string;
  riskType: string | null;
  matchedWords: string[];
  matchedRules: string[];
  auditReason: string | null;
  auditedAt: string | null;
  author: CircleAuthorResponseDto;
  mine: boolean;
}

export class CirclePageResponseDto {
  items: CirclePostResponseDto[];
  total: number;
  page: number;
  pageSize: number;
  /** Only set for anonymous responses: effective guest post limit from system-config. */
  @ApiPropertyOptional({ description: '未登录用户可见条数上限' })
  guestLimit?: number;
}

export class CirclePostDetailResponseDto extends CirclePostResponseDto {
  comments: CircleCommentResponseDto[];
}

export class CircleAddCommentResponseDto {
  comment: CircleCommentResponseDto;
  detail: CirclePostDetailResponseDto;
}

export class CircleSuccessResponseDto {
  success: boolean;
}

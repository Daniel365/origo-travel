import { ApiProperty } from '@nestjs/swagger';
import { CircleCommentStatus, CirclePostStatus } from '@travel/middleground';
import { SuccessResponseDto } from '../common/response.dto';

export { SuccessResponseDto };

export class AdminCirclePlanSnapshotResponseDto {
  title: string;
  destinationCode: string;
  days: number;
  startDate: string;
  totalCny?: number;
}

export class AdminCircleAuthorResponseDto {
  id: string;
  nickname: string;
  email: string;
}

export class AdminCirclePostResponseDto {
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
  planSnapshot: AdminCirclePlanSnapshotResponseDto | null;
  images: string[];
  tags: string[];
  @ApiProperty({ enum: CirclePostStatus })
  status: string;
  likeCount: number;
  commentCount: number;
  favoriteCount: number;
  reviewMethod: string;
  riskLevel: string;
  riskType: string | null;
  matchedWords: string[];
  matchedRules: string[];
  auditReason: string | null;
  auditedAt: string | null;
  author: AdminCircleAuthorResponseDto;
}

export class AdminCircleCommentAuthorResponseDto {
  id: string;
  nickname: string;
}

export class AdminCircleCommentResponseDto {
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
  author: AdminCircleCommentAuthorResponseDto;
}

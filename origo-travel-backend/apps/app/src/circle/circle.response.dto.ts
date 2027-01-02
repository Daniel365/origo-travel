import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { CircleCommentStatus, CirclePostStatus } from '@travel/middleground';

export class CircleAuthorResponseDto {
  id: string;
  nickname: string;
}

export class CirclePlanSnapshotResponseDto {
  title: string;
  destination_code: string;
  days: number;
  start_date: string;
  total_cny?: number;
}

export class CirclePostResponseDto {
  id: string;
  created_at: string;
  updated_at: string;
  user_id: string;
  @ApiProperty({ enum: ['plan', 'photo', 'general'] })
  type: string;
  title: string;
  content: string;
  trip_id: string | null;
  destination_code: string | null;
  plan_snapshot: CirclePlanSnapshotResponseDto | null;
  images: string[];
  tags: string[];
  @ApiProperty({ enum: CirclePostStatus })
  status: string;
  like_count: number;
  comment_count: number;
  favorite_count: number;
  author: CircleAuthorResponseDto;
  liked: boolean;
  favorited: boolean;
  liked_by_me: boolean;
  favorited_by_me: boolean;
  mine: boolean;
  trip_public: boolean;
  review_method: string;
  risk_level: string;
  risk_type: string | null;
  matched_words: string[];
  matched_rules: string[];
  audit_reason: string | null;
  audited_at: string | null;
}

export class CircleCommentResponseDto {
  id: string;
  created_at: string;
  updated_at: string;
  post_id: string;
  user_id: string;
  content: string;
  @ApiProperty({ enum: CircleCommentStatus })
  status: string;
  review_method: string;
  risk_level: string;
  risk_type: string | null;
  matched_words: string[];
  matched_rules: string[];
  audit_reason: string | null;
  audited_at: string | null;
  author: CircleAuthorResponseDto;
  mine: boolean;
}

export class CirclePageResponseDto {
  items: CirclePostResponseDto[];
  total: number;
  page: number;
  page_size: number;
  /** Only set for anonymous responses: effective guest post limit from system-config. */
  @ApiPropertyOptional({ description: '未登录用户可见条数上限' })
  guest_limit?: number;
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

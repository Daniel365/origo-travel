import { ApiProperty } from '@nestjs/swagger';
import { CircleCommentStatus, CirclePostStatus } from '@travel/middleground';
import { SuccessResponseDto } from '../common/response.dto';

export { SuccessResponseDto };

export class AdminCirclePlanSnapshotResponseDto {
  title: string;
  destination_code: string;
  days: number;
  start_date: string;
  total_cny?: number;
}

export class AdminCircleAuthorResponseDto {
  id: string;
  nickname: string;
  email: string;
}

export class AdminCirclePostResponseDto {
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
  plan_snapshot: AdminCirclePlanSnapshotResponseDto | null;
  images: string[];
  tags: string[];
  @ApiProperty({ enum: CirclePostStatus })
  status: string;
  like_count: number;
  comment_count: number;
  favorite_count: number;
  review_method: string;
  risk_level: string;
  risk_type: string | null;
  matched_words: string[];
  matched_rules: string[];
  audit_reason: string | null;
  audited_at: string | null;
  author: AdminCircleAuthorResponseDto;
}

export class AdminCircleCommentAuthorResponseDto {
  id: string;
  nickname: string;
}

export class AdminCircleCommentResponseDto {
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
  author: AdminCircleCommentAuthorResponseDto;
}

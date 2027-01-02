import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Query } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiProperty, ApiQuery, ApiTags } from '@nestjs/swagger';
import { IsEnum, IsIn, IsOptional, IsString, Length } from 'class-validator';
import { CircleCommentStatus, CirclePostStatus } from '@travel/middleground';
import { CircleAdminService } from './circleAdmin.service';
import {
  AdminCircleCommentResponseDto,
  AdminCirclePostResponseDto,
  SuccessResponseDto,
} from './circleAdmin.response.dto';

class PostStatusDto {
  @ApiProperty({ enum: CirclePostStatus })
  @IsEnum(CirclePostStatus)
  status: CirclePostStatus;
}

class CircleAuditDto {
  @ApiProperty({ enum: ['approve', 'reject'] })
  @IsIn(['approve', 'reject'])
  decision: 'approve' | 'reject';

  @ApiProperty({ required: false, maxLength: 64 })
  @IsOptional()
  @IsString()
  @Length(0, 64)
  reason?: string;
}

@Controller('circle/admin')
export class CircleAdminController {
  constructor(private readonly circle: CircleAdminService) {}

  /** 规范五动作 + 具名领域动作（update-status）。 */
  @Get('posts/list')
  @ApiTags('circlePosts')
  @ApiOperation({ operationId: 'list' })
  @ApiOkResponse({ type: [AdminCirclePostResponseDto] })
  @ApiQuery({ name: 'status', required: false, enum: CirclePostStatus })
  @ApiQuery({ name: 'type', required: false, type: String })
  listPostsCanonical(@Query('status') status?: CirclePostStatus, @Query('type') type?: string) {
    return this.circle.listPosts(status, type);
  }

  @Patch('posts/update-status/:id')
  @ApiTags('circlePosts')
  @ApiOperation({ operationId: 'updateStatus' })
  @ApiOkResponse({ type: AdminCirclePostResponseDto })
  setStatusCanonical(@Param('id', ParseUUIDPipe) id: string, @Body() dto: PostStatusDto) {
    return this.circle.setStatus(id, dto.status);
  }

  @Patch('posts/audit/:id')
  @ApiTags('circlePosts')
  @ApiOperation({ operationId: 'audit' })
  @ApiOkResponse({ type: AdminCirclePostResponseDto })
  auditPostCanonical(@Param('id', ParseUUIDPipe) id: string, @Body() dto: CircleAuditDto) {
    return this.circle.auditPost(id, dto);
  }

  @Delete('posts/delete/:id')
  @ApiTags('circlePosts')
  @ApiOperation({ operationId: 'delete' })
  @ApiOkResponse({ type: SuccessResponseDto })
  removePostCanonical(@Param('id', ParseUUIDPipe) id: string) {
    return this.circle.removePost(id);
  }

  @Get('comments/list')
  @ApiTags('circleComments')
  @ApiOperation({ operationId: 'list' })
  @ApiOkResponse({ type: [AdminCircleCommentResponseDto] })
  @ApiQuery({ name: 'post_id', required: false, type: String })
  @ApiQuery({ name: 'status', required: false, enum: CircleCommentStatus })
  listCommentsCanonical(
    @Query('post_id') postId?: string,
    @Query('status') status?: CircleCommentStatus,
  ) {
    return this.circle.listComments(postId, status);
  }

  @Patch('comments/audit/:id')
  @ApiTags('circleComments')
  @ApiOperation({ operationId: 'audit' })
  @ApiOkResponse({ type: AdminCircleCommentResponseDto })
  auditCommentCanonical(@Param('id', ParseUUIDPipe) id: string, @Body() dto: CircleAuditDto) {
    return this.circle.auditComment(id, dto);
  }

  @Delete('comments/delete/:id')
  @ApiTags('circleComments')
  @ApiOperation({ operationId: 'delete' })
  @ApiOkResponse({ type: SuccessResponseDto })
  removeCommentCanonical(@Param('id', ParseUUIDPipe) id: string) {
    return this.circle.removeComment(id);
  }

  @Get('posts')
  @ApiTags('circlePosts')
  @ApiOperation({ operationId: 'listPostsLegacy', deprecated: true })
  @ApiQuery({ name: 'status', required: false, enum: CirclePostStatus })
  @ApiQuery({ name: 'type', required: false, type: String })
  listPosts(@Query('status') status?: CirclePostStatus, @Query('type') type?: string) {
    return this.circle.listPosts(status, type);
  }

  @Patch('posts/:id/status')
  @ApiTags('circlePosts')
  @ApiOperation({ operationId: 'updateStatusLegacy', deprecated: true })
  setStatus(@Param('id', ParseUUIDPipe) id: string, @Body() dto: PostStatusDto) {
    return this.circle.setStatus(id, dto.status);
  }

  @Delete('posts/:id')
  @ApiTags('circlePosts')
  @ApiOperation({ operationId: 'deletePostLegacy', deprecated: true })
  removePost(@Param('id', ParseUUIDPipe) id: string) {
    return this.circle.removePost(id);
  }

  @Get('comments')
  @ApiTags('circleComments')
  @ApiOperation({ operationId: 'listCommentsLegacy', deprecated: true })
  @ApiQuery({ name: 'post_id', required: false, type: String })
  listComments(@Query('post_id') postId?: string) {
    return this.circle.listComments(postId);
  }

  @Delete('comments/:id')
  @ApiTags('circleComments')
  @ApiOperation({ operationId: 'deleteCommentLegacy', deprecated: true })
  removeComment(@Param('id', ParseUUIDPipe) id: string) {
    return this.circle.removeComment(id);
  }
}

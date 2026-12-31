import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Query,
} from '@nestjs/common';
import { IsEnum } from 'class-validator';
import { CirclePostStatus } from '@travel/middleground';
import { CircleAdminService } from './circleAdmin.service';

class PostStatusDto {
  @IsEnum(CirclePostStatus)
  status: CirclePostStatus;
}

@Controller('circle/admin')
export class CircleAdminController {
  constructor(private readonly circle: CircleAdminService) {}

  @Get('posts')
  listPosts(
    @Query('status') status?: CirclePostStatus,
    @Query('type') type?: string,
  ) {
    return this.circle.listPosts(status, type);
  }

  @Patch('posts/:id/status')
  setStatus(@Param('id', ParseUUIDPipe) id: string, @Body() dto: PostStatusDto) {
    return this.circle.setStatus(id, dto.status);
  }

  @Delete('posts/:id')
  removePost(@Param('id', ParseUUIDPipe) id: string) {
    return this.circle.removePost(id);
  }

  @Get('comments')
  listComments(@Query('postId') postId?: string) {
    return this.circle.listComments(postId);
  }

  @Delete('comments/:id')
  removeComment(@Param('id', ParseUUIDPipe) id: string) {
    return this.circle.removeComment(id);
  }
}

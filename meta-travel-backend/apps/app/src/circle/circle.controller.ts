import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { AuthPrincipal, CurrentUser, OptionalCurrentUser, Public } from '@travel/middleground';
import { CirclePageQueryDto, CreateCommentDto, CreatePostDto } from './circle.dto';
import { CircleService } from './circle.service';

@Controller('circle')
export class CircleController {
  constructor(private readonly circle: CircleService) {}

  /** 规范五动作：posts / comments 的 list / details / create / delete；like / favorite 保持具名领域动作。 */
  @Public()
  @Get('posts/list')
  listCanonical(@OptionalCurrentUser() user: AuthPrincipal | undefined, @Query() query: CirclePageQueryDto) {
    return this.circle.list({ ...query, userId: user?.id });
  }

  @Public()
  @Get('posts/details/:id')
  detailCanonical(@OptionalCurrentUser() user: AuthPrincipal | undefined, @Param('id', ParseUUIDPipe) id: string) {
    return this.circle.detail(id, user?.id);
  }

  @Post('posts/create')
  @HttpCode(200)
  createCanonical(@CurrentUser() user: AuthPrincipal, @Body() dto: CreatePostDto) {
    return this.circle.create(user.id, dto);
  }

  @Delete('posts/delete/:id')
  removeCanonical(@CurrentUser() user: AuthPrincipal, @Param('id', ParseUUIDPipe) id: string) {
    return this.circle.remove(user.id, id);
  }

  @Get('favorites/list')
  favoritesCanonical(
    @CurrentUser() user: AuthPrincipal,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    return this.circle.favorites(user.id, Number(page) || 1, Number(pageSize) || 12);
  }

  @Post('posts/:id/comments/create')
  @HttpCode(200)
  addCommentCanonical(
    @CurrentUser() user: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateCommentDto,
  ) {
    return this.circle.addComment(user.id, id, dto);
  }

  @Delete('comments/delete/:id')
  removeCommentCanonical(@CurrentUser() user: AuthPrincipal, @Param('id', ParseUUIDPipe) id: string) {
    return this.circle.removeComment(user.id, id);
  }

  @Public()
  @Get('posts')
  list(@OptionalCurrentUser() user: AuthPrincipal | undefined, @Query() query: CirclePageQueryDto) {
    return this.circle.list({ ...query, userId: user?.id });
  }

  @Public()
  @Get('posts/:id')
  detail(@OptionalCurrentUser() user: AuthPrincipal | undefined, @Param('id', ParseUUIDPipe) id: string) {
    return this.circle.detail(id, user?.id);
  }

  @Post('posts')
  @HttpCode(200)
  create(@CurrentUser() user: AuthPrincipal, @Body() dto: CreatePostDto) {
    return this.circle.create(user.id, dto);
  }

  @Delete('posts/:id')
  remove(@CurrentUser() user: AuthPrincipal, @Param('id', ParseUUIDPipe) id: string) {
    return this.circle.remove(user.id, id);
  }

  @Post('posts/:id/like')
  @HttpCode(200)
  like(@CurrentUser() user: AuthPrincipal, @Param('id', ParseUUIDPipe) id: string) {
    return this.circle.like(user.id, id, true);
  }

  @Delete('posts/:id/like')
  unlike(@CurrentUser() user: AuthPrincipal, @Param('id', ParseUUIDPipe) id: string) {
    return this.circle.like(user.id, id, false);
  }

  @Post('posts/:id/favorite')
  @HttpCode(200)
  favorite(@CurrentUser() user: AuthPrincipal, @Param('id', ParseUUIDPipe) id: string) {
    return this.circle.favorite(user.id, id, true);
  }

  @Delete('posts/:id/favorite')
  unfavorite(@CurrentUser() user: AuthPrincipal, @Param('id', ParseUUIDPipe) id: string) {
    return this.circle.favorite(user.id, id, false);
  }

  @Get('favorites')
  favorites(
    @CurrentUser() user: AuthPrincipal,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    return this.circle.favorites(user.id, Number(page) || 1, Number(pageSize) || 12);
  }

  @Post('posts/:id/comments')
  @HttpCode(200)
  addComment(
    @CurrentUser() user: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateCommentDto,
  ) {
    return this.circle.addComment(user.id, id, dto);
  }

  @Delete('comments/:id')
  removeComment(@CurrentUser() user: AuthPrincipal, @Param('id', ParseUUIDPipe) id: string) {
    return this.circle.removeComment(user.id, id);
  }
}

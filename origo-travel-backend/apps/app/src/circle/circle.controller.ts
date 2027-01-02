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
import { ApiOkResponse, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { RequirePermission,
  ApiCirclePageQueries,
  AuthPrincipal,
  CurrentUser,
  OptionalCurrentUser,
  Public,
} from '@travel/middleground';
import { CirclePageQueryDto, CreateCommentDto, CreatePostDto } from './circle.dto';
import { CircleService } from './circle.service';
import {
  CircleAddCommentResponseDto,
  CirclePageResponseDto,
  CirclePostDetailResponseDto,
  CircleSuccessResponseDto,
} from './circle.response.dto';

@ApiTags('circle')
@Controller('circle')
export class CircleController {
  constructor(private readonly circle: CircleService) {}

  /** 规范五动作：posts / comments 的 list / details / create / delete；like / favorite 保持具名领域动作。 */
  @Public()
  @Get('posts/list')
  @ApiOperation({ operationId: 'listPosts' })
  @ApiOkResponse({ type: CirclePageResponseDto })
  @ApiCirclePageQueries()
  listCanonical(
    @OptionalCurrentUser() user: AuthPrincipal | undefined,
    @Query() query: CirclePageQueryDto,
  ) {
    return this.circle.list({ ...query, userId: user?.id });
  }

  @Public()
  @Get('posts/details/:id')
  @ApiOperation({ operationId: 'details' })
  @ApiOkResponse({ type: CirclePostDetailResponseDto })
  detailCanonical(
    @OptionalCurrentUser() user: AuthPrincipal | undefined,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.circle.detail(id, user?.id);
  }

  @Post('posts/create')
  @HttpCode(200)
  @ApiOperation({ operationId: 'createPost' })
  @ApiOkResponse({ type: CirclePostDetailResponseDto })
  @RequirePermission('circle:write')
  createCanonical(@CurrentUser() user: AuthPrincipal, @Body() dto: CreatePostDto) {
    return this.circle.create(user.id, dto);
  }

  @Delete('posts/delete/:id')
  @ApiOperation({ operationId: 'deletePost' })
  @ApiOkResponse({ type: CircleSuccessResponseDto })
  removeCanonical(@CurrentUser() user: AuthPrincipal, @Param('id', ParseUUIDPipe) id: string) {
    return this.circle.remove(user.id, id);
  }

  @Get('favorites/list')
  @ApiOperation({ operationId: 'listFavorites' })
  @ApiOkResponse({ type: CirclePageResponseDto })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'page_size', required: false, type: Number })
  favoritesCanonical(
    @CurrentUser() user: AuthPrincipal,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.circle.favorites(user.id, Number(page) || 1, Number(pageSize) || 12);
  }

  @Post('posts/:id/comments/create')
  @HttpCode(200)
  @ApiOperation({ operationId: 'addComment' })
  @ApiOkResponse({ type: CircleAddCommentResponseDto })
  @RequirePermission('circle:comment')
  addCommentCanonical(
    @CurrentUser() user: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateCommentDto,
  ) {
    return this.circle.addComment(user.id, id, dto);
  }

  @Delete('comments/delete/:id')
  @ApiOperation({ operationId: 'deleteComment' })
  @ApiOkResponse({ type: CircleSuccessResponseDto })
  removeCommentCanonical(
    @CurrentUser() user: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.circle.removeComment(user.id, id);
  }

  @Public()
  @Get('posts')
  @ApiOperation({ operationId: 'listPostsLegacy', deprecated: true })
  @ApiCirclePageQueries()
  list(@OptionalCurrentUser() user: AuthPrincipal | undefined, @Query() query: CirclePageQueryDto) {
    return this.circle.list({ ...query, userId: user?.id });
  }

  @Public()
  @Get('posts/:id')
  @ApiOperation({ operationId: 'detailsLegacy', deprecated: true })
  detail(
    @OptionalCurrentUser() user: AuthPrincipal | undefined,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.circle.detail(id, user?.id);
  }

  @Post('posts')
  @HttpCode(200)
  @ApiOperation({ operationId: 'createPostLegacy', deprecated: true })
  @RequirePermission('circle:write')
  create(@CurrentUser() user: AuthPrincipal, @Body() dto: CreatePostDto) {
    return this.circle.create(user.id, dto);
  }

  @Delete('posts/:id')
  @ApiOperation({ operationId: 'deletePostLegacy', deprecated: true })
  remove(@CurrentUser() user: AuthPrincipal, @Param('id', ParseUUIDPipe) id: string) {
    return this.circle.remove(user.id, id);
  }

  @Post('posts/:id/like')
  @HttpCode(200)
  @ApiOperation({ operationId: 'like' })
  @ApiOkResponse({ type: CirclePostDetailResponseDto })
  @RequirePermission('circle:interact')
  like(@CurrentUser() user: AuthPrincipal, @Param('id', ParseUUIDPipe) id: string) {
    return this.circle.like(user.id, id, true);
  }

  @Delete('posts/:id/like')
  @ApiOperation({ operationId: 'unlike' })
  @ApiOkResponse({ type: CirclePostDetailResponseDto })
  @RequirePermission('circle:interact')
  unlike(@CurrentUser() user: AuthPrincipal, @Param('id', ParseUUIDPipe) id: string) {
    return this.circle.like(user.id, id, false);
  }

  @Post('posts/:id/favorite')
  @HttpCode(200)
  @ApiOperation({ operationId: 'favorite' })
  @ApiOkResponse({ type: CirclePostDetailResponseDto })
  @RequirePermission('circle:interact')
  favorite(@CurrentUser() user: AuthPrincipal, @Param('id', ParseUUIDPipe) id: string) {
    return this.circle.favorite(user.id, id, true);
  }

  @Delete('posts/:id/favorite')
  @ApiOperation({ operationId: 'unfavorite' })
  @ApiOkResponse({ type: CirclePostDetailResponseDto })
  @RequirePermission('circle:interact')
  unfavorite(@CurrentUser() user: AuthPrincipal, @Param('id', ParseUUIDPipe) id: string) {
    return this.circle.favorite(user.id, id, false);
  }

  @Get('favorites')
  @ApiOperation({ operationId: 'listFavoritesLegacy', deprecated: true })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'page_size', required: false, type: Number })
  favorites(
    @CurrentUser() user: AuthPrincipal,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.circle.favorites(user.id, Number(page) || 1, Number(pageSize) || 12);
  }

  @Post('posts/:id/comments')
  @HttpCode(200)
  @ApiOperation({ operationId: 'addCommentLegacy', deprecated: true })
  @RequirePermission('circle:comment')
  addComment(
    @CurrentUser() user: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateCommentDto,
  ) {
    return this.circle.addComment(user.id, id, dto);
  }

  @Delete('comments/:id')
  @ApiOperation({ operationId: 'deleteCommentLegacy', deprecated: true })
  removeComment(@CurrentUser() user: AuthPrincipal, @Param('id', ParseUUIDPipe) id: string) {
    return this.circle.removeComment(user.id, id);
  }
}
